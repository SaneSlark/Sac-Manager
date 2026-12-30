<script>
import { computed, defineComponent, h, ref, watch } from 'vue'
import ElInput from 'element-plus/es/components/input/index'
import { Check, Close, DataLine, Delete, Search } from '@element-plus/icons-vue'

export const realtimeRefreshSeconds = 3
export function statusSignal(parent) {
  return AbortSignal.any([parent, AbortSignal.timeout(8000)])
}

export const defaultPageSize = 200
export const formatCount = value => value == null ? '—' : value.toLocaleString('zh-CN')
export const statusClock = new Intl.DateTimeFormat('zh-CN', {
  timeZone: 'Asia/Shanghai', hour: '2-digit', minute: '2-digit', second: '2-digit', hourCycle: 'h23',
})

export function clock(seconds, precise = false) {
  const text = statusClock.format(seconds * 1000)
  return precise ? text : text.slice(0, 5)
}

const stationClock = new Intl.DateTimeFormat('sv-SE', {
  timeZone: 'Asia/Shanghai', dateStyle: 'short', timeStyle: 'medium',
})

export function stationTime(value, ns) {
  // Keep fractional digits out of Date to preserve microseconds.
  if (typeof ns === 'string' && /^\d{10,}$/.test(ns)) {
    return stationClock.format(Number(ns.slice(0, -9)) * 1000) + '.' + ns.slice(-9, -3)
  }
  if (!value) return '—'
  // JOPENS already supplies Beijing wall time without a timezone suffix.
  const local = typeof value === 'string' && value.match(/^(\d{4}-\d\d-\d\d \d\d:\d\d:\d\d)(?:\.\d+)?$/)
  const time = local ? local[1] : stationClock.format(new Date(typeof value === 'number' ? value * 1000 : value))
  const fraction = String(value).match(/\.(\d{1,6})/)?.[1] || ''
  return time + '.' + fraction.padEnd(6, '0')
}

export function minuteTimeline(history, end, count = 60) {
  if (!history.length || end == null) return []
  const byMinute = new Map(history.map(row => [row.minute, row]))
  return Array.from({ length: count }, (_, i) => {
    const minute = end - (count - 1 - i) * 60
    return { minute, sample: byMinute.get(minute) }
  })
}

export function barHeight(value, peak, tone) {
  const minimum = tone === 'danger' || tone === 'warning' ? 12 : 4
  return Math.max(minimum, 100 * (Number(value) || 0) / Math.max(1, peak)) + '%'
}

export function usePagedRows(rows, initialSize, resetOn) {
  const page = ref(1)
  const pageSize = ref(initialSize)
  const pages = computed(() => Math.max(1, Math.ceil(rows.value.length / pageSize.value)))
  const shown = computed(() => {
    const start = (page.value - 1) * pageSize.value
    return rows.value.slice(start, start + pageSize.value)
  })
  watch([...resetOn, pageSize], () => { page.value = 1 })
  watch(pages, count => { page.value = Math.min(page.value, count) })
  return { page, pageSize, pages, shown }
}

export function useStationList(rows, searchText) {
  const search = ref('')
  const filter = ref('all')
  const filtered = computed(() => {
    const term = search.value.trim().toUpperCase()
    const status = filter.value
    if (!term && status === 'all') return rows.value
    return rows.value.filter(row =>
      (status === 'all' || row.status === status) &&
      (!term || searchText(row).toUpperCase().includes(term)))
  })
  return { search, filter, filtered, ...usePagedRows(filtered, defaultPageSize, [search, filter]) }
}

export const IngestLegend = defineComponent({
  name: 'IngestLegend',
  props: { labels: { type: Object, required: true } },
  setup(props) {
    return () => h('ul', { class: 'ingest-legend', 'aria-label': '采集状态图例' },
      Object.entries(props.labels).map(([color, label]) =>
        h('li', { key: color }, [h('i', { class: color, 'aria-hidden': true }), label])))
  },
})

