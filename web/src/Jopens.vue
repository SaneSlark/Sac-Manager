<script setup>
import PageNavigation, {
  LiveActions, MetricTrend, StationFilters, StationStatus, useStationList, realtimeRefreshSeconds, statusClock, statusSignal,
  barHeight, clock, formatCount, minuteTimeline, stationTime, IngestLegend,
} from './Base.vue'
import { computed, onActivated, onDeactivated, onBeforeUnmount, onMounted, ref, watch } from 'vue'
import ElButton from 'element-plus/es/components/button/index'
import ElInput from 'element-plus/es/components/input/index'
import { Clock, DataLine, CircleCheck, Tools, Download, Search, Connection, RefreshRight } from '@element-plus/icons-vue'

const props = defineProps({
  api: { type: Function, required: true },
  view: { type: String, default: 'status' },
  projectsForStation: Function,
  review: Object,
})
const emit = defineEmits(['dirty','review','reviewed','preview','online'])
const config = ref(null)
const error = ref('')
const search = ref('')
const controller = new AbortController()
const read = async (path, signal = controller.signal) => (await props.api('jopens' + path, { signal })).json()
const lastStatusUpdate = ref('')
let timer

function errorText(err, fallback) {
  const text = typeof err === 'string' ? err : err?.message || ''
  if (/database is (locked|busy)|SQLITE_BUSY/i.test(text)) return '数据库正忙，请稍后重试。'
  if (/disk is full|no space left|SQLITE_FULL/i.test(text)) return '存储空间不足，请清理空间后重试。'
  if (err?.name === 'TimeoutError' || /deadline exceeded|timed? ?out/i.test(text)) return '请求超时，请检查网络和服务器状态。'
  if (/failed to fetch|networkerror|load failed|connection refused/i.test(text)) return '无法连接服务器，请检查网络和服务地址。'
  if (err instanceof SyntaxError) return '服务器返回的数据格式异常，请刷新页面后重试。'
  return /[\u4e00-\u9fff]/.test(text) && !/[a-zA-Z]{2,}\s+[a-z]{2,}/.test(text) ? text : fallback
}

// Status and station pages poll only while mounted. KeepAlive retains settings drafts.
async function refresh() {
  try {
    if (props.view === 'stations') await loadStations()
    else {
      const signal = statusSignal(controller.signal)
      const snapshot = await read('/status', signal)
      signal.throwIfAborted()
      if (!snapshot?.auto || !snapshot.manual || !snapshot.integrity || !Array.isArray(snapshot.history)
          || !Number.isFinite(snapshot.window_end_minute) || !Number.isFinite(snapshot.round_window_end)) {
        throw new Error('运行状态数据不完整')
      }
      data.value = snapshot
      lastStatusUpdate.value = statusClock.format()
    }
    error.value = ''
  } catch (e) {
    error.value = errorText(e, data.value ? '状态更新失败。' : '状态更新失败，正在重试。')
  }
  if (!controller.signal.aborted) timer = setTimeout(refresh, realtimeRefreshSeconds * 1000)
}
onMounted(() => {
  if (props.view !== 'settings') refresh()
  if (props.view === 'stations') refreshCounts()
})
onActivated(() => {
  if (props.view !== 'settings') return
  load()
  timer = setInterval(() => {
    if (history.value.running || isHistory.value) load()
  }, realtimeRefreshSeconds * 1000)
})
onDeactivated(() => clearInterval(timer))
onBeforeUnmount(() => {
  controller.abort()
  clearTimeout(timer)
})

