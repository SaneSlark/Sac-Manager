import { statusClock } from './Base.vue'
import { init, use } from 'echarts/core'
import { LineChart } from 'echarts/charts'
import { GraphicComponent, GridComponent, TooltipComponent } from 'echarts/components'
import { CanvasRenderer } from 'echarts/renderers'

use([LineChart, GraphicComponent, GridComponent, TooltipComponent, CanvasRenderer])

const detailedClock = new Intl.DateTimeFormat('zh-CN', {
  timeZone: 'Asia/Shanghai', year: 'numeric', month: '2-digit', day: '2-digit',
  hour: '2-digit', minute: '2-digit', second: '2-digit', fractionalSecondDigits: 3, hourCycle: 'h23',
})

export function createWaveChart(box) {
  const chart = init(box)
  const accent = getComputedStyle(box).getPropertyValue('--accent').trim()
  return {
    resize: () => chart.resize(),
    dispose: () => chart.dispose(),
    draw(traces, normalization, gain, rows) {
      const reading = (counts, digits) => Number(counts.toPrecision(digits))
      let first = Math.min(...traces.map(({ header }) => Date.parse(header.start)))
      let last = Math.max(...traces.map(({ header }) => Date.parse(header.start) + header.points * header.delta * 1000))
      for (const { start, points, delta } of rows) {
        const from = Date.parse(start)
        const to = from + points * delta * 1000
        if (Number.isFinite(to) && to > from) {
          first = Math.min(first, from)
          last = Math.max(last, to)
        }
      }
      const span = Math.max(1, Math.round(last - first))
      const globalPeak = Math.max(...traces.map(({ trace }) => trace.peak))
      const tick = span === 3600000 && box.clientWidth >= 750 ? 360000 : undefined
      const grid = [], xAxis = [], yAxis = [], series = [], graphic = []
      // Leave space between the bottom and top tick labels of adjacent traces.
      const gap = 22
      const height = box.clientHeight - 43
      const rowHeight = (height - gap * (traces.length - 1)) / traces.length
      const labelWidth = traces.some(({ row }) => row.jopens) ? 115 : traces.length > 1 ? 94 : 77

      traces.forEach(({ header, trace, row }, index) => {
        const top = 5 + index * (rowHeight + gap)
        const bottom = index === traces.length - 1
        const offset = Date.parse(header.start) - first
        const step = header.delta * 1000
        const scale = gain / ((normalization === 'global' ? globalPeak : trace.peak) || 1)
        const station = row.station || header.station
        const channel = row.channel || header.channel
        const label = row.jopens || (traces.length === 1 ? station : [station, channel].filter(Boolean).join(' '))
        let nextGap = 0
        const data = trace.indices.map((sample, i) => {
          const time = offset + sample * step
          if (i === trace.gaps[nextGap]) {
            nextGap++
            return [time, null]
          }
          return [time, (trace.values[i] - trace.mean) * scale]
        })

        grid.push({ left: 87, right: labelWidth + (traces.length > 1 ? 18 : 9), top, height: rowHeight })
        xAxis.push({
          gridIndex: index, type: 'value', min: 0, max: span, interval: tick,
          splitNumber: box.clientWidth < 600 ? 4 : 10, splitLine: { show: false },
          axisLine: { show: bottom, onZero: false, lineStyle: { color: '#334155' } },
          axisTick: { show: bottom },
          axisLabel: { show: bottom, showMinLabel: true, showMaxLabel: true, hideOverlap: true,
            color: '#334155', fontSize: 10, formatter: value => statusClock.format(first + value) },
        })
        yAxis.push({
          gridIndex: index, type: 'value', min: -1, max: 1, interval: 1,
          axisLine: { show: true, lineStyle: { color: '#334155' } }, axisTick: { show: true, length: 3 },
          axisLabel: { color: '#334155', fontSize: 10, hideOverlap: true,
            formatter: value => String(reading(trace.mean + value / scale, 7)) },
          splitLine: { lineStyle: { color: '#e1e8f2' } },
        })
        series.push({
          type: 'line', name: label, xAxisIndex: index, yAxisIndex: index, data, clip: true,
          showSymbol: false, connectNulls: false, lineStyle: { color: accent, width: 1.2 },
          itemStyle: { color: accent }, emphasis: { disabled: true },
        })
        const missingPercent = 100 * trace.missing_samples / header.points
        graphic.push({
          type: 'text', right: 5, top: top + rowHeight / 2 - (Number.isFinite(missingPercent) ? 16 : 8), silent: true,
          style: { text: Number.isFinite(missingPercent) ? `${label}\n缺失 ${missingPercent.toFixed(2)}%` : label,
            fill: '#334155', font: '11px sans-serif', lineHeight: 16, width: labelWidth, overflow: 'truncate' },
        })
      })

      chart.setOption({
        animation: false, grid, xAxis, yAxis, graphic, series,
        tooltip: { trigger: 'axis', renderMode: 'richText', confine: true,
          formatter: params => params.length ? [detailedClock.format(first + params[0].value[0]),
            ...params.map(({ seriesName, seriesIndex, dataIndex, value }) => {
              if (value[1] == null) return `${seriesName}  缺失`
              // Read the original sample so display gain never changes the measurement.
              const counts = traces[seriesIndex].trace.values[dataIndex]
              return `${seriesName}  ${reading(counts, 10)} count`
            })].join('\n') : '' },
      }, { notMerge: true })
    },
  }
}