export const MetricTrend = defineComponent({
  name: 'MetricTrend',
  props: {
    rows: { type: Array, required: true },
    metric: { type: Object, required: true },
  },
  setup(props) {
    const cursor = ref(null)
    watch(() => props.metric.id, () => { cursor.value = null })
    function stamp(i) {
      return clock(props.rows[i].minute, props.metric.live)
    }
    const values = computed(() => props.metric.lines.map(([key]) => props.rows.map(r => r.sample?.[key])))
    const peak = computed(() => Math.max(-1, ...values.value.flat().filter(Number.isFinite)))
    const ceiling = computed(() => {
      const max = peak.value
      if (max <= 2) return 2
      const unit = 2 * 10 ** Math.max(0, Math.floor(Math.log10(max)) - 1)
      return Math.ceil(max / unit) * unit
    })
    const x = i => 1000 * i / Math.max(1, props.rows.length - 1)
    const y = value => 100 - 100 * value / ceiling.value
    // Each contiguous run has a separate path. Missing reports must not look like zeros.
    const curves = computed(() => values.value.map(points => {
      const runs = []
      points.forEach((value, i) => {
        if (!Number.isFinite(value)) return
        if (!Number.isFinite(points[i-1])) runs.push([])
        runs.at(-1).push([x(i), y(value)])
      })
      return runs.map(run => ({
        line: run.join(' '), fill: run[0][0] + ',100 ' + run.join(' ') + ' ' + run.at(-1)[0] + ',100',
        end: run.at(-1),
      }))
    }))
    function inspect(event) {
      const box = event.currentTarget.getBoundingClientRect()
      cursor.value = Math.round(Math.max(0, Math.min(1, (event.clientX - box.left) / box.width)) * (props.rows.length - 1))
    }
    function step(n) {
      cursor.value = Math.max(0, Math.min(props.rows.length - 1, (cursor.value ?? props.rows.length - 1) + n))
    }
    const current = computed(() => Math.min(cursor.value ?? props.rows.length - 1, props.rows.length - 1))
    const reading = computed(() => props.metric.lines.map(([, label], i) => {
      const v = values.value[i][current.value]
      return label + ' ' + (Number.isFinite(v) ? props.metric.format(v) : '—')
    }).join(' · '))

    function navigate(event) {
      switch (event.key) {
        case 'ArrowLeft': step(-1); break
        case 'ArrowRight': step(1); break
        case 'Home': cursor.value = 0; break
        case 'End': cursor.value = props.rows.length - 1; break
        default: return
      }
      event.preventDefault()
    }
    function clearCursor() { cursor.value = null }
    function drawBars() {
      const width = 700 / props.rows.length
      return values.value[0].map((v, i) => {
        if (!Number.isFinite(v)) return null
        const height = Math.max(4, 100 - y(v))
        return h('rect', { x:x(i) - width/2, y:100-height, width, height, rx:2,
          fill:props.metric.lines[0][2], opacity:v ? .85 : .25 })
      })
    }
    function drawSeries(runs, i) {
      return h('g', { style: { color: props.metric.lines[i][2] } }, runs.flatMap(run => [
        h('polygon', { points: run.fill, fill: 'currentColor', opacity: .09 }),
        h('polyline', {
          points: run.line, stroke: 'currentColor', 'stroke-width': 1.6, fill: 'none',
          'stroke-linejoin': 'round', 'stroke-dasharray': i ? '6 3' : undefined,
        }),
      ]))
    }
    function drawEndpoints(runs, i) {
      return runs.map(({ end }) => h('i', {
        class: 'dot', style: { left: end[0] / 10 + '%', top: end[1] + '%', background: props.metric.lines[i][2] },
      }))
    }
    function plot() {
      const label = stamp(current.value) + '　' + reading.value
      return h('div', {
        class: 'plot', role: 'slider', tabindex: 0, 'aria-label': props.metric.title + '，左右键查看数据',
        'aria-valuemin': 0, 'aria-valuemax': props.rows.length - 1, 'aria-valuenow': current.value, 'aria-valuetext': label,
        onPointermove: inspect, onPointerdown: inspect, onPointerleave: clearCursor,
        onFocus: () => { cursor.value = current.value }, onBlur: clearCursor, onKeydown: navigate,
      }, [
        h('svg', { viewBox: '0 0 1000 100', preserveAspectRatio: 'none', 'aria-hidden': true }, [
          h('path', { d: 'M0 100H1000', stroke: '#dbe3ef', 'stroke-dasharray': '4 4' }),
          ...(props.metric.bars ? drawBars() : curves.value.map(drawSeries)),
        ]),
        ...(props.metric.bars ? [] : curves.value.flatMap(drawEndpoints)),
        cursor.value != null && h('div', { class: 'guide', style: { left: x(current.value) / 10 + '%' } }),
        cursor.value != null && h('output', { class: { right: current.value > props.rows.length / 2 } }, label),
      ])
    }
    return () => h('figure', { class: 'metric-trend', 'aria-label': props.metric.title + '历史' }, [
      peak.value < 0
        ? h('div', { class: 'trend-empty' }, props.metric.empty || '等待统计数据…')
        : h('div', { class: 'trend-body' }, [plot()]),
    ])
  },
})

export function StationStatus({ status }) {
  if (status === 'online') return h('span', { class: 'badge good' }, '在线')
  if (status === 'offline') return h('span', { class: 'badge offline' }, '离线')
  return '—'
}