// Live and scheduled acquisition
const data = ref(null)
const hour = computed(() => data.value?.hour)
const localStamp = seconds => new Date((seconds + 28800) * 1000).toISOString().slice(0,19)
const hourTitle = computed(() => hour.value ? localStamp(hour.value.start).slice(5,16).replace('T',' ') + ' – ' + clock(hour.value.start + 3600) : '')
const hourSummary = computed(() => {
  const h = hour.value
  const result = h?.selected && !data.value.hour_error ? h : null
  return [['complete','完整',result?.complete],['partial','缺测',result?.partial.length],
    ['pending-file','待核验',result?.pending],['unknown','无记录',result?.absent.length]]
})
const auto = computed(() => data.value?.auto)
const integrity = computed(() => data.value?.integrity)
const repairLabels = [['pending','待核查'],['retrying','待重试'],['unresolved','未修复'],['fixed','已修复']]
const phase = computed(() => {
  const s = data.value
  if (!s.enabled) return '已关闭'
  if (!s.connected) return s.error ? '等待重连' : '连接中'
  if (!s.online) return '等待波形'
  return s.online < s.selected ? '部分通道收数' : '实时采集中'
})
const scheduled = computed(() => {
  const a = auto.value
  if (!a.running) return '已关闭'
  if (a.current) return '采集中'
  if (a.next) return '等待下轮'
  return '准备中'
})
const currentMinute = computed(() => data.value.window_end_minute + 60)
const live = computed(() => data.value.current_live)
const liveRows = computed(() => {
  const rows = data.value.history
    .filter(r => r.live.enabled && r.minute > currentMinute.value - 3600)
    .map(r => ({ minute: r.minute, ...r.live }))
  if (live.value?.enabled || data.value.enabled) {
    rows.push({ minute: currentMinute.value, ...live.value })
  }
  return rows
})
const rounds = computed(() => data.value?.rounds ?? [])
const lastRound = computed(() => rounds.value.at(-1))
const duration = seconds => seconds && seconds % 60 === 0 ? seconds / 60 + ' 分钟' : seconds + ' 秒'
const countLabels = [['samples','接收'],['added','新增'],['duplicates','重复']]
const legend = { good:'有收数', warning:'重连或重试', danger:'解码或写入失败', idle:'无收数', missing:'无统计' }
function countTip(row) {
  return countLabels.map(([key,label]) => label + ' ' + formatCount(row[key])).join(' · ')
}
const queueCharts = [
  { id:'depth', title:'积压峰值', unit:'包', lines:[['queue_peak','积压峰值','var(--accent)']] },
  { id:'wait', title:'入队 / 等锁', unit:'ms', lines:[['wait_max_ms','入队','var(--accent)'],['lock_wait_max_ms','等锁','#d98924']] },
  { id:'write', title:'最长写入', unit:'ms', lines:[['write_max_ms','写入','#119887']] },
  { id:'adjust', title:'时间校正', unit:'包', lines:[['adjusted','校正','#6281da']] },
].map(chart => ({ ...chart, format: value => formatCount(value) + ' ' + chart.unit, empty:'暂无统计' }))
const liveTimeline = computed(() => minuteTimeline(liveRows.value, currentMinute.value))
const liveTrend = computed(() => {
  const peak = Math.max(0,...liveRows.value.map(r => r.samples || 0))
  const bars = liveTimeline.value.map(({minute, sample:row}) => {
    const tone = !row ? 'missing' : row.failed || row.decode_errors ? 'danger' : row.reconnects || row.write_retries ? 'warning' : row.samples ? 'good' : 'idle'
    const height = row ? barHeight(row.samples, peak, tone) : '100%'
    const tip = clock(minute) + ' · ' + (row ? countTip(row)+' · 重连 '+formatCount(row.reconnects)+' · 写入失败 '+formatCount(row.failed)+' · 写入重试 '+formatCount(row.write_retries ?? 0)+' · 解码失败 '+formatCount(row.decode_errors ?? 0)+(row.last_decode_error ? ' · '+row.last_decode_error : '') : '无统计')
    return {minute,tone,height,tip}
  })
  return {bars:liveRows.value.length ? bars : [],peak}
})
const roundTrend = computed(() => {
  const peak = Math.max(0,...rounds.value.map(r=>r.samples))
  const end = data.value.round_window_end
  const width = Math.min(5, data.value.interval / 3600 * 69)
  const bars = rounds.value.map(row => ({
    left: Math.max(0,Math.min(100-width,(row.end-end+3600)/36-width/2))+'%',
    width: width+'%', height: barHeight(row.samples, peak),
    tone: row.failed ? 'danger' : row.samples ? 'good' : 'idle',
    tip: clock(row.start,true)+' – '+clock(row.end,true)+' · '+countTip(row)+' · 失败或缺测 '+formatCount(row.failed)
  }))
  return {bars,peak,end}
})
const feeds = computed(() => {
  const s = data.value, a = auto.value, r = lastRound.value
  return [
    {
      key:'live', title:'实时采集', icon:DataLine, protocol:'SSS', state:phase.value,
      tone:s.error ? 'offline' : !s.enabled ? 'neutral' : !s.online || s.online < s.selected ? 'warning' : 'good',
      metrics:[['在线 / 已选',s.online+' / '+s.selected],['速率（点/秒）',formatCount(s.connected ? s.speed : 0)],['订阅方式',s.connected ? (s.wide ? '全站订阅' : s.compact ? '正则订阅' : '按台站订阅') : '未连接']],
      period:'本分钟', range:clock(currentMinute.value,true)+' – '+clock(s.round_window_end,true),
      counts:live.value, trend:liveTrend.value, legend, empty:s.enabled ? '等待实时数据' : '实时采集已关闭',
      axis:clock(currentMinute.value-3540)+' – '+clock(currentMinute.value),
      info:[['最新波形',stationTime(s.last_received)],['最新数据',stationTime(s.last_sample)],
        ['重连 / 写入失败',formatCount(live.value?.reconnects)+' / '+formatCount(live.value?.failed)+' 次'],
        ['解码失败 / 写入重试',formatCount(live.value?.decode_errors ?? 0)+' / '+formatCount(live.value?.write_retries ?? 0)+' 次']]
    },
    {
      key:'scheduled', title:'定时采集', icon:Clock, protocol:'AWS', state:scheduled.value,
      tone:a.error ? 'offline' : a.running ? 'good' : 'neutral',
      metrics:[['已选通道',formatCount(s.scheduled_count)],['采集周期',duration(s.interval)],['采集延迟',duration(s.delay)]],
      period:'上一轮', range:r ? clock(r.start,true)+' – '+clock(r.end,true) : a.running ? '等待首轮完成' : '暂无记录',
      counts:r, trend:roundTrend.value, empty:a.running ? '等待首轮采集完成' : '定时采集已关闭', legend:{ good:'有收数', danger:'失败或缺测', idle:'无收数' },
      axis:clock(s.round_window_end-3600)+' – '+clock(s.round_window_end),
      info:[['最新波形',stationTime(a.last_write)],a.current ? ['正在采集',a.current] : ['下次执行',a.running && a.next || '—'],
        ['跳过 / 失败或缺测',r ? formatCount(r.skipped)+' / '+formatCount(r.failed)+' 次' : '—'],
        ['与实时采集重叠',formatCount(s.shared)+' 个通道'+(a.running && s.shared ? '，仅补缺测点' : '')]]
    }
  ]
})
// Station and channel list
const fileCounts = ref(null)
let countsLoading = false
async function refreshCounts() {
  if (countsLoading) return
  countsLoading = true
  try {
    fileCounts.value = await read('/file-counts')
  } catch {
    fileCounts.value = null
  } finally {
    countsLoading = false
  }
}
defineExpose({ refreshCounts })
const menu = ref([])
const stats = ref({})
const selectedChannels = ref(new Set())
const selectingOffline = ref(false)
const confirmingRemoval = ref(false)
const deletingChannels = ref(false)
const removalError = ref('')
let removalRevision = 0
function clearChannels() {
  selectedChannels.value.clear()
  selectingOffline.value = false
  confirmingRemoval.value = false
  removalError.value = ''
}
async function removeChannels() {
  if (deletingChannels.value || !confirmingRemoval.value || !selectingOffline.value) return
  const channels = chosen.value.map(row => row.id)
  const address = config.value.address
  deletingChannels.value = true
  try {
    await props.api('jopens/stations/remove', {
      method: 'PUT', signal: controller.signal, headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ address, channels }),
    })
    if (address !== config.value.address) return
    removalRevision++
    for (const id of channels) {
      if (stats.value[id] && !stats.value[id].online) stats.value[id].removed = true
    }
    clearChannels()
  } catch (e) {
    removalError.value = errorText(e, '删除通道失败，请重试。')
  } finally {
    confirmingRemoval.value = false
    deletingChannels.value = false
  }
}
const loading = ref(false)
const menuError = ref('')
let nextMenuRefresh = 0
let menuRequest
async function reloadMenu(address) {
  const request = new AbortController()
  menuRequest = request
  loading.value = true
  nextMenuRefresh = Date.now() + 60000
  try {
    const ids = await (await props.api('jopens/menu', {
      signal: AbortSignal.any([controller.signal, request.signal]), method: 'PUT', headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ address }),
    })).json()
    if (request.signal.aborted) return
    menu.value = ids
    menuError.value = ''
  } catch (e) {
    if (!request.signal.aborted) menuError.value = errorText(e, '通道目录更新失败，暂用已有信息。')
  } finally {
    if (menuRequest === request) {
      loading.value = false
      menuRequest = null
    }
  }
}
async function loadStations() {
  const revision = removalRevision
  const signal = statusSignal(controller.signal)
  const [settings, channels] = await Promise.all([read('', signal), read('/stations', signal)])
  signal.throwIfAborted()
  if (revision !== removalRevision) return
  const changed = settings.config.address !== config.value?.address
  config.value = settings.config
  stats.value = channels
  if (changed) {
    menuRequest?.abort()
    menuRequest = null
    loading.value = false
    nextMenuRefresh = 0
    menu.value = []
    menuError.value = ''
    clearChannels()
  }
  const online = new Set(Object.keys(channels).filter(id => config.value.realtime && channels[id].live && channels[id].online))
  for (const id of selectedChannels.value) {
    if (!config.value.realtime || !channels[id]?.live || channels[id].removed || online.has(id) === selectingOffline.value) {
      selectedChannels.value.delete(id)
      confirmingRemoval.value = false
    }
  }
  emit('online', changed ? new Set() : online)
  // Directory requests can be slow. Never block the three-second status poll.
  if (config.value.address && !menuRequest && Date.now() >= nextMenuRefresh) reloadMenu(config.value.address)
}
const visibleIDs = computed(() => {
  const ids = new Set(menu.value)
  for (const [id, channel] of Object.entries(stats.value)) {
    if (channel.removed && !channel.online) ids.delete(id)
    else if (!menu.value.length || channel.online || channel.backfill) ids.add(id)
  }
  return [...ids].sort()
})
const rows = computed(() => visibleIDs.value.map(id => {
  const [network, station, location, channel] = id.split('.')
  const { live, scheduled, online, backfill } = stats.value[id] || {}
  const enabled = !!live && config.value.realtime
  const timed = !!scheduled && config.value.enabled
  const mode = enabled ? (timed ? '实时 + 定时' : '实时采集') : timed ? '定时采集' : ''
  return {
    id, jopens: id, station: network + '.' + station, stationCode: station, location, channel, live,
    rate: live?.rate || scheduled?.rate,
    mode: mode || (backfill ? '' : live || scheduled ? '已关闭' : '未选择'),
    supplement: backfill === 'manual' ? '手动补采中' : backfill === 'automatic' ? '自动补采中' : '',
    status: enabled ? (online ? 'online' : 'offline') : null,
  }
}))
const stationCountAll = computed(() => new Set(rows.value.map(row => row.station)).size)
const onlineStationCount = computed(() => new Set(rows.value.filter(row => row.status === 'online').map(row => row.station)).size)
const chosen = computed(() => rows.value.filter(row => selectedChannels.value.has(row.id)))
const pinnedRows = computed(() => chosen.value.length
  ? [...chosen.value, ...rows.value.filter(row => !selectedChannels.value.has(row.id))]
  : rows.value)
const { search: stationSearch, filter, page, pageSize, filtered, pages, shown } = useStationList(pinnedRows, row => row.id)
watch([stationSearch, filter], () => {
  if (selectingOffline.value && !deletingChannels.value) clearChannels()
})
function toggleChannel({ id, status }) {
  if (deletingChannels.value || !status) return
  if (selectingOffline.value !== (status === 'offline')) clearChannels()
  confirmingRemoval.value = false
  selectingOffline.value = status === 'offline'
  if (selectedChannels.value.has(id)) selectedChannels.value.delete(id)
  else {
    selectedChannels.value.add(id)
    page.value = 1
  }
}

// Server, acquisition, repair and manual backfill settings
const modes = [['live','实时采集',DataLine], ['scheduled','定时采集',Clock], ['history','手动补采',Download]]
const repairFields = [
  ['grace','迟到等待',0,3600,'秒'], ['attempts','每阶段尝试上限',1,10,'次'],
  ['workers','并发任务',1,4,'个'], ['lookback','断点追溯范围',1,168,'小时'],
]
const percent = (n,total) => total ? Math.floor(n * 1000000 / total) / 10000 + '%' : '—'
const mode = ref('live')
const saved = ref(null)
function snapshot(c) {
  return JSON.stringify([c.version,c.repair,c.reconnect,c.timeout,c.fetch_full,c.address, c.username, c.password || '', c.realtime, c.compact_stations, c.enabled,
    c.interval, c.delay, c.channels ?? [], c.scheduled_channels ?? []])
}
const dirty = computed(() => !!saved.value && !!config.value && snapshot(config.value) !== snapshot(saved.value.config))
if (props.view === 'settings') watch(dirty, value => {
  emit('dirty', value)
  if (value) message.value = ''
})
const history = ref({})
const manual = ref([])
const channels = ref([])
const onlySelected = ref(false)
const begin = ref('')
const end = ref('')
const quickRanges = [[1, '1 天'], [3, '3 天'], [7, '7 天'], [15, '15 天'], ['month', '1 个月']]
const quickRange = ref(null)
const untilNow = ref(false)
function chooseRange(range) {
  if (!range) return
  quickRange.value = range
  // Use UTC date operations on Beijing wall time, regardless of browser timezone.
  const finish = new Date(Date.now() + 8 * 3600000)
  if (!untilNow.value) finish.setUTCHours(0, 0, 0, 0)
  const start = new Date(finish)
  if (range === 'month') {
    start.setUTCDate(0)
    start.setUTCDate(Math.min(finish.getUTCDate(), start.getUTCDate()))
  } else {
    start.setUTCDate(start.getUTCDate() - range)
  }
  begin.value = start.toISOString().slice(0, 19)
  end.value = finish.toISOString().slice(0, 19)
}
const busy = ref('')
const message = ref('')
const isLive = computed(() => mode.value === 'live')
const isHistory = computed(() => mode.value === 'history')
const taskLabel = computed(() => {
  const task = history.value
  if (task.running) return '补采中'
  if (task.resumable) return '已暂停'
  return task.last || task.failed ? '已结束' : '未开始'
})
const taskDetail = computed(() => {
  const value = history.value.current || history.value.last || ''
  const [id, ...time] = value.split(' ')
  return { id, time: time.join(' ') }
})
const selected = computed({
  get: () => isHistory.value ? manual.value : isLive.value ? config.value.channels : config.value.scheduled_channels,
  set: value => {
    if (isHistory.value) manual.value = value
    else if (isLive.value) config.value.channels = value
    else config.value.scheduled_channels = value
  },
})
const sharedCount = computed(() => {
  if (!config.value?.realtime) return 0
  const liveIds = new Set(config.value.channels)
  return config.value.scheduled_channels.filter(id => liveIds.has(id)).length
})
const tabState = key => {
  const c = config.value
  if (key === 'history') return taskLabel.value
  if (key === 'live') return c.realtime ? c.channels.length + ' 通道' : '已关闭'
  return c.enabled ? c.scheduled_channels.length + ' 通道' : '已关闭'
}
function prepareReview(h) {
  if (!h?.partial?.length) {
    error.value = '上小时没有缺测通道'
    return
  }
  if (dirty.value) {
    error.value = '请先保存当前设置，再选择上小时的通道'
    return
  }
  changeMode('history')
  quickRange.value = null
  begin.value = localStamp(h.start)
  end.value = localStamp(h.start + 3600)
  manual.value = [...h.partial]
  onlySelected.value = true
  message.value = '已选上小时缺测的 ' + manual.value.length + ' 个通道，请核对后开始补采'
}
if (props.view === 'settings') watch([() => props.review,config,busy], ([review,c,working]) => {
  if (!review || !c || working) return
  emit('reviewed')
  prepareReview(review)
}, {flush:'post'})
const visible = computed(() => {
  const term = search.value.trim().toUpperCase()
  const ids = onlySelected.value ? selected.value : channels.value
  return ids.filter(id => id.includes(term))
})
const stationCount = computed(() => new Set(selected.value.map(id => id.split('.').slice(0, 2).join('.'))).size)
const components = computed(() => [...new Set(selected.value.map(id => id.split('.')[3]))].sort())
const passwordStored = computed(() => saved.value.password_set && config.value.address === saved.value.config.address && config.value.username === saved.value.config.username)
const request = async (path = '', data, method = 'PUT') => {
  const options = data ? { method, headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(data) } : {}
  return (await props.api('jopens' + path, { ...options, signal: controller.signal })).json()
}
let refreshing = false
async function load() {
  if (refreshing || busy.value) return
  refreshing = true
  try {
    const result = await request()
    if (busy.value || controller.signal.aborted) return
    history.value = result.history
    if (config.value && (dirty.value || snapshot(result.config) === snapshot(saved.value.config))) return
    saved.value = result
    config.value = structuredClone(result.config)
    channels.value = [...new Set([...config.value.channels, ...config.value.scheduled_channels])]
    manual.value = [...channels.value]
    if (config.value.address) await action('menu')
  } catch (e) { error.value = errorText(e, '无法读取连接设置，请稍后重试。') }
  finally { refreshing = false }
}
function changeMode(key) {
  mode.value = key
  search.value = message.value = error.value = ''
  onlySelected.value = false
}
function addressChanged(address) {
  const cfg = config.value
  if (address === cfg.address) return
  const count = new Set([...cfg.channels, ...cfg.scheduled_channels, ...manual.value]).size
  if (count && !window.confirm(`更换服务器会清空实时、定时和历史补采中已选的 ${count} 个通道，是否继续？`)) return
  cfg.address = address
  message.value = ''
  channels.value = []
  config.value.channels = []
  config.value.scheduled_channels = []
  manual.value = []
  config.value.password = ''
}
function dateTime(value) {
  return value.replace('T', ' ') + (value.length === 16 ? ':00' : '')
}
async function action(kind) {
  if (kind === 'save' && (!dirty.value || busy.value)) return
  busy.value = kind
  message.value = error.value = ''
  try {
    const cfg = config.value
    if (kind === 'partial') {
      const result = await read('/status')
      if (result.hour_error) throw new Error('无法读取上小时 SAC 核验记录')
      prepareReview(result.hour)
    } else if (kind === 'login') {
      await request('/login', { address: cfg.address, username: cfg.username, password: cfg.password })
      message.value = 'SSS 登录成功'
    } else if (kind === 'menu') {
      const ids = await request('/menu', { address: cfg.address })
      message.value = '已同步 ' + ids.length + ' 个通道'
      channels.value = [...new Set([...ids, ...cfg.channels, ...cfg.scheduled_channels, ...manual.value])]
    } else if (kind === 'save') {
      const result = await request('', cfg)
      config.value = structuredClone(result.config)
      saved.value = result
      message.value = 'JOPENS 设置已生效'
    } else if (kind === 'resume') {
      history.value = (await request('/history/resume', {}, 'POST')).history
    } else if (kind === 'discard') {
      history.value = (await request('/history/checkpoint', {}, 'DELETE')).history
    } else if (kind === 'start') {
      const options = { address: cfg.address, channels: manual.value }
      history.value = (await request('/history', { config: options, begin: dateTime(begin.value), end: dateTime(end.value) })).history
    } else {
      history.value = (await request('/history', {}, 'DELETE')).history
    }
  } catch (e) {
    const fallback = {
      save: '保存连接设置失败，请检查配置后重试。',
      login: '登录失败，请检查服务器地址、用户名和密码。',
      menu: '同步通道失败，请检查服务器地址和连接状态。',
    }
    error.value = errorText(e, fallback[kind] || '补采操作失败，请稍后重试。')
  }
  finally { busy.value = '' }
}
</script>