export const LiveActions = defineComponent({
  name: 'LiveActions',
  props: { row: Object, selected: Boolean, count: Number, offlineCount: Number, confirming: Boolean, deleting: Boolean },
  emits: ['toggle', 'preview', 'clear', 'remove', 'cancel', 'confirm'],
  setup(props, { emit }) {
    const icon = component => h(component, { 'aria-hidden': true })
    const button = (label, image, action, disabled = false) => h('button', {
      type: 'button', class: 'file-action', 'aria-label': label, disabled, onClick: () => emit(action),
    }, [icon(image)])
    const bulkAction = (text, image, event, label = text) => h('button', {
      type: 'button', class: ['live-compare', { 'station-remove': event === 'remove' }],
      'aria-label': label, onClick: () => emit(event),
    }, [icon(image), text])
    return () => {
      const { row, count } = props
      if (!row) {
        let actions
        if (props.deleting) actions = '删除中…'
        else if (props.offlineCount && props.confirming) {
          actions = [
            h('button', { type: 'button', class: 'link station-remove', onClick: () => emit('confirm') }, '确认删除'),
            h('button', { type: 'button', class: 'link', onClick: () => emit('cancel') }, '取消'),
          ]
        } else if (props.offlineCount || count) {
          actions = [
            props.offlineCount
              ? bulkAction(`删除（${props.offlineCount}）`, Delete, 'remove')
              : bulkAction(`波形（${count}）`, DataLine, 'preview', `实时波形（${count}）`),
            button('清空选择', Close, 'clear'),
          ]
        }
        return h('th', { class: 'live-actions-cell', scope: 'col' },
          actions ? h('div', { class: 'live-bulk' }, actions) : '操作')
      }
      const disabled = row.status !== 'online'
      const removable = row.status === 'offline'
      const label = row.jopens ? '选择通道' : '选择台站'
      return h('td', { class: 'live-actions-cell' }, [
        h('div', { class: 'file-actions' }, [
          h('label', { class: 'file-action file-choice', 'data-tooltip': label }, [
            h('input', { type: 'checkbox', 'aria-label': label + ' ' + (row.jopens || row.station),
              disabled: props.deleting || (disabled && !removable), checked: props.selected, onChange: () => emit('toggle') }),
            h('span', { class: 'file-choice-mark', 'aria-hidden': true }, [icon(Check)]),
          ]),
          button('实时波形', DataLine, 'preview', disabled),
        ]),
      ])
    }
  },
})

export const StationFilters = defineComponent({
  name: 'StationFilters',
  props: { label: String, search: String, filter: String },
  emits: ['update:search', 'update:filter'],
  setup(props, { emit }) {
    const choices = [['all', '全部'], ['online', '在线'], ['offline', '离线']]
    return () => h('div', { class: 'filters station-filters' }, [
      h(ElInput, {
        modelValue: props.search,
        'onUpdate:modelValue': value => emit('update:search', value),
        prefixIcon: Search, placeholder: '搜索台网、台站或分量',
        'aria-label': props.label, clearable: true,
      }),
      h('div', { class: 'choices', role: 'group', 'aria-label': '在线状态筛选' },
        choices.map(([key, label]) => h('button', {
          key, type: 'button', 'aria-pressed': props.filter === key,
          onClick: () => emit('update:filter', key),
        }, label))),
    ])
  },
})
</script>

<script setup>
import ElSelect, { ElOption } from 'element-plus/es/components/select/index'
import 'element-plus/es/components/select/style/css'
import ElConfigProvider from 'element-plus/es/components/config-provider/index'
import ElPagination from 'element-plus/es/components/pagination/index'
import zhCn from 'element-plus/es/locale/lang/zh-cn'
import 'element-plus/es/components/pagination/style/css'

defineOptions({ name: 'PageNavigation' })
defineProps({ page: Number, pages: Number, total: Number, unit: String, size: Number, disabled: Boolean })
defineEmits(['change', 'resize'])
const pageSizes = [100, 200, 500, 1000]
</script>

<template>
  <footer class="list-pagination">
    <div class="page-controls">
      <span class="page-total">共 <strong>{{ formatCount(total) }}</strong> {{ unit }}</span>
      <ElSelect :model-value="size" aria-label="每页显示数量" class="page-size-select"
        placement="top-start" :fallback-placements="['top-end']" @update:model-value="$emit('resize', $event)">
        <ElOption v-for="count in pageSizes" :key="count" :value="count" :label="count + ' 条 / 页'" />
      </ElSelect>
      <ElConfigProvider v-if="pages > 1" :locale="zhCn">
        <ElPagination background layout="prev, pager, next, jumper" :pager-count="5"
          :current-page="page" :page-count="pages" :disabled="disabled" @update:current-page="$emit('change', $event)" />
      </ElConfigProvider>
    </div>
  </footer>
</template>