<template>
  <section v-if="view === 'status'" class="panel ingest-panel jo-status">
    <div class="panel-heading status-heading">
      <h2>JOPENS 运行状态 <span class="config-path">每 {{ realtimeRefreshSeconds }} 秒更新 · 近 60 分钟</span></h2>
    </div>
    <p v-if="error && data" class="status-stale" role="status">
      {{ error }} 显示上次更新的数据（北京时间 {{ lastStatusUpdate }}），正在重试。
    </p>
    <p v-else-if="error" class="failure" role="alert">{{ error }}</p>
    <div v-if="data" class="modes">
      <article v-for="feed in feeds" :key="feed.key" class="feed" :class="feed.key">
        <header>
          <component :is="feed.icon" /><h3>{{ feed.title }} <small>{{ feed.protocol }}</small></h3>
          <span class="badge" :class="feed.tone" role="status">{{ feed.state }}</span>
        </header>
        <dl class="feed-stats">
          <div v-for="[label,value] in feed.metrics" :key="label">
            <dt>{{ label }}</dt><dd>{{ value }}</dd>
          </div>
          <div v-for="[key,label] in countLabels" :key="key" :title="feed.range">
            <dt>{{ feed.period }}{{ label }}（点）</dt>
            <dd>{{ formatCount(feed.counts?.[key]) }}</dd>
          </div>
        </dl>
        <div class="chart-heading">
          <strong>{{ feed.key==='live' ? '每分钟' : '每轮' }}接收点数</strong>
          <small v-if="feed.trend.bars.length">峰值 {{ formatCount(feed.trend.peak) }} 点</small>
        </div>
        <div class="ingest-chart" :class="{empty:!feed.trend.bars.length}" role="img" :aria-label="feed.title+'近 60 分钟接收点数'">
          <span v-for="(bar,i) in feed.trend.bars" :key="i" :class="bar.tone" :style="{height:bar.height,left:bar.left,width:bar.width}" :title="bar.tip"></span>
          <small v-if="!feed.trend.bars.length">{{ feed.empty }}</small>
        </div>
        <div v-if="feed.trend.bars.length" class="chart-foot">
          <IngestLegend :labels="feed.legend" />
          <small>{{ feed.axis }}</small>
        </div>
        <dl class="feed-info">
          <div v-for="[label,value] in feed.info" :key="label"><dt>{{ label }}</dt><dd>{{ value }}</dd></div>
        </dl>
        <p v-if="feed.key === 'live' && data.error" class="failure" role="alert">{{ data.error }}</p>
      </article>
      <section class="cache-health queue">
        <div class="cache-health-heading">
          <h3><Connection />实时接收队列</h3>
          <small>积压 {{ formatCount(data.queue_depth) }} / {{ formatCount(data.queue_capacity) }} 包</small>
          <small>内存待写 {{ ((data.pending_bytes || 0) / 1048576).toFixed(2) }} / {{ data.buffer_limit / 1048576 }} MiB</small>
        </div>
        <div class="queue-charts">
          <section class="mini-metric" v-for="chart in queueCharts" :key="chart.id">
            <h4>{{ chart.title }}（{{ chart.unit }}）</h4>
            <strong>
              <span v-for="[key,label,color] in chart.lines" :key="key">
                <i :style="{background:color}" :title="label"></i>{{ formatCount(live?.[key]) }}
              </span>
            </strong>
            <MetricTrend v-if="liveRows.length" :metric="chart" :rows="liveTimeline" />
          </section>
        </div>
        <p v-if="!liveRows.length"><small>近 60 分钟暂无队列统计</small></p>
      </section>
      <section class="cache-health repair">
        <div class="cache-health-heading">
          <h3><Tools />自动修复</h3>
          <span class="badge" :class="{offline:integrity.unresolved,warn:integrity.current || integrity.retrying}">{{ !integrity.running ? '等待实时采集' : !integrity.enabled ? '已暂停' : integrity.current ? '处理中' : integrity.unresolved ? '存在未修复时段' : '监测中' }}</span>
        </div>
        <dl class="cache-metrics">
          <div v-for="[key,label] in repairLabels" :key="key"><dt>{{ label }}</dt><dd :class="{unresolved:key==='unresolved' && integrity[key]}">{{ integrity.running ? formatCount(integrity[key]) : '—' }}</dd></div>
        </dl>
        <div class="hour-line">
          <span>本次监测补回 <b>{{ integrity.running ? formatCount(integrity.added) : '—' }}</b> 点</span>
          <small title="实时写入优先，迟到数据写入后只补剩余缺点。">按通道和 5 分钟时段统计</small>
        </div>
        <p v-if="integrity.current">正在处理 {{ integrity.current }}</p>
        <p v-if="integrity.error" class="failure">{{ integrity.error }}</p>
      </section>
      <section class="cache-health integrity">
        <div class="cache-health-heading">
          <h3><CircleCheck />SAC 完整性 <small v-if="hour?.selected">上小时 {{ hourTitle }}</small></h3>
          <span v-if="hour?.selected && !data.hour_error" class="badge" :class="{good:hour.complete === hour.selected,warn:hour.partial.length}">
            {{ hour.complete === hour.selected ? '全部完整' : hour.partial.length ? '存在缺测' : hour.pending ? '核验中' : '有通道无记录' }}
          </span>
        </div>
        <dl class="cache-metrics hour-grid">
            <div v-for="[key,label,n] in hourSummary" :key="key">
              <dt><i :class="key" />{{ label }}</dt><dd>{{ formatCount(n) }} <small v-if="n != null">个通道</small></dd>
            </div>
        </dl>
        <p v-if="data.hour_error" class="failure">无法读取整小时核验记录</p>
        <template v-else-if="hour?.selected">
          <div class="hour-bar" aria-hidden="true">
            <span v-for="[key,label,n] in hourSummary" :key="key" :class="key" :style="{flex:n}" :title="label+' '+formatCount(n)"></span>
          </div>
          <div class="hour-line">
            <span>已核验 {{ hour.complete + hour.partial.length }} / {{ hour.selected }} 个通道</span>
            <span v-if="hour.expected">缺 {{ formatCount(hour.missing) }} 点</span>
            <button v-if="hour.partial.length" @click="emit('review',hour)">选取缺测通道补采</button>
          </div>
        </template>
        <p v-else><small>暂无启用的采集通道</small></p>
        <p v-if="integrity.running && integrity.scan_error" class="failure">{{ integrity.scan_error }}</p>

      </section>
      <section class="cache-health manual-state">
        <div class="cache-health-heading">
          <h3><Download />手动补采</h3>
          <span class="badge" :class="data.manual.running ? 'good' : data.manual.resumable ? 'warning' : 'neutral'">{{ data.manual.running ? '补采中' : data.manual.resumable ? '已暂停' : data.manual.total_seconds ? '已结束' : '未启动' }}</span>
        </div>
        <dl class="cache-metrics">
          <div><dt>首轮进度</dt><dd>{{ percent(data.manual.done_seconds,data.manual.total_seconds) }}</dd></div>
          <div><dt>接收样点</dt><dd>{{ data.manual.total_seconds ? formatCount(data.manual.samples) : '—' }}</dd></div>
          <div><dt>新增样点</dt><dd>{{ data.manual.total_seconds ? formatCount(data.manual.added) : '—' }}</dd></div>
          <div><dt title="失败或缺测次数">失败或缺测</dt><dd :class="{loss:data.manual.failed}">{{ data.manual.total_seconds ? formatCount(data.manual.failed) : '—' }}</dd></div>
        </dl>
        <progress v-if="data.manual.total_seconds" :value="data.manual.done_seconds" :max="data.manual.total_seconds" aria-label="手动补采首轮进度" />
        <p v-if="!data.manual.total_seconds"><small>可从完整性核验中选取缺测通道，或在设置中指定时段。</small></p>
        <p v-if="data.manual.current">正在补采 {{ data.manual.current }}</p>
      </section>
    </div>
    <p v-else-if="!error" class="panel-empty">正在读取运行状态…</p>
  </section>
  <article v-else-if="view === 'stations'" class="panel table-panel jo-stations">
    <div class="panel-heading">
      <h2>JOPENS 台站列表 <span v-if="config && !error" class="badge good" title="同一台网下，任一实时通道在线即计为一台">在线 {{ onlineStationCount }} 台</span></h2>
      <span>{{ stationCountAll }} 台 · {{ rows.length }} 个通道</span>
      <small>实时状态每 {{ realtimeRefreshSeconds }} 秒刷新</small>
    </div>
    <StationFilters v-model:search="stationSearch" v-model:filter="filter" label="搜索 JOPENS 台站" />
    <p v-if="confirmingRemoval" class="online-window" role="status">从本地列表移除 {{ chosen.length }} 个离线通道，保留订阅和历史文件。重新上线后自动恢复显示。</p>
    <p v-if="removalError" class="failure" role="alert">{{ removalError }}</p>
    <p v-if="error || menuError" class="failure" role="alert">{{ error || menuError }}</p>
    <div v-if="!error" class="table-scroll">
      <table aria-label="JOPENS 实时通道">
        <thead><tr>
          <th>台网.台站</th>
          <th>项目</th>
          <th :title="'按最近 ' + (config?.timeout ?? '—') + ' 秒的实时收数判断'">状态</th>
          <th>位置码</th><th>分量</th><th>采样率</th><th>采集模式</th>
          <th title="当前通道已封存且仍在索引中的 SAC 文件，包含已转存文件">SAC 文件数</th>
          <th>最新波形时间</th><th>最新数据时间</th>
          <LiveActions :count="selectingOffline ? 0 : chosen.length" :offline-count="selectingOffline ? chosen.length : 0"
            :confirming="confirmingRemoval" :deleting="deletingChannels" @remove="confirmingRemoval = true"
            @cancel="confirmingRemoval = false" @confirm="removeChannels" @preview="emit('preview', chosen)" @clear="clearChannels" />
        </tr></thead>
        <tbody>
          <tr v-for="r in shown" :key="r.id" class="station-row" :class="{ 'file-selected': selectedChannels.has(r.id) }">
            <td>{{ r.station }}</td>
            <td data-label="项目" class="station-project">{{ projectsForStation(r.stationCode) || '—' }}</td>
            <td class="connection"><StationStatus :status="r.status" /></td>
            <td data-label="位置码">{{ r.location || '—' }}</td>
            <td data-label="分量">{{ r.channel }}</td>
            <td data-label="采样率">{{ r.rate ? r.rate + ' Hz' : '—' }}</td>
            <td data-label="采集模式">{{ r.mode }}<span v-if="r.supplement" class="supplement">{{ r.supplement }}</span></td>
            <td class="file-count" data-label="SAC 文件数">{{ fileCounts ? formatCount(fileCounts[r.id] ?? 0) : '—' }}</td>
            <td class="timestamp" data-label="最新波形时间">{{ stationTime(r.live?.written) }}</td>
            <td class="timestamp" data-label="最新数据时间">{{ stationTime(r.live?.latest) }}</td>
            <LiveActions :row="r" :selected="selectedChannels.has(r.id)" :deleting="deletingChannels" @toggle="toggleChannel(r)" @preview="emit('preview', [r])" />
          </tr>
          <tr v-if="!shown.length"><td colspan="11" class="empty">{{ loading || !config ? '正在获取通道…' : config.address ? '没有匹配的通道' : '请先在系统设置中保存 JOPENS 服务器地址' }}</td></tr>
        </tbody>
      </table>
    </div>
    <PageNavigation v-if="!error && filtered.length" :total="filtered.length" unit="个通道" :size="pageSize"
      :page="page" :pages="pages" @change="page = $event" @resize="pageSize = $event" />
  </article>
  <div v-else class="interactive-form jo">
    <p v-if="!config" :class="error ? 'failure' : 'panel-empty'">{{ error || '正在读取设置…' }}</p>
    <template v-else>
      <section class="server panel">
        <header>
          <Connection /><h2>JOPENS 连接设置</h2><small v-if="dirty" class="draft">有未保存的更改</small>
          <ElButton class="save-button" type="primary" :loading="busy === 'save'" :disabled="!!busy || !dirty" @click="action('save')">保存设置</ElButton>
        </header>
        <fieldset class="settings-edit-fields server-line" :disabled="!!busy">
          <label>服务器地址
            <ElInput id="jo-address" :model-value="config.address" placeholder="http://主机:8080/jopens-sss/" @update:model-value="addressChanged" />
          </label>
          <label>用户名
            <ElInput v-model="config.username" placeholder="请输入用户名" autocomplete="off" />
          </label>
          <label>密码
            <ElInput v-model="config.password" type="password" show-password autocomplete="new-password"
              :placeholder="passwordStored ? '留空使用已保存的密码' : '请输入密码'" />
          </label>
          <div class="server-buttons">
            <ElButton :loading="busy === 'login'" :disabled="!config.address || !config.username" @click="action('login')">登录</ElButton>
            <ElButton :icon="RefreshRight" :loading="busy === 'menu'" :disabled="!config.address" @click="action('menu')">同步通道</ElButton>
          </div>
        </fieldset>
        <p v-if="config.address !== saved.config.address" class="settings-note">更换服务器后，请重新选择各采集方式的通道。</p>
        <p v-if="error" class="failure" role="alert">{{ error }}</p>
        <p v-else-if="message" class="success-note" role="status">{{ message }}</p>
        <p v-else class="settings-note">三种采集方式共用服务器，账号用于 SSS 登录。<span v-if="config.address.startsWith('http://')">HTTP 明文传输凭据，请仅在可信网络中使用。</span></p>
      </section>
      <section class="panel mode-panel">
        <nav aria-label="JOPENS 采集方式">
          <button v-for="[key,label,icon] in modes" :key="key" type="button" :aria-pressed="mode === key" @click="changeMode(key)">
            <component :is="icon" />{{ label }}<small>{{ tabState(key) }}</small>
          </button>
        </nav>
        <fieldset class="settings-edit-fields" :disabled="!!busy" @change="message = ''">
          <section v-if="!isHistory" class="mode-options">
            <div class="mode-description">
              <label v-if="isLive" class="toggle">
                <input type="checkbox" role="switch" v-model="config.realtime" />启用 SSS 实时采集
              </label>
              <label v-else class="toggle">
                <input type="checkbox" role="switch" v-model="config.enabled" />启用 AWS 定时采集
              </label>
              <p class="settings-note" v-if="isLive">主采集方式。持续接收 SSS 实时包，断线自动重连，仅写入已选通道。</p>
              <p class="settings-note" v-else>按设定周期从 AWS 获取数据，重新开启后从上次进度继续。</p>
            </div>
            <div v-if="isLive" class="mode-description">
              <label class="toggle"><input type="checkbox" role="switch" v-model="config.repair.enabled" />自动修复缺测</label>
              <p class="settings-note">{{ !config.realtime ? '需先开启实时采集。' : config.repair.enabled ? 'AWS 只补缺点，写入后重新核查。' : '仅核查，后台修复暂停。' }}</p>
            </div>
            <div v-else class="mode-description">
              <label class="toggle">
                <input type="checkbox" role="switch" v-model="config.fetch_full" :true-value="false" :false-value="true" />跳过完整时段
              </label>
              <p class="settings-note">开启后只补缺失数据。关闭后，非实时通道按完整时段下载。</p>
            </div>
            <details v-if="isLive" class="wide repair-options">
              <summary>核查与重连设置 · 每 {{ config.repair.period }} 秒核查 · 等待迟到数据 {{ config.repair.grace }} 秒</summary>
              <label class="toggle"><input type="checkbox" v-model="config.compact_stations" />长台站列表尝试正则订阅（实验性）</label>
              <p class="settings-note">仅在列表过长时使用。连接失败或断开后改用全站订阅。部分通道未返回时无法自动判断，请对照原有在线通道核查。</p>
              <div class="schedule-fields">
              <label>重连间隔 <span>1–300 秒</span><input type="number" v-model.number="config.reconnect" min="1" max="300" /></label>
              <label>收数超时 <span>5–600 秒</span><input type="number" v-model.number="config.timeout" min="5" max="600" /></label>
            </div>
            <div class="schedule-fields">
              <label>核查周期（秒）<select v-model.number="config.repair.period"><option v-for="n in [10,15,30,60,150,300]" :key="n" :value="n">{{ n }}</option></select></label>
              <label v-for="[key,title,min,max,unit] in repairFields" :key="key">{{ title }}<span>{{ min }}–{{ max }} {{ unit }}</span>
                <input type="number" v-model.number="config.repair[key]" :min="min" :max="max" />
              </label>
            </div>
            <div class="row">
              <label class="toggle"><input type="checkbox" v-model="config.repair.hourly" />整点复核</label>
              <label class="toggle"><input type="checkbox" v-model="config.repair.daily" />每日复核</label>
              <label class="toggle"><input type="checkbox" v-model="config.repair.pre_archive" />归档前复核</label>
            </div>
              <p class="settings-note">追溯范围用于服务中断后的补查。整点、每日和归档前复核只处理本地未转存的缺测文件。</p>
            </details>
            <dl v-if="isLive" class="subscription">
              <div><dt>订阅台站</dt><dd>{{ stationCount }}</dd></div>
              <div><dt>订阅通道</dt><dd>{{ selected.length }}</dd></div>
              <div><dt>分量</dt><dd class="components">{{ components.join(' · ') || '—' }}</dd></div>
            </dl>
            <div v-else class="schedule-fields wide timing">
              <label>采集周期 <span>10–300 秒</span><input type="number" v-model.number="config.interval" min="10" max="300" /></label>
              <label>采集延迟 <span>0–3600 秒</span><input type="number" v-model.number="config.delay" min="0" max="3600" /></label>
            </div>
            <p v-if="!isLive && sharedCount" class="overlap wide">
              <strong>{{ sharedCount }} 个通道同时选择了实时采集</strong>。这些通道始终跳过完整时段，最近 {{ Math.max(config.delay,config.repair.grace) }} 秒优先接收实时数据。
            </p>
          </section>
          <div v-else class="history-grid">
            <section class="range-box">
              <header>
                <h2>{{ history.running ? '新任务时间' : '补采时间' }}</h2>
                <select v-model="untilNow" aria-label="快捷范围截止时间" @change="chooseRange(quickRange)">
                  <option :value="false">截至今日零点</option>
                  <option :value="true">截至现在</option>
                </select>
              </header>
              <div class="hour-pick">
                <span>上小时</span>
                <ElButton size="small" :loading="busy==='partial'" :disabled="!!busy || dirty" @click="action('partial')">选取缺测通道</ElButton>
              </div>
              <div class="quick-ranges" role="group" aria-label="快速选择补采时间">
                <button v-for="[range, label] in quickRanges" :key="range" type="button"
                  :aria-pressed="quickRange === range" @click="chooseRange(range)">{{ label }}</button>
              </div>
              <div class="date-pair">
                <label>开始时间<input type="datetime-local" step="1" v-model="begin" @input="quickRange = null" /></label>
                <label>结束时间<input type="datetime-local" step="1" v-model="end" @input="quickRange = null" /></label>
              </div>
              <p class="settings-note">北京时间，不含结束时刻。与实时采集重叠时会等待迟到数据。{{ history.running ? '调整选项不影响当前任务。' : '自动跳过完整时段，优先补缺。' }}</p>
            </section>
            <section class="task-box">
              <header>
                <h2>补采任务</h2>
                <span class="badge" :class="{good: history.running}">{{ taskLabel }}</span>
                <ElButton v-if="history.running" size="small" type="danger" plain :loading="busy === 'stop'" @click="action('stop')">暂停补采</ElButton>
                <template v-else-if="history.resumable">
                  <ElButton :disabled="!!busy" @click="action('resume')">继续补采</ElButton>
                  <ElButton :loading="busy === 'discard'" :disabled="!!busy" @click="action('discard')">清除断点</ElButton>
                </template>
                <ElButton v-else type="primary" :loading="busy === 'start'" :disabled="!begin || !end || !selected.length" @click="action('start')">开始补采</ElButton>
              </header>
              <div v-if="history.total_seconds" class="settings-note">
                首轮进度 {{ percent(history.done_seconds,history.total_seconds) }}
                <progress :value="history.done_seconds" :max="history.total_seconds" />
                已核查时段完整率（补采前 → 首轮补采后） {{ percent(history.before,history.expected) }} → {{ percent(history.after,history.expected) }}
              </div>
              <dl>
                <div><dt>接收样本</dt><dd>{{ history.samples.toLocaleString() }}</dd></div>
                <div><dt>新增 / 重复</dt><dd>{{ history.added }} / {{ history.duplicates }}</dd></div>
                <div><dt>跳过完整时段</dt><dd>{{ history.skipped }}</dd></div>
                <div><dt>失败或缺测次数</dt><dd :class="{ warn: history.failed }">{{ history.failed.toLocaleString() }}</dd></div>
              </dl>
              <div v-if="taskDetail.id" class="task-detail">
                <p>{{ history.current ? '正在采集' : '最近处理' }} <strong>{{ taskDetail.id }}</strong></p>
                <p>{{ taskDetail.time }}</p>
              </div>
              <p v-else class="settings-note">{{ history.resumable ? '继续补采将使用断点保存的服务器、通道和时段。' : history.running ? '正在准备补采…' : '启动后将在这里显示通道和写入进度。' }}</p>
              <details v-if="history.error && taskLabel !== '已停止'" class="task-error">
                <summary>最近异常</summary>
                <p>{{ history.error }}</p>
              </details>
            </section>
          </div>
          <div class="channel-title">
            <h2>{{ isHistory ? '补采通道' : isLive ? '实时通道' : '定时通道' }}</h2>
            <span>已选 <b>{{ selected.length }}</b> / {{ channels.length }}</span>
            <span v-if="!isLive">{{ stationCount }} 个台站</span>
          </div>
          <div class="row channel-tools">
            <ElInput v-model="search" class="grow" :prefix-icon="Search" placeholder="搜索台站或分量" clearable />
            <label class="check"><input type="checkbox" v-model="onlySelected" />仅看已选</label>
            <ElButton :disabled="!visible.length" @click="selected = [...new Set([...selected, ...visible])]">全选筛选结果</ElButton>
            <ElButton :disabled="!selected.length" @click="selected = []">清空</ElButton>
          </div>
          <div class="channels" v-if="channels.length">
            <label v-for="id in visible" :key="mode + id"><input type="checkbox" :value="id" v-model="selected" />{{ id }}</label>
            <span v-if="!visible.length">没有匹配的通道</span>
          </div>
          <p v-else class="settings-note">填写服务器地址并同步通道后，在这里选择台站和分量。</p>
        </fieldset>
      </section>
    </template>
  </div>
</template>

<style scoped>
.jo-status {container-type:inline-size;font-variant-numeric:tabular-nums;--pad:20px}
.jo-status .panel-heading,.jo-status header,.jo-status .chart-heading,.jo-status .chart-foot {display:flex;align-items:center;flex-wrap:wrap;gap:8px 12px}
.jo-status .panel-heading h2 {margin-right:auto}
.jo-status .status-stale {margin:0 var(--pad) 12px;padding:8px 12px;border-radius:7px;color:#875010;background:#fff5df;font-size:13px}
.jo-status .panel-heading .config-path,.jo-status h3 small {font-weight:400;margin-left:6px}
.jo-status .modes {display:grid;grid-template-columns:repeat(2,minmax(0,1fr));gap:12px;padding:0 var(--pad) var(--pad);overflow-wrap:anywhere;font-size:13px}
.jo-status .modes > * {min-width:0;container-type:inline-size;border:1px solid var(--border);border-radius:var(--radius-card);padding:12px 16px}
.jo-status .live {--tone:#088677;--wash:#e8f8f5;--bar:#21b29f}
.jo-status .scheduled {--tone:var(--accent);--wash:var(--accent-soft);--bar:var(--accent)}
.jo-status .feed header {margin:-12px -16px 7px;padding:7px 16px;background:var(--wash);border-radius:9px 9px 0 0;color:var(--tone)}
.jo-status .feed header svg {color:inherit}
.jo-status .feed header .badge.neutral {background:#ffffffbd}
.jo-status .feed-stats {display:grid;grid-template-columns:repeat(3,minmax(0,1fr));gap:5px 0;margin:0 0 7px}
.jo-status .feed-stats div:not(:nth-child(3n+1)),.jo-status .cache-metrics div+div {padding-left:12px;border-left:1px solid var(--border)}
.jo-status .feed-stats dd {margin:2px 0 0;font-size:15px;font-weight:650}
.jo-status .feed-stats div:nth-child(n+4) dd {color:var(--tone)}
.jo-status .cache-health h3 {display:flex;align-items:center;gap:6px}
.jo-status .cache-health h3 svg {width:16px;color:var(--accent)}
.jo-status .chart-heading,.jo-status .chart-foot {justify-content:space-between;gap:4px;font-size:12px}
.jo-status .ingest-legend {margin:0;gap:4px 9px}
.jo-status .ingest-chart {margin:5px 0;position:relative;gap:2px;height:48px}
.jo-status .ingest-chart.empty {background:#f6f9fd;border:none;border-radius:6px}
.jo-status .ingest-chart span {max-width:none;min-width:0}
.jo-status .ingest-chart span.missing {background:#eef3fa;height:100%}
.jo-status .ingest-legend :deep(.missing) {background:#e2eaf4}
.jo-status .feed .good {--ingest-color:var(--bar)}
.jo-status .ingest-chart span:hover {filter:brightness(.85)}
.jo-status .scheduled .ingest-chart span {position:absolute;bottom:0}
.jo-status .ingest-chart > small {margin:auto}
.jo-status .feed-info {display:grid;grid-template-columns:repeat(2,minmax(0,1fr));gap:3px 16px;margin:6px 0 0;padding-top:6px;border-top:1px solid var(--border);font-size:12px}
.jo-status .feed-info div {display:flex;justify-content:space-between;align-items:baseline;gap:8px}
.jo-status .feed-info dd {text-align:right;margin:0;font-variant-numeric:tabular-nums}
.jo-status .feed-info dt {flex:none}
@container(max-width:540px){
  .jo-status .feed-info dd,.jo-status .feed-info dt {font-size:11px}
  .jo-status .feed-info div {gap:4px}
}
@container(max-width:435px){
  .jo-status .feed-info {grid-template-columns:1fr}
}
.jo-status .queue .cache-health-heading {gap:4px 10px}
.jo-status .queue .cache-health-heading h3 {margin-right:auto}
.jo-status .queue-charts {display:grid;grid-template-columns:repeat(4,minmax(0,1fr));margin:9px -10px 0}
.jo-status .mini-metric {padding:0 10px}
.jo-status .queue-charts .mini-metric:nth-child(3) {border-left:1px solid var(--border)}
.jo-status .cache-health-heading {align-items:center;min-height:22px}
.jo-status .cache-metrics {margin:9px 0 0;grid-template-columns:repeat(4,minmax(0,1fr));gap:0}
.jo-status .cache-metrics dd {margin-top:2px;font-size:14px;line-height:1.35}
.jo-status .hour-bar {display:flex}
.jo-status progress {display:block;appearance:none;background:#e2eaf4}
.jo-status progress::-webkit-progress-bar {background:#e2eaf4}
.jo-status progress::-webkit-progress-value {background:var(--accent)}
.jo-status .hour-bar,.jo-status progress {width:100%;height:5px;margin:8px 0 0;border:0;border-radius:4px;overflow:hidden;accent-color:var(--accent)}
.jo-status .cache-health p {margin-top:6px;line-height:1.45}
.jo-status .cache-health .hour-line {margin-top:7px;font-size:12px}
.jo-status .cache-health .hour-detail {margin:4px 0 0}
.jo-status .cache-health .failure {padding:6px 9px;font-size:12px}
@container(max-width:470px){
  .jo-status .cache-metrics {gap:3px}
  .jo-status .cache-metrics div+div {padding-left:5px}
  .jo-status .cache-metrics dt,.jo-status .cache-metrics small {font-size:11px}
  .jo-status .cache-metrics dd {font-size:13px}
  .jo-status .mini-metric h4 {font-size:11px}
}

.jo-status article p {line-height:1.7;margin-top:6px}


.jo-status header {gap:7px}
.jo-status header svg {width:16px;color:var(--accent)}
.jo-status h3 {font-size:14px;margin:0}
.jo-status header .badge {margin-left:auto}
.jo-status small,.jo-status dt,.jo-status .hour-line small {color:var(--muted);font-size:12px}





.jo-status .cache-metrics dd.unresolved {color:#b42318}
.jo-status .warn,.jo-status .cache-metrics dd.loss {color:#a05200}
.jo-status .warn {background:#fff1db}
.jo-status .complete {background:#12947d}
.jo-status .partial {background:#e49736}
.jo-status .unknown {background:#bac8d9}
.jo-status > .failure,.jo-status .modes > .failure {margin:0 var(--pad) 16px}


@container(max-width:1050px){
  .jo-status .modes {--pad:12px;gap:10px}
}
@container(max-width:445px){
  .jo-status .feed-stats div:not(:nth-child(3n+1)) {padding-left:6px}
  .jo-status .feed-stats dt {font-size:11px}
  .jo-status .feed-stats dd {font-size:13px}
  .jo-status .queue-charts {grid-template-columns:repeat(2,minmax(0,1fr));gap:8px 0}
  .jo-status .queue-charts .mini-metric:nth-child(3) {border:0}
}
@container(max-width:760px){
  .jo-status .modes {grid-template-columns:minmax(0,1fr)}
  .jo-status .panel-heading .config-path {display:block;margin:4px 0 0}
}
.jo-stations td.station-project {max-width:16em;white-space:normal;overflow-wrap:anywhere}
.jo-stations .supplement {display:block;color:var(--accent);font-weight:600}
.jo-stations .panel-heading {display:flex;flex-wrap:wrap;gap:12px;align-items:center;justify-content:flex-start;font-size:13px;color:var(--muted)}
.jo-stations .panel-heading small {margin-left:auto}
.jo-stations h2 {color:#192c45}
@container(max-width:850px){
  .jo-stations thead:not(:has(.live-bulk)), .jo-stations thead th:not(.live-actions-cell) {position:absolute;clip-path:inset(100%);width:1px;height:1px;overflow:hidden}
  .jo-stations thead:has(.live-bulk) {display:flex;justify-content:flex-end}
  .jo-stations .station-row .live-actions-cell {position:static;grid-column:1/-1;width:auto;text-align:right}
  .jo-stations .station-row.file-selected {background:var(--accent-soft)}
  .jo-stations table,.jo-stations tbody {display:block}
  .jo-stations .station-row {display:grid;grid-template-columns:repeat(5,minmax(0,1fr));gap:10px;padding:14px;border-top:1px solid var(--border)}
  .jo-stations .station-row td {padding:0;border:0;white-space:normal;overflow-wrap:anywhere}
  .jo-stations .station-row td:first-child {grid-row:1;grid-column:1/4}
  .jo-stations .station-row td.connection {grid-row:1;grid-column:4/6;justify-self:end}
  .jo-stations .station-row td.station-project {grid-column:1/-1;max-width:none}
  .jo-stations .station-row td.timestamp {grid-column:span 2}
  .jo-stations .station-row td[data-label]::before {content:attr(data-label);display:block;color:var(--muted);font-size:11px;margin-bottom:3px}
  .jo-stations .station-row td.timestamp:nth-last-child(2) {grid-column:span 3;padding-right:0}
}
@container(max-width:540px){
  .jo-stations .panel-heading small {margin-left:0}
  .jo-stations .station-row {grid-template-columns:repeat(2,minmax(0,1fr))}
  .jo-stations .station-row td:first-child {grid-column:1}
  .jo-stations .station-row td.connection {grid-column:2}
  .jo-stations .station-row td.file-count,.jo-stations .station-row td.timestamp:nth-last-child(2) {grid-column:span 2}
  .jo-stations .station-row td:is(.timestamp,.file-count)::before {display:inline-block;width:9em;margin:0}
}

.jo { font-size:13px; min-width:0; container-type:inline-size; gap:16px; grid-template-columns:minmax(0,1fr) }
.jo .panel { margin:0; min-width:0 }
.jo .settings-note { font-size:12px; line-height:1.5; max-width:none }
.jo .server { padding:14px 20px }
.jo .server header,.jo .server-buttons,.jo .toggle { display:flex; align-items:center; gap:9px }
.jo .server header > svg { width:18px; color:var(--accent) }
.jo .server header .el-button { margin-left:auto }
.jo .server-buttons .el-button { margin:0 }
.jo .server .server-line { padding:0; margin-top:10px; grid-template-columns:minmax(0,2fr) minmax(0,1fr) minmax(0,1.2fr) auto; align-items:end }
.jo .server p { margin:10px 0 0 }
.jo .mode-options { display:grid; grid-template-columns:minmax(0,1fr) minmax(0,1fr); gap:16px 24px; align-items:start; padding:18px; background:var(--surface-tint); border:1px solid var(--border); border-radius:var(--radius-card) }
.jo .mode-description p { margin-top:8px }
.jo .mode-description .toggle { display:flex; align-items:center; gap:9px; line-height:20px }
.jo .toggle { font-weight:650; font-size:15px; cursor:pointer; width:fit-content }
.jo .toggle input[type=checkbox] { appearance:none; background:#9aabc0; border-radius:14px; flex:none; width:36px; height:20px; border:0; padding:3px; cursor:pointer }
.jo .toggle input:checked { background:var(--accent) }
.jo .toggle input::before { display:block; content:''; border-radius:50%; background:white; width:14px; height:14px }
.jo .toggle input:checked::before { transform:translateX(16px) }
.jo .subscription { margin:0; display:grid; grid-template-columns:1fr 1fr 1.5fr; gap:12px }
.jo .subscription div { padding-left:18px; border-left:1px solid #dbe6f6 }
.jo .subscription dd { margin:6px 0 0; font-size:20px; font-weight:650 }
.jo .subscription .components { font-size:14px; line-height:26px; overflow-wrap:anywhere }
.jo .subscription dt,.jo .schedule-fields span { color:var(--muted); font-size:12px }
.jo .schedule-fields { display:grid; grid-template-columns:repeat(2,minmax(0,1fr)); gap:16px }
.jo .schedule-fields label { grid-template-columns:auto 1fr; align-items:center }
.jo .schedule-fields span { justify-self:end }
.jo .schedule-fields input { grid-column:1/-1; min-width:0; width:100%; background:white; color:#29415a }
.jo .history-grid { display:grid; grid-template-columns:minmax(0,1.1fr) minmax(0,1fr); gap:16px; font-variant-numeric:tabular-nums }
.jo .history-grid section { min-width:0; border:1px solid var(--border); padding:16px 18px; border-radius:var(--radius-card) }
.jo .history-grid header,.jo .channel-title { display:flex; align-items:center; gap:10px }
.jo .history-grid header { min-height:32px }
.jo .history-grid header > :last-child { margin-left:auto }
.jo .range-box { display:grid; align-content:start; gap:14px }
.jo .quick-ranges { display:grid; grid-template-columns:repeat(5,1fr); gap:7px }
.jo .quick-ranges button, .jo .range-box select { padding:7px 4px; background:white; color:#29415a; border:1px solid var(--border-strong); border-radius:3px; font:inherit }
.jo .range-box h2 { white-space:nowrap }
.jo .range-box header > select:last-child { width:auto; margin-left:0; color:#315889; padding:5px 8px }
.jo .date-pair { display:grid; grid-template-columns:repeat(2,minmax(0,1fr)); gap:12px }
.jo .date-pair input { width:100%; min-width:0; box-sizing:border-box; color:#29415a; font:inherit }
.jo .range-box .settings-note { font-size:12px; line-height:1.5 }
.jo .task-box { background:var(--surface-tint); overflow-wrap:anywhere }
.jo .task-box dl { display:grid; grid-template-columns:1.15fr 1fr; row-gap:10px; margin:12px 0; padding-bottom:12px; border-bottom:1px solid #dde7f5 }
.jo .task-box dl > div:nth-child(even) { padding-left:18px; border-left:1px solid #dde7f5 }
.jo .task-box dt,.jo .channel-title span { color:var(--muted); font-size:12px }
.jo .task-box dd { margin:4px 0 0; font-size:21px; font-weight:650 }
.jo .task-detail { color:var(--muted); line-height:1.65 }
.jo .task-detail strong { color:#1f426a; font:600 13px monospace; margin-left:6px }
.jo .task-error,.jo .task-box .warn { color:#ab500c }
.jo .task-error { margin-top:6px; font-size:12px }
.jo .task-error summary { cursor:pointer; width:fit-content }
.jo .task-error p { margin-top:4px; line-height:1.6 }
.jo .channel-title { padding-top:4px }
.jo .channel-title b { color:var(--accent) }
.jo .quick-ranges button:hover { border-color:#8ebcff; color:var(--accent) }
.jo .quick-ranges button[aria-pressed=true] { background:var(--accent); border-color:var(--accent); color:white }
.jo .row, .jo .channels label, .jo .check, .jo nav, .jo nav button { display:flex; align-items:center; gap:8px }
.jo .row { align-items:end; flex-wrap:wrap; gap:12px }
.jo .row .check { min-height:32px }
.jo .row .el-button { margin:0 }
.jo .grow { flex:1 1 190px; width:auto }
.jo .repair-options { border-block:1px solid var(--border); padding:12px 0 }
.jo .repair-options > div {margin:14px 0}
.jo .repair-options summary,.jo-status summary {cursor:pointer;color:#315889;line-height:1.6}
.jo .repair-options .toggle {font-size:13px}
.jo .overlap,.jo .hour-pick {padding:10px 12px;background:var(--accent-soft);color:#274f87;border-radius:6px;line-height:1.6}
.jo .hour-pick {display:flex;align-items:center;gap:8px;flex-wrap:wrap}
.jo .hour-pick .el-button {margin:0}
.jo nav small {font-weight:400;color:var(--muted)}
.jo .draft {color:#a05200}


.jo-status .hour-grid i {display:inline-block;width:8px;height:8px;border-radius:3px;margin-right:5px}
.jo-status .pending-file {background:var(--accent)}
.jo-status .hour-line {display:flex;align-items:center;gap:6px 15px;flex-wrap:wrap}
.jo-status .hour-line button {border:none;background:none;color:var(--accent);padding:0;font-weight:600;cursor:pointer}





@container(max-width:540px){

  .jo nav button {flex-direction:column;gap:3px}
  .jo .server header {flex-wrap:wrap}
}
.jo .repair-options .row {flex-wrap:wrap;gap:20px}
.jo .schedule-fields select,.jo .wide,.jo .subscription {grid-column:1/-1}
.jo .timing {column-gap:24px; border-top:1px solid var(--border); padding-top:14px}
.jo progress {display:block;width:100%;accent-color:#087760}
.jo nav { margin:18px 20px; flex-wrap:wrap }
.jo nav button[aria-pressed=true] small { color:inherit }
.jo nav svg { width:16px }
.jo .channels { display:grid; grid-template-columns:repeat(auto-fill,minmax(166px,1fr)); gap:6px; padding:10px; max-height:210px; overflow:auto; border:1px solid var(--border); border-radius:8px; font-family:monospace }
.jo .channels label { cursor:pointer; padding:7px 9px; border-radius:4px }
.jo .channels label:has(:checked) { background:var(--accent-soft); color:var(--accent-strong) }
.jo input[type=checkbox] { width:15px; height:15px; margin:0; accent-color:var(--accent) }
.jo input:not([type=checkbox]) { min-height:32px; border:1px solid var(--border-strong); border-radius:3px; padding:4px 8px }
@container(max-width:820px){
  .jo .history-grid {grid-template-columns:1fr}
  .jo .server .server-line {grid-template-columns:1fr 1fr}
  .jo .server-line label:first-child,.jo .server-buttons {grid-column:1/-1}
  .jo .subscription div:first-child {border:0; padding:0}
}
@container(max-width:720px){
  .jo .mode-options {grid-template-columns:minmax(0,1fr)}
}
@container(max-width:560px){
  .jo nav {margin-inline:12px;gap:4px}
  .jo nav button {flex:1;padding-inline:4px}
  .jo nav svg {display:none}
  .jo .server { padding:14px 12px }
  .jo .server .server-line {grid-template-columns:minmax(0,1fr) minmax(0,1.3fr); gap:10px}
  .jo .server-buttons .el-button {flex:1}
  .jo .channel-tools .grow {grid-column:1/-1}
  .jo .mode-options {padding:12px; gap:14px}
  .jo .subscription {gap:8px; grid-template-columns:1fr 1fr 1.7fr}
  .jo .subscription div {padding-left:8px}
  .jo .subscription .components {font-size:12px;line-height:18px}
  .jo .schedule-fields {gap:10px}
  .jo .schedule-fields label {grid-template-columns:1fr}
  .jo .schedule-fields span {justify-self:start}
  .jo .history-grid section {padding:12px}
  .jo .date-pair {grid-template-columns:1fr}
  .jo .quick-ranges {gap:4px}
  .jo .quick-ranges button {font-size:12px; padding-inline:0}
  .jo .channel-tools {display:grid; grid-template-columns:1fr auto auto; gap:6px}
  .jo .channel-tools .el-button {padding-inline:8px}
  .jo .task-box dd {font-size:18px}
  .jo .task-detail {font-size:12px}
  .jo .channels {grid-template-columns:repeat(auto-fill,minmax(137px,1fr)); gap:4px; padding:5px}
  .jo .channels label {padding:6px 3px; font-size:12px; gap:4px}
}
</style>