<style>
.metric-trend { margin:0; font-size:12px; color:var(--muted); min-width:0; }
.metric-trend .trend-body, .metric-trend .trend-empty { height:25px; margin:4px 3px 3px; display:flex; }
.metric-trend .trend-empty { justify-content:center; align-items:center; font-size:11px; }
.metric-trend .plot { flex:1; position:relative; cursor:crosshair; min-width:0; }
.metric-trend svg { width:100%; height:100%; overflow:visible; }
.metric-trend svg * { vector-effect:non-scaling-stroke; }
.metric-trend .dot { position:absolute; width:5px; height:5px; border-radius:50%; transform:translate(-50%,-50%); }
.metric-trend .guide { position:absolute; inset:0 auto 0; border-left:1px dashed #8092b4; }
.metric-trend output { position:absolute; bottom:100%; font-size:11px; left:0; z-index:1; padding:6px 9px; border-radius:6px; background:#243a58; color:white; pointer-events:none; }
.metric-trend output.right { left:auto; right:0; }

.station-filters,.station-filters .choices {display:flex;flex-wrap:wrap;gap:12px;align-items:center;font-size:13px;color:var(--muted)}
.station-filters {padding:0 20px 15px}
.station-filters .el-input {width:240px}
.station-filters .choices {gap:3px;background:#f2f6fb;padding:3px;border-radius:7px}
.station-filters .choices button {padding:5px 12px;border:0;border-radius:5px;color:inherit;background:transparent}
.station-filters .choices button[aria-pressed=true] {color:var(--accent);background:white;box-shadow:0 1px 4px #1839611c;font-weight:600}
@container(max-width:850px){
  .station-filters {padding-inline:12px}
  .station-filters .choices button {padding-inline:8px}
}
.list-pagination {
  container-type: inline-size;
  background: white;
  border-top: 1px solid var(--border);
  color: var(--muted);
  font-size: 13px;
  font-variant-numeric: tabular-nums;
}
.page-controls {
  display: flex;
  align-items: center;
  flex-wrap: wrap;
  gap: 12px 20px;
  padding: 14px 20px;
}
.page-total { margin-right: auto; white-space: nowrap; }
.page-total strong { color: #253953; font-weight: 600; }
.page-controls .page-size-select { width: 116px; }
.page-controls .el-select__wrapper,
.page-controls .el-input__wrapper { border-radius: 6px; font-size: 13px; }
.page-controls .el-pagination {
  --el-pagination-font-size: 13px;
  --el-pagination-button-bg-color: #f4f6f9;
  --el-pagination-button-disabled-bg-color: #f8f9fb;
  --el-pagination-text-color: #354963;
  --el-pagination-border-radius: 6px;
  --el-color-primary: var(--accent);
  gap: 6px;
}
.page-controls .el-pagination.is-background :is(.btn-prev, .btn-next, .el-pager li) {
  margin: 0;
  border-radius: 6px;
  font-weight: 500;
}
.page-controls .el-pager { gap: 6px; }
.page-controls .el-pagination .el-pagination__jump { margin-left: 14px; color: var(--muted); }
.page-controls .el-pagination__editor.el-input { width: 58px; }
@container (max-width: 720px) {
  .page-controls { padding: 12px; gap: 10px; }
  .page-controls .el-pagination { width: 100%; justify-content: center; flex-wrap: wrap; }
  .page-controls .el-pagination .el-pagination__jump { margin-left: auto; }
}
@container (max-width: 450px) {
  .page-controls { justify-content: center; gap: 6px 4px; }
  .page-controls .page-total, .page-controls .page-size-select { order: -2; }
  .page-controls .page-size-select { width: 104px; }
  .page-controls .el-select__wrapper { padding-inline: 8px; }
  .page-controls .el-pagination { display: contents; }
  .page-controls .el-pagination .el-pagination__jump { order: -1; margin-left: auto; }
  .page-controls .el-pagination__editor.el-input { width: 44px; }
  .page-controls:has(.el-pagination)::after { content: ""; flex-basis: 100%; order: -1; height: 0; }
  .page-controls .el-pager { gap: 4px; }
  .page-controls .el-pagination.is-background :is(.btn-prev, .btn-next, .el-pager li) {
    min-width: clamp(24px, calc((100cqw - 56px) / 9), 32px);
    padding: 0 2px;
  }
}
@container (max-width: 350px) {
  .page-controls:has(.el-pagination)::after { content: none; }
  .page-controls .el-pagination { display: flex; gap: 10px 2px; }
  .page-controls .el-pager { gap: 2px; }
  .page-controls .el-pagination .el-pagination__jump { order: 1; width: 100%; justify-content: center; }
  .page-controls .el-pagination.is-background :is(.btn-prev, .btn-next, .el-pager li) {
    min-width: clamp(22px, calc((100cqw - 52px) / 9), 32px);
    font-size: 12px;
    padding: 0 1px;
  }
}
</style>
