<script setup>
import PageNavigation, {
  LiveActions, MetricTrend, StationFilters, StationStatus, useStationList, usePagedRows, defaultPageSize, realtimeRefreshSeconds, statusClock, statusSignal,
  barHeight, clock, formatCount, minuteTimeline, stationTime, IngestLegend,
} from './Base.vue'
import Jopens from './Jopens.vue'
import { computed, defineAsyncComponent, defineComponent, h, nextTick, onBeforeUnmount, onMounted, reactive, ref, shallowRef, watch } from 'vue'
import { Clock, Odometer, ArrowRight, Box, Check, CircleCheck, Connection, DataLine, Delete, Document, Download, EditPen, FolderOpened, Grid, Link, Monitor, Plus, RefreshRight, Search, Setting, SwitchButton, VideoPause, VideoPlay } from '@element-plus/icons-vue'
import ElButton from 'element-plus/es/components/button/index'
import ElInput from 'element-plus/es/components/input/index'
import 'element-plus/es/components/button/style/css'
import 'element-plus/es/components/dialog/style/css'
import 'element-plus/es/components/input/style/css'
const ElDialog = defineAsyncComponent(() => import('element-plus/es/components/dialog/index'))

const BeijingTime = defineComponent({
  name: 'BeijingTime',
  setup() {
    const format = new Intl.DateTimeFormat('zh-CN', {
      timeZone: 'Asia/Shanghai', year: 'numeric', month: '2-digit', day: '2-digit',
      hour: '2-digit', minute: '2-digit', second: '2-digit', hourCycle: 'h23',
    })
    const now = ref(format.format())
    const timer = setInterval(() => { now.value = format.format() }, 1000)
    onBeforeUnmount(() => clearInterval(timer))
    return () => h('span', { class: 'beijing-time' }, [
      h(Clock, { 'aria-hidden': 'true' }), `北京时间 ${now.value}`,
    ])
  },
})

// Navigation and constants
const nav = [
  ['overview', '运行总览', Grid], ['projects', '项目管理', FolderOpened], ['stations', '台站状态', Connection],
  ['files', 'SAC 文件', Document], ['storage', '系统设置', Setting],
]
const columns = {
  stations: [['station','台站编号'],['project_names','项目'],['status','状态'],['network','网络'],['station_group','台站组'],['channels','分量'],['sample_rates_hz','采样率'],['files','SAC 文件数'],['latest','最新波形时间'],['seen','最新数据时间']],
  live: [['station','台站编号'],['network','网络'],['station_group','台站组'],['channels','分量'],['sample_rates_hz','采样率'],['files','SAC 文件数'],['latest','最新波形时间'],['seen','最新数据时间']],
  files: [['name','文件名'],['project','项目'],['station','台站编号'],['channel','分量'],['sample_rate_hz','采样率'],['start','波形开始时间'],['points','归档总点数'],['recorded_points','有效点数'],['missing','缺失点数'],['size','大小']],
}
const archivePhases = { paused: '已暂停', checking: '检测中', processing: '检查并转存', idle: '等待下次检查', retry: '待重试', stalled: '长时间未响应' }
function archiveErrorSummary(target) {
  if (target.low_space) return '归档空间不足，待转存文件保留在本地。'
  if (target.error?.includes('\n') || target.error?.length > 80) return '归档异常，请展开运行详情查看。'
  return target.error
}
const chinaDate = (daysAgo = 0, now = Date.now()) => new Date(now + 8 * 3600000 - daysAgo * 86400000).toISOString().slice(0, 10)
const refreshSeconds = 20
const state = reactive({})

// Overview and stations
const live = ref(null)
const liveError = ref('')
const stationDetailsFailed = ref(false)
const stationDetailsUpdated = ref(0)
function updateStationDetails(stations) {
  state.stations = stations
  if (offlineChoices.value.size && !deletingStation.value) {
    const seen = new Map(stations.map(row => [row.id, row.seen_ns]))
    for (const [key, row] of offlineChoices.value) {
      if (seen.get(row.id) !== row.seen_ns) {
        offlineChoices.value.delete(key)
        confirmingRemoval.value = false
      }
    }
  }
  stationDetailsUpdated.value = Date.now()
  stationDetailsFailed.value = false
}
const liveLoading = ref(false)
const ingestHealth = shallowRef(null)
const diskIO = computed(() => ingestHealth.value?.disk_io)
const diskSampleKey = 'sac-io-history-v1'
const diskSamples = shallowRef([])
const healthUpdated = ref(0)
const diskRates = computed(() => diskSamples.value.at(-1)?.sample)
const ingestHealthUnavailable = ref(false)
const mqtt = shallowRef(null)
const mqttUnavailable = ref(false)
const cards = computed(() => {
  const data = state.overview || {}
  return [['接入台站', formatCount(data.stations), '台', Monitor],
    ['今日归档', data.today_bytes == null ? null : size(data.today_bytes), '', Box], ['SAC 文件', formatCount(data.files), '个', Document]]
})
const seenFormat = new Intl.DateTimeFormat('zh-CN', { timeZone: 'Asia/Shanghai', dateStyle: 'short', timeStyle: 'medium' })
const archiveDays = ref(7)
const archiveTrend = computed(() => {
  const overview = state.overview
  if (!overview?.archive_updated) return null
  const end = Date.parse(overview.archive_updated)
  const entries = new Map((overview.trend || []).map(row => [row.day, Number(row.bytes)]))
  const days = Array.from({ length: archiveDays.value }, (_, i) => {
    const day = chinaDate(archiveDays.value - i - 1, end)
    return { day, bytes: entries.get(day) || 0 }
  })
  const total = days.reduce((sum, row) => sum + row.bytes, 0)
  const peak = Math.max(...days.map(row => row.bytes))
  const scale = Math.max(4, Math.ceil(peak / 4) * 4)
  return { days, total, peak, scale }
})
const stationSource = ref('mqtt')
const jopensStations = ref(null)
const stationLive = computed(() => live.value?.preview === false ? live.value : null)
const stationKey = ({ station, network, station_group }) => JSON.stringify([station, network, station_group])
const liveChoices = ref(new Set())
const offlineChoices = ref(new Map())
const confirmingRemoval = ref(false)
const deletingStation = ref(false)
const removalError = ref('')
function clearStationChoices() {
  liveChoices.value.clear()
  offlineChoices.value.clear()
  confirmingRemoval.value = false
  removalError.value = ''
}
async function deleteOfflineStations() {
  if (!confirmingRemoval.value || deletingStation.value || !stationLive.value) return
  const selected = [...offlineChoices.value.entries()]
  const { signal } = session
  deletingStation.value = true
  removalError.value = ''
  const removed = new Set()
  const failures = []
  try {
    for (const [key, row] of selected) {
      if (signal.aborted || !stationLive.value || !offlineChoices.value.has(key)) continue
      const query = new URLSearchParams({ id: row.id, seen_ns: row.seen_ns })
      try {
        await api(`stations?${query}`, { method: 'DELETE' })
        removed.add(row.id)
        offlineChoices.value.delete(key)
      } catch (err) {
        failures.push(row.station + ' ' + err.message)
      }
    }
    if (!signal.aborted) {
      state.stations = (state.stations || []).filter(row => !removed.has(row.id))
      if (failures.length) removalError.value = `${failures.length} 个台站删除失败，${failures[0]}`
    }
  } finally {
    confirmingRemoval.value = false
    deletingStation.value = false
    if (!signal.aborted && page.value === 'stations' && stationSource.value === 'mqtt') load(true, true)
  }
}
const chosenKey = key => liveChoices.value.has(key) || offlineChoices.value.has(key)
const isChosen = row => chosenKey(stationKey(row))
const pinnedFirst = (a, b) => Number(isChosen(b)) - Number(isChosen(a))
function toggleStation(row) {
  if (deletingStation.value) return
  confirmingRemoval.value = false
  removalError.value = ''
  const key = stationKey(row)
  if (row.status === 'offline') {
    liveChoices.value.clear()
    if (offlineChoices.value.has(key)) offlineChoices.value.delete(key)
    else {
      offlineChoices.value.set(key, row)
      stationPage.value = 1
    }
    return
  }
  offlineChoices.value.clear()
  if (liveChoices.value.has(key)) liveChoices.value.delete(key)
  else {
    liveChoices.value.add(key)
    stationPage.value = 1
  }
}
const chosenStations = computed(() => (live.value?.items || []).filter(row => liveChoices.value.has(stationKey(row))))
const liveRows = computed(() => {
  const archived = new Map((state.stations || []).map(row => [stationKey(row), row]))
  return [...(live.value?.items || [])].sort(pinnedFirst).slice(0, Math.max(10, liveChoices.value.size))
    .map(row => ({ ...archived.get(stationKey(row)), ...row, status: 'online' }))
})
const stationProjectNames = computed(() => {
  const projects = new Map()
  for (const { station, project_name } of state.stationProjects?.assignments || []) {
    if (!projects.has(station)) projects.set(station, [])
    projects.get(station).push(project_name)
  }
  return projects
})
function projectsForStation(station) {
  return stationProjectNames.value.get(station)?.join('、') ?? state.stationProjects?.default_project_name
}
const stationRows = computed(() => {
  const byStation = new Map()
  for (const row of state.stations || []) {
    byStation.set(stationKey(row), { ...row, status: stationLive.value ? 'offline' : null })
  }
  for (const row of stationLive.value?.items || []) {
    const key = stationKey(row)
    const archived = byStation.get(key)
    byStation.set(key, { ...archived, ...row, seen: Math.max(row.seen, archived?.seen ?? 0), status: 'online' })
  }
  return [...byStation.entries()]
    .sort(([a], [b]) => Number(chosenKey(b)) - Number(chosenKey(a)) || a.localeCompare(b))
    .map(([, row]) => ({
      ...row,
      project_names: projectsForStation(row.station),
    }))
})
const {
  search: stationSearch, filter: stationFilter, page: stationPage, pageSize: stationPageSize,
  filtered: filteredStations, pages: stationPageCount, shown: shownStationRows,
} = useStationList(stationRows, row => [row.network, row.station, row.station_group, row.channels].join('.'))
const rows = computed(() => {
  if (page.value === 'stations') return shownStationRows.value
  if (directoryVisible.value) return directoryRows.value
  return state.files?.items || []
})
const ingestHistory = computed(() => ingestHealth.value?.history ?? [])
const ingestLatest = computed(() => {
  const latest = ingestHealth.value?.latest
  return latest && latest.minute === ingestHealth.value.window_end_minute ? latest : {}
})
const ingestMissing = computed(() => ingestHistory.value.length > 0 && ingestLatest.value.minute == null)
const ingestAlert = computed(() => !ingestMissing.value && Boolean(ingestHealth.value?.alert))
const ingestStall = computed(() => !ingestMissing.value && Boolean(ingestHealth.value?.stall))
const ingestStations = computed(() => ingestHealth.value?.stations ?? [])
const trendMinutes = ref(60)
const visibleMinutes = computed(() => ingestBars.value.slice(-trendMinutes.value))
const ingestPeak = computed(() => Math.max(0, ...visibleMinutes.value.map(row => Number(row.submitted) || 0)))
const trendTicks = computed(() => {
  const rows = visibleMinutes.value
  if (rows.length <= 5) return rows.map(row => row.minute)
  return Array.from({ length: 5 }, (_, i) => rows[Math.round(i * (rows.length - 1) / 4)].minute)
})
const ingestLabels = { good: '正常', warning: '异常或偏高', danger: '丢弃报文', idle: '无提交', missing: '统计缺失' }
const ingestTypicalVolume = computed(() => {
  const counts = ingestHistory.value.map(row => Number(row.submitted)).filter(count => count > 0).sort((a, b) => a - b)
  if (counts.length < 5) return 0
  return (counts[Math.floor((counts.length - 1) / 2)] + counts[Math.floor(counts.length / 2)]) / 2
})
function ingestStatus(row) {
  const submitted = Number(row.submitted) || 0
  const typical = ingestTypicalVolume.value
  const queueLimit = ingestHealth.value?.queue_warn_bytes ?? 64 * 1024 ** 2
  const waitLimit = ingestHealth.value?.push_warn_ms ?? 500
  if (row.dropped > 0 || row.layout_overflow > 0) return { color: 'danger', label: '丢弃报文' }
  const warnings = []
  if (row.empty_payload > 0) warnings.push('空报文')
  if (row.queue_bytes >= queueLimit) warnings.push('写入队列积压')
  if (row.push_max_ms >= waitLimit) warnings.push('入队等待偏高')
  if (row.invalid > 0) warnings.push('解码失败')
  if (submitted > 0 && row.stale >= submitted * 0.05) warnings.push('时间越界偏多')
  if (typical > 0 && submitted >= typical * 1.5) warnings.push('提交量偏高')
  if (warnings.length) return { color: 'warning', label: warnings.join('、') }
  const color = submitted > 0 ? 'good' : 'idle'
  return { color, label: ingestLabels[color] }
}
function healthTimeline(history) {
  const health = ingestHealth.value
  return minuteTimeline(history, health?.window_end_minute, health?.window_minutes ?? 60)
}
const ingestTimeline = computed(() => healthTimeline(ingestHistory.value))
const ingestBars = computed(() => ingestTimeline.value.map(({ minute, sample }) => (
  sample ? { ...sample, ...ingestStatus(sample) } : { minute, color: 'missing', label: ingestLabels.missing }
)))
const cacheCurrent = computed(() => ingestHealth.value?.frame_cache?.current)
const cacheHistory = computed(() => ingestHealth.value?.frame_cache?.history ?? [])
const cacheTimeline = computed(() => healthTimeline(cacheHistory.value))
const retentionMetric = {
  id: 'retention', title: '缓存留存时长', format: cacheDuration,
  lines: [['span_seconds', '实际留存', '#0d9c89']], empty: '等待留存记录…',
}
const cacheMinute = computed(() => {
  const row = cacheHistory.value[0]
  const minute = Math.floor((cacheCurrent.value?.updated_at ?? 0) / 60) * 60
  return row && row.minute >= minute - 60 ? row : undefined
})
const cacheUsage = computed(() => cacheCurrent.value?.capacity_bytes
  ? Math.min(100, 100 * cacheCurrent.value.bytes / cacheCurrent.value.capacity_bytes)
  : 0)
const mqttIndicator = computed(() => {
  if (mqttUnavailable.value) return { text: '不可用', tone: 'neutral' }
  if (!mqtt.value) return { text: '查询中…', tone: 'neutral' }
  if (mqtt.value.ingest_paused) return { text: '采集暂停', tone: 'warning' }
  if (mqtt.value.enabled === false) return { text: '已暂停', tone: 'neutral' }
  if (mqtt.value.subscribed) return { text: '已连接', detail: '订阅就绪', tone: 'good' }
  if (mqtt.value.phase === 'failed') return { text: '连接失败', tone: 'offline' }
  return { text: '连接中', tone: 'warning' }
})

function size(n) {
  if (n == null) return '—'
  const index = n > 0 ? Math.min(4, Math.floor(Math.log(n) / Math.log(1024))) : 0
  return `${(n / 1024 ** index).toFixed(index ? 1 : 0)} ${['B', 'KiB', 'MiB', 'GiB', 'TiB'][index]}`
}
function cacheDuration(value) {
  if (value == null) return '—'
  const minutes = Math.floor(value / 60)
  const seconds = value % 60
  if (minutes >= 100) return [Math.floor(minutes / 60), minutes % 60, seconds].map(n => String(n).padStart(2,'0')).join(':')
  return minutes ? `${minutes} 分 ${seconds} 秒` : `${seconds} 秒`
}

const blue = 'var(--accent)'
const green = '#15a88f'
const rate = n => Number.isFinite(n) ? size(n) + '/s' : '—'
const ingestCharts = computed(() => {
  const m = ingestLatest.value
  const io = diskIO.value
  const count = formatCount
  const usage = (used, limit) => Number.isFinite(used) && limit > 0 ? 100 * used / limit : null
  const ratio = (used, limit) => used + ' / ' + limit
  return [
    { id:'volume', title:'每分钟提交 / 写入', format:count, lines:[['submitted','每分钟提交',blue],['written','每分钟写入',green]] },
    { id:'loss', warning:m.empty_payload > 0 || m.dropped > 0, title:'丢弃报文 / 空报文', format:count, lines:[['dropped','丢弃报文','#da5147'],['empty_payload','空报文','#d58a19']], danger:ingestAlert.value },
    { id:'wait', bars:true, title:'入队等待（最大）', format:n=>n+' ms', lines:[['push_max_ms','最大等待',blue]], danger:ingestStall.value },
    { id:'invalid', warning:m.invalid > 0 || m.stale > 0, title:'解码失败 / 时间越界', format:count, lines:[['invalid','解码失败','#d58a19'],['stale','时间越界',blue]] },
    { id:'queue', usage:usage(m.queue_bytes, ingestHealth.value?.queue_capacity), title:'写入队列积压', format:size, lines:[['queue_bytes','队列积压',blue]],
      value:ratio(size(m.queue_bytes),size(ingestHealth.value?.queue_capacity)),
      note:'内存待写 ' + ratio(size(ingestHealth.value?.pending_bytes),size(ingestHealth.value?.buffer_limit)) },
    { id:'sync', bars:true, title:'SAC 文件保存', live:true, format:count, lines:[['syncs_last_minute','近一分钟保存次数',green]],
      value:'近 1 分钟 ' + count(io?.syncs_last_minute) + ' 次', note:io && '繁忙时写入周期 ' + io.delay_seconds + ' 秒' },
    { id:'handles', usage:usage(io?.handles, io?.limit), title:'SAC 文件复用', live:true, format:count, lines:[['handles','打开的文件数',blue]],
      value:ratio(count(io?.handles),count(io?.limit)), note:io && io.hits + io.misses ? '复用率 ' + (100 * io.hits / (io.hits + io.misses)).toFixed(1) + '%' : '' },
    { id:'io', title:'进程磁盘读写', live:true, format:rate, lines:[['read','磁盘读取',blue],['write','磁盘写入',green]],
      empty:io?.sample_ms ? '等待下一次采样…' : '当前系统暂无读写速率' },
  ].map(chart => {
    const sample = chart.live ? diskRates.value : m
    const values = chart.lines.map(([key]) => sample?.[key] == null ? '—' : chart.format(sample[key]))
    const flagged = chart.lines.map(([key]) => (chart.warning || chart.danger) && sample?.[key] > 0)
    return { ...chart, flagged, values:chart.value ? [chart.value] : values }
  })
})

// The API returns instantaneous disk counters. Keep at most five minutes in this session.
function sampleDisk(after) {
  if (!after) { diskSamples.value = []; return }
  const minute = Math.floor(Date.now() / (1000 * realtimeRefreshSeconds)) * realtimeRefreshSeconds
  let rows = diskSamples.value
  if (!rows.length) {
    try {
      const saved = JSON.parse(sessionStorage.getItem(diskSampleKey))
      if (Array.isArray(saved)) rows = saved.filter(r => Number.isFinite(r?.minute) && r.sample)
    } catch { /* Session storage can be unavailable. Continue in memory. */ }
  }
  const recent = new Map(rows.filter(r => r.minute > minute - 300 && r.minute <= minute)
    .map(r => [r.minute, r.sample]))
  const before = Array.from(recent.values()).at(-1)
  const seconds = (after.sample_ms - before?.sample_ms) / 1000
  const valid = seconds > 0 && seconds <= realtimeRefreshSeconds * 2
  const perSecond = key => valid && Number.isFinite(after[key]) && Number.isFinite(before[key]) && after[key] >= before[key]
    ? Math.round((after[key] - before[key]) / seconds) : null
  const sample = { ...after, read:perSecond('read_bytes'), write:perSecond('write_bytes') }
  if (before && after.sample_ms && before.sample_ms === after.sample_ms) {
    sample.read = before.read
    sample.write = before.write
  }
  recent.set(minute, sample)
  diskSamples.value = Array.from({ length:300 / realtimeRefreshSeconds }, (_,i) => {
    const t = minute - 300 + (i + 1) * realtimeRefreshSeconds
    return { minute:t, sample:recent.get(t) }
  })
  try {
    sessionStorage.setItem(diskSampleKey, JSON.stringify(diskSamples.value.filter(r => r.sample)))
  } catch { /* Storage quota must not interrupt live sampling. */ }
}

function show(value, key) {
  if (key === 'missing') return value == null || value < 0 ? '—' : value
  if (['bytes','size'].includes(key)) return size(value)
  if (key === 'seen' && !value) return '—'
  if (!value && value !== 0) return '—'
  if (['seen','latest','start','modified'].includes(key)) {
    return seenFormat.format(new Date(typeof value === 'number' ? value * 1000 : value))
  }
  return value
}

function showCell(row, key) {
  if (key === 'latest') return stationTime(row.latest, row.last_sample_ns)
  if (key === 'seen') return stationTime(row.seen, row.seen_ns)
  if (key === 'project' && row.project_deleted) return `${row.project}（已删除）`
  if (key === 'sample_rates_hz' && row[key]) return `${row[key]} Hz`
  if (key === 'sample_rate_hz') {
    const rate = 1 / row.delta
    return Number.isFinite(rate) && rate > 0 ? `${Number(rate.toPrecision(6))} Hz` : '—'
  }
  if (key === 'recorded_points') {
    return row.missing != null && row.missing >= 0 && row.points >= row.missing ? row.points - row.missing : '—'
  }
  return show(row[key], key)
}


// Projects
const form = reactive({ id: '', originalId: '', name: '', numberEditable: false })
const canSaveProject = computed(() => !!form.id.trim() && !!form.name.trim() &&
  (form.id.trim() !== form.originalId || form.name.trim() !== form.originalName))
const liveStations = shallowRef(null)
const liveCountLabel = computed(() => liveStations.value?.length + (liveStations.value?.[0]?.jopens ? ' 个通道' : ' 个台站'))
const liveNotice = ref('')
const livePaused = ref(false)
const dialogTitle = computed(() => liveStations.value
  ? `实时波形 · ${liveStations.value.length === 1 ? (liveStations.value[0].jopens || liveStations.value[0].station) : liveCountLabel.value}（北京时间）`
  : ({ wave: 'SAC 波形（北京时间）', 'project-delete': '删除项目' })[dialog.value] || (form.originalId ? '编辑项目' : '新增项目'))
const projectFormError = ref('')
const savingProject = ref(false)
const selectedProjectId = ref('')
const projectSearch = ref('')
const projectNotice = ref('')
const filteredProjects = computed(() => {
  const term = projectSearch.value.trim().toLowerCase()
  return (state.projects ?? []).filter(({ id, name }) =>
    id.toLowerCase().includes(term) || name.toLowerCase().includes(term))
})
const activeProject = computed(() => {
  const projects = state.projects || []
  return projects.find(project => project.id === selectedProjectId.value) ?? projects[0]
})
const activeProjectId = computed(() => page.value === 'projects' && authorization.value ? activeProject.value?.id : undefined)
const projectStations = shallowRef(null)
const projectStationsLoading = ref(false)
const projectStationSearch = ref('')
const projectStationError = ref('')
const savingProjectStation = ref(false)
const stationForm = reactive({ mode: '', station: '', name: '', error: '' })
const stationEditor = ref(null)
const filteredProjectStations = computed(() => {
  const search = projectStationSearch.value.trim().toUpperCase()
  return (projectStations.value ?? []).filter(({ station, name }) =>
    station.toUpperCase().includes(search) || name.toUpperCase().includes(search))
})
const {
  page: projectStationPage, pages: projectStationPageCount, shown: shownProjectStations,
} = usePagedRows(filteredProjectStations, 25, [projectStationSearch])

// Files and waveform state
const filter = ref('')
const fileFrom = ref(chinaDate(6))
const fileTo = ref(chinaDate())
const fileHour = ref('')
const fileHours = Array.from({ length: 24 }, (_, hour) => String(hour).padStart(2, '0'))
const fileQuery = ref({ q: '', from: fileFrom.value, to: fileTo.value, hour: fileHour.value })
const filePage = ref(1)
const filePageSize = ref(defaultPageSize)
const filePageCount = computed(() => state.files?.total == null ? null : Math.ceil(state.files.total / filePageSize.value))
let fileTotalUpdatedAt = 0
const waveRows = shallowRef([])
const waveChoices = shallowRef([])
const downloadingFiles = ref(false)
let batchRequest
const batchIndex = ref(0)
const batchError = ref('')
const selectedBytes = computed(() => waveChoices.value.reduce((n, row) => n + row.size, 0))
const batches = computed(() => {
  const groups = []
  let bytes = 0
  let requestBytes = 0
  for (const row of waveChoices.value) {
    const idBytes = row.id.length + 3
    if (!groups.length || bytes + row.size > 512 * 1024 ** 2 || requestBytes + idBytes > 128 * 1024 - 10 || groups.at(-1).length >= 1000) {
      groups.push([])
      bytes = 0
      requestBytes = 0
    }
    groups.at(-1).push(row)
    bytes += row.size
    requestBytes += idBytes
  }
  return groups
})
const waveChoiceIDs = computed(() => new Set(waveChoices.value.map(row => row.id)))
const canCompareWaves = computed(() => waveChoices.value.length > 1)
const waveTraces = shallowRef([])
const waveFailures = shallowRef([])
const waveBox = ref(null)
const waveNormalization = ref('station')
const waveGain = ref(1)
const waveInterval = ref(40)
const waveSampling = ref('decimate')
const waveError = ref('')
const waveLoading = ref(false)
const wavePage = ref(1)
const wavePageSize = 8
const wavePageCount = computed(() => Math.ceil((liveStations.value ?? waveRows.value).length / wavePageSize))
const effectiveIntervals = computed(() => [...new Set(waveTraces.value.map(({ trace }) =>
  Number(trace.interval_ms.toFixed(2))))].sort((a, b) => a - b))

// Settings state
const emptySettingsForm = () => ({
  storage: '', archive_targets: [], archivetime: '', mqtt_max_past: '', MemoryCache: '', io_profile: 'standard',
  archive_mib_s: 0, mqtt_queue_mib: '', jopens_queue_packets: '', mqtt_broker: '', mqtt_username: '', mqtt_password: '',
  mqtt_client_id: '', mqtt_keep_alive_seconds: 30, mqtt_reconnect_seconds: 3, qos: 1, topics: '',
})
const settingsForm = reactive(emptySettingsForm())
const settingsSection = ref('runtime')
const hourReview = ref(null)
const settingsNavigation = [['runtime', '运行状态', Monitor], ['storage', '存储设置', Box], ['mqtt', 'MQTT 设置', Connection], ['jopens', 'JOPENS', DataLine], ['service', '服务与账号', Setting]]
const serviceFields = {
  id: '服务 ID', listen: '监听地址', database: 'SQLite 数据库绝对路径', online: '在线判定时长',
  project: '采集项目', max_future: '允许超前时长',
}
const serviceForm = reactive({})
const mqttAdvanced = ref(false)
const endpoint = reactive(parseEndpoint(''))
function parseEndpoint(address) {
  if (!address) return { host: '', port: '1883', tls: false }
  const match = address.match(/^(?:(tcp|mqtt|ssl|tls|mqtts|mqtt\+ssl|tcps):\/\/)?(\[[^\]]+\]|[^:/?#@\s]*):(\d+)\/?$/i)
  if (!match) return null
  return { host: match[2] || '127.0.0.1', port: match[3], tls: !!match[1] && !/^(tcp|mqtt)$/i.test(match[1]) }
}
const mqttAddress = computed(() => {
  if (mqttAdvanced.value) return settingsForm.mqtt_broker.trim()
  const host = endpoint.host.trim()
  if (!host) return ''
  const saved = parseEndpoint(settingsForm.mqtt_broker)
  if (saved && saved.host === host && saved.port === endpoint.port && saved.tls === endpoint.tls) return settingsForm.mqtt_broker
  const name = host.includes(':') && !host.startsWith('[') ? '[' + host + ']' : host
  return (endpoint.tls ? 'tls://' : 'tcp://') + name + ':' + endpoint.port
})
function switchEndpointMode() {
  if (mqttAdvanced.value) {
    const parsed = parseEndpoint(mqttAddress.value)
    if (!parsed) {
      probe.error = '当前地址使用完整地址模式。请先改为 TCP / TLS 地址或清空地址。'
      return
    }
    Object.assign(endpoint, parsed)
  } else settingsForm.mqtt_broker = mqttAddress.value
  probe.error = ''
  mqttAdvanced.value = !mqttAdvanced.value
}
function changeTLS() {
  if (endpoint.port === (endpoint.tls ? '1883' : '8883')) endpoint.port = endpoint.tls ? '8883' : '1883'
  markSettingsDirty('mqtt')
}
function mqttTransport(address) {
  if (!address) return '—'
  if (/^unix:/i.test(address)) return 'Unix Socket'
  if (/^wss?:/i.test(address)) return /^wss:/i.test(address) ? 'WebSocket + TLS' : 'WebSocket'
  return /^(ssl|tls|mqtts|mqtt\+ssl|tcps):/i.test(address) ? 'TCP + TLS' : 'TCP'
}
const mqttTopics = computed(() => settingsForm.topics.split(/\r?\n/).map(t => t.trim()).filter(Boolean))
const defaultClientID = computed(() => state.settings?.mqtt_default_client_id ?? 'SacManager')
const collectionStatus = computed(() => {
  if (mqttUnavailable.value || !mqtt.value) return '状态未知'
  if (!mqtt.value.enabled) return '已暂停'
  if (mqtt.value.subscribed) return '运行中'
  return mqtt.value.connected ? '等待订阅' : '等待连接'
})
const probe = reactive({ busy: false, error: '', message: '' })
const settingsStatus = reactive({
  service: { dirty: false, saving: false, message: '', error: '' },
  jopens: { dirty: false },
  storage: { dirty: false, saving: false, message: '', error: '' },
  archive: { dirty: false, saving: false, message: '', error: '' },
  mqtt: { dirty: false, saving: false, message: '', error: '' },
})

// Shared state
const initial = location.hash.slice(1)
const page = ref(nav.some(n => n[0] === initial) ? initial : 'overview')
const title = computed(() => nav.find(n => n[0] === page.value)[1])
const recovery = ref(null)
const recoverySaving = ref(false)
const recoveryError = ref('')
async function savePausedStorage() {
  if (recoverySaving.value || !recovery.value) return
  recoverySaving.value = true
  recoveryError.value = ''
  try {
    const { storage, revision } = recovery.value
    const result = await (await api('settings', {
      method: 'PUT', headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ storage, revision })
    })).json()
    if (result.resumed) window.location.reload()
    else recoveryError.value = '服务状态已变化，请刷新页面。'
  } catch (e) {
    recoveryError.value = e.message
  } finally {
    recoverySaving.value = false
  }
}
const authorization = ref(sessionStorage.getItem('sac-auth') || '')
const usernameInput = ref('')
const passwordInput = ref('')
const firstLogin = ref(false)
const newPassword = ref('')
const confirmPassword = ref('')
const account = reactive({ username: '', password: '', confirm: '', error: '', saving: false })
const error = ref('')
const refreshError = ref('')
const loginError = ref('')
const loginPending = ref(false)
const busy = ref(false)
const dialog = ref('')
const dialogMounted = ref(false)
let waveChart, waveChartBox, chartModule, waveRequest, timer, fileTimer, liveRequest, pageRequest, mqttRequest, projectStationsRequest
let healthLoading = false
let session = new AbortController()
let fileTracksToday = true

// Data loading
async function api(path, options = {}) {
  const signal = options.signal ? AbortSignal.any([session.signal, options.signal]) : session.signal
  const response = await fetch(`/api/${path}`, { ...options, signal, headers: { Authorization: authorization.value, ...options.headers } })
  signal.throwIfAborted()
  if (!response.ok) {
    const data = await response.json().catch(() => ({}))
    signal.throwIfAborted()
    const message = response.status === 401 ? '登录已失效，请重新登录。' : data?.error || `请求失败 (${response.status})`
    if (response.status === 503 && data.storage_paused && !recovery.value) {
      recovery.value = data
      dialog.value = ''
    }
    if (response.status === 401) {
      logout()
      loginError.value = message
    }
    throw new Error(message)
  }
  return response
}
async function loadIngestHealth(parentSignal = session.signal) {
  if (healthLoading || parentSignal.aborted) return
  healthLoading = true
  const signal = statusSignal(parentSignal)
  try {
    const data = await (await api('ingest/health', { signal })).json()
    if (!parentSignal.aborted) {
      sampleDisk(data.disk_io)
      healthUpdated.value = Date.now()
      ingestHealth.value = data
      ingestHealthUnavailable.value = false
    }
  } catch {
    if (!parentSignal.aborted) {
      ingestHealthUnavailable.value = true
    }
  } finally {
    healthLoading = false
  }
}
async function load(refreshLive = true, background = false, requestedPage = filePage.value) {
  if (!authorization.value || recovery.value) return
  const target = page.value
  if (refreshLive && (target === 'overview' || target === 'stations')) loadLive()
  pageRequest?.abort()
  const request = new AbortController()
  pageRequest = request
  const options = { signal: request.signal }
  if (!background) {
    busy.value = true
    error.value = ''
    refreshError.value = ''
  }
  try {
    if (target === 'overview') {
      const read = path => api(path, {
        signal: statusSignal(request.signal),
      }).then(response => response.json())
      const overview = read('overview').then(data => {
        if (!request.signal.aborted) state.overview = data
      }).finally(() => {
        if (pageRequest === request) busy.value = false
      })
      const stations = read('stations').then(data => {
        if (!request.signal.aborted) updateStationDetails(data)
      }, () => {
        if (!request.signal.aborted) stationDetailsFailed.value = true
      })
      const health = loadIngestHealth(request.signal)
      const [result] = await Promise.allSettled([overview, stations, health])
      if (result.status === 'rejected') throw result.reason
    } else if (target === 'stations') {
      jopensStations.value?.refreshCounts()
      const [stations, stationProjects] = await Promise.all([
        api('stations', options).then(response => response.json()),
        api('stations/projects', options).then(response => response.json()),
      ])
      if (!request.signal.aborted) {
        updateStationDetails(stations)
        state.stationProjects = stationProjects
      }
    } else if (target === 'storage') {
      const [storage, settings] = await Promise.all([
        api('storage', options).then(response => response.json()),
        api('settings', options).then(response => response.json()),
      ])
      if (request.signal.aborted) return
      state.storage = storage
      state.settings = settings
      if (!settingsStatus.service.dirty) {
        for (const key of Object.keys(serviceFields)) serviceForm[key] = settings[key]
        settingsStatus.service.baseline = JSON.stringify(settingsValues('service'))
      }
      if (!account.username) account.username = settings.admin_username
      if (!settingsStatus.storage.dirty) {
        Object.assign(settingsForm, {
          storage: settings.storage,
          mqtt_max_past: settings.mqtt_max_past,
          MemoryCache: settings.MemoryCache,
          io_profile: settings.io_profile || 'standard',
          mqtt_queue_mib: settings.mqtt_queue_mib,
          jopens_queue_packets: settings.jopens_queue_packets,
        })
        settingsStatus.storage.baseline = JSON.stringify(settingsValues('storage'))
      }
      if (!settingsStatus.archive.dirty) {
        Object.assign(settingsForm, {
          archive_targets: (settings.archive_targets ?? []).map(target => ({ ...target })),
          archivetime: settings.archivetime,
          archive_mib_s: settings.archive_mib_s ?? 0,
        })
        settingsStatus.archive.baseline = JSON.stringify(settingsValues('archive'))
      }
      if (!settingsStatus.mqtt.dirty) {
        const parsed = parseEndpoint(settings.mqtt_broker)
        if (settingsForm.mqtt_broker !== settings.mqtt_broker || !parsed) mqttAdvanced.value = !parsed
        if (parsed) Object.assign(endpoint, parsed)
        Object.assign(settingsForm, {
          mqtt_broker: settings.mqtt_broker,
          mqtt_client_id: settings.mqtt_client_id,
          mqtt_keep_alive_seconds: settings.mqtt_keep_alive_seconds,
          mqtt_reconnect_seconds: settings.mqtt_reconnect_seconds,
          qos: settings.qos,
          mqtt_username: settings.mqtt_username,
          mqtt_password: '',
          topics: (settings.topics || []).join('\n'),
        })
        settingsStatus.mqtt.baseline = JSON.stringify(settingsValues('mqtt'))
      }
    } else {
      const refreshFileTotal = target === 'files' && (state.files?.total == null || Date.now() - fileTotalUpdatedAt >= 60_000)
      const query = target === 'files' ? `?${new URLSearchParams({
        ...fileQuery.value, limit: filePageSize.value, offset: (requestedPage - 1) * filePageSize.value,
        sort: fileOrder.value.key, order: fileOrder.value.descending ? 'desc' : 'asc',
        include_total: refreshFileTotal ? '1' : '0',
      })}` : ''
      const pinned = target === 'files' && waveChoices.value.length > 0
      if (pinned) {
        options.method = 'POST'
        options.headers = { 'Content-Type': 'application/json' }
        options.body = JSON.stringify({ ids: [...waveChoiceIDs.value], order: activeOrder.value })
      }
      const result = await (await api((pinned ? 'files/query' : target) + query, options)).json()
      if (request.signal.aborted) return
      if (target === 'files') {
        if (result.total == null) result.total = state.files?.total
        else fileTotalUpdatedAt = Date.now()
        filePage.value = requestedPage
      }
      state[target] = result
    }
    if (pageRequest === request) refreshError.value = ''
  } catch (err) {
    if (request.signal.aborted) return
    if (background && state[target]) {
      refreshError.value = `自动刷新失败：${err.message}`
      return
    }
    refreshError.value = target === 'overview' ? '归档统计暂时无法读取，请稍后刷新。' : err.message
  } finally {
    if (pageRequest === request) {
      pageRequest = null
      busy.value = false
    }
  }
}

async function loadLive(background = false) {
  liveRequest?.abort()
  const request = new AbortController()
  liveRequest = request
  liveLoading.value = !background
  const preview = page.value === 'overview'
  try {
    const signal = statusSignal(request.signal)
    // A random preview can omit selected stations even when they are online.
    const sample = preview && !liveChoices.value.size && !liveStations.value
    const data = await (await api(sample ? 'stations/live?preview=1' : 'stations/live', { signal })).json()
    if (request.signal.aborted || (sample && (liveChoices.value.size || liveStations.value))) return
    if (!sample) {
      const online = new Set(data.items.map(stationKey))
      for (const key of liveChoices.value) if (!online.has(key)) liveChoices.value.delete(key)
      for (const key of offlineChoices.value.keys()) {
        if (online.has(key)) {
          offlineChoices.value.delete(key)
          confirmingRemoval.value = false
        }
      }
      pruneLivePreview(online, false)
    }
    live.value = { ...data, preview }
    liveError.value = ''
  } catch (err) {
    if (request.signal.aborted) return
    live.value = null
    if (!deletingStation.value) clearStationChoices()
    liveError.value = err.name === 'TimeoutError' ? '读取台站在线状态超时' : err.message
  } finally {
    if (liveRequest === request) {
      liveRequest = null
      liveLoading.value = false
    }
  }
}

async function loadMQTT() {
  if (recovery.value || !authorization.value || mqttRequest) return
  const request = new AbortController()
  mqttRequest = request
  const timeout = setTimeout(() => {
    if (mqttRequest === request) mqttUnavailable.value = true
    request.abort()
  }, 5000)
  try {
    const data = await (await api('mqtt/status', { signal: request.signal })).json()
    if (!request.signal.aborted) {
      mqtt.value = data
      mqttUnavailable.value = false
    }
  } catch {
    if (!request.signal.aborted) mqttUnavailable.value = true
  } finally {
    clearTimeout(timeout)
    if (mqttRequest === request) mqttRequest = null
  }
}

function refreshPage() {
  loadMQTT()
  if (directoryVisible.value) return browseDirectory(directoryParts.value)
  load()
  if (activeProjectId.value && !savingProjectStation.value) loadProjectStations()
}


// Session and navigation actions
function basicAuthorization(username, password) {
  const bytes = new TextEncoder().encode(`${username}:${password}`)
  let binary = ''
  for (const byte of bytes) binary += String.fromCharCode(byte)
  return `Basic ${btoa(binary)}`
}
async function startSession() {
  if (loginPending.value) return
  const username = usernameInput.value.trim()
  if (!username || !passwordInput.value) {
    loginError.value = !username ? '请输入用户名。' : '请输入密码。'
    return
  }
  loginError.value = ''
  loginPending.value = true
  try {
    let candidate = basicAuthorization(username, passwordInput.value)
    if (firstLogin.value) {
      if (newPassword.value !== confirmPassword.value) {
        loginError.value = '两次输入的密码不一致'
        return
      }
      const changed = await fetch('/api/admin/password', {
        method: 'PUT', headers: { Authorization: candidate, 'Content-Type': 'application/json' },
        body: JSON.stringify({ password: newPassword.value }), signal: AbortSignal.timeout(15000),
      })
      if (!changed.ok) {
        loginError.value = (await changed.json()).error
        return
      }
      passwordInput.value = newPassword.value
      candidate = basicAuthorization(username, passwordInput.value)
      firstLogin.value = false
      newPassword.value = confirmPassword.value = ''
    }
    const response = await fetch('/api/session', { headers: { Authorization: candidate }, signal: AbortSignal.timeout(15000) })
    if (response.status === 428) {
      firstLogin.value = true
      loginError.value = '首次登录请设置新密码，至少 8 位。'
      return
    }
    if (response.status !== 204) {
      loginError.value = response.status === 401 ? '用户名或密码错误，请重新输入。'
        : response.status === 403 ? '该账号没有登录权限，请联系管理员。'
        : response.status === 429 ? '登录请求过于频繁，请稍后再试。'
        : '登录服务暂时不可用，请稍后重试。'
      return
    }
    sessionStorage.setItem('sac-auth', candidate)
    authorization.value = candidate
    passwordInput.value = ''
    if (response.headers.get('X-Storage-Paused')) {
      const status = await (await api('settings')).json()
      if (status.storage_paused) recovery.value = status
    }
    if (!recovery.value) await Promise.all([load(), loadMQTT()])
  } catch (err) {
    loginError.value = err.name === 'TimeoutError' ? '登录超时，请检查网络后重试。'
      : ['SecurityError','QuotaExceededError'].includes(err.name) ? '无法保存登录状态，请检查浏览器的存储设置。'
      : '无法连接登录服务，请检查网络后重试。'
  } finally {
    loginPending.value = false
  }
}
function cancelLoading() {
  pageRequest?.abort()
  liveRequest?.abort()
  busy.value = false
  error.value = ''
  refreshError.value = ''
}
const canSaveAccount = computed(() => !!account.username.trim() && !!account.password.trim() &&
  Array.from(account.password).length >= 8 && account.password === account.confirm)
async function changeAccount() {
  if (!canSaveAccount.value || account.saving) return
  account.error = ''
  account.saving = true
  try {
    await api('admin/password', {
      method: 'PUT', headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ username: account.username, password: account.password }),
    })
    usernameInput.value = account.username.trim()
    logout()
  } catch (err) { account.error = err.message }
  finally { account.saving = false }
}
function logout() {
  probe.message = probe.error = ''
  Object.assign(account, { username: '', password: '', confirm: '', error: '' })
  stationDetailsFailed.value = false
  stationDetailsUpdated.value = 0
  session.abort()
  session = new AbortController()
  cancelLoading()
  projectStationsRequest?.abort()
  waveRequest?.abort()
  mqttRequest?.abort()
  mqttRequest = null
  mqtt.value = null
  mqttUnavailable.value = false
  live.value = null
  liveError.value = ''
  ingestHealth.value = null
  diskSamples.value = []
  sessionStorage.removeItem(diskSampleKey)
  healthUpdated.value = 0
  ingestHealthUnavailable.value = false
  for (const status of Object.values(settingsStatus)) Object.assign(status, { dirty: false, saving: false, message: '', error: '' })
  Object.assign(settingsForm, emptySettingsForm())
  Object.assign(endpoint, parseEndpoint(''))
  mqttAdvanced.value = false
  hourReview.value = null
  settingsSection.value = 'runtime'
  savingProject.value = false
  savingProjectStation.value = false
  waveChoices.value = []
  waveRows.value = []
  filePage.value = 1
  for (const key of Object.keys(state)) delete state[key]
  authorization.value = ''
  recovery.value = null
  recoveryError.value = ''
  selectedProjectId.value = ''
  projectSearch.value = ''
  projectNotice.value = ''
  sessionStorage.removeItem('sac-auth')
  dialog.value = ''
}
function navigate(name) { if (name !== page.value) page.value = name }

// Project actions
async function save() {
  if (savingProject.value || !canSaveProject.value) return
  const requestSession = session
  const originalId = form.originalId
  const id = form.id.trim()
  projectFormError.value = ''
  if (id !== originalId && state.projects?.some(project => project.id === id)) {
    projectFormError.value = '项目编号已存在，请使用其他编号。'
    return
  }
  savingProject.value = true
  try {
    const body = originalId
      ? { name: form.name, new_id: id }
      : { name: form.name, create_only: true }
    await api(`projects/${encodeURIComponent(originalId || id)}`, { method: 'PUT', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body) })
    if (requestSession.signal.aborted) return
    if (originalId && id !== originalId && fileQuery.value.project === originalId) {
      fileQuery.value = { ...fileQuery.value, project: id }
      filePage.value = 1
      state.files = null
    }
    projectNotice.value = originalId ? '项目已更新' : '项目已创建'
    projectSearch.value = ''
    selectedProjectId.value = id
    dialog.value = ''
    load()
  } catch (err) {
    if (!requestSession.signal.aborted) projectFormError.value = err.message
  } finally {
    if (!requestSession.signal.aborted) savingProject.value = false
  }
}
async function deleteProject() {
  if (savingProject.value) return
  const requestSession = session
  projectFormError.value = ''
  savingProject.value = true
  try {
    await api(`projects/${encodeURIComponent(form.originalId)}`, { method: 'DELETE' })
    if (requestSession.signal.aborted) return
    projectNotice.value = '项目已删除，已有 SAC 文件仍可查看和下载'
    selectedProjectId.value = ''
    dialog.value = ''
    load()
  } catch (err) {
    if (!requestSession.signal.aborted) projectFormError.value = err.message
  } finally {
    if (!requestSession.signal.aborted) savingProject.value = false
  }
}
async function loadProjectStations() {
  const id = activeProjectId.value
  if (!id) return
  projectStationsRequest?.abort()
  const request = new AbortController()
  projectStationsRequest = request
  projectStationsLoading.value = true
  projectStationError.value = ''
  try {
    const response = await api(`projects/${encodeURIComponent(id)}/stations`, { signal: request.signal })
    const stations = await response.json()
    if (!request.signal.aborted) projectStations.value = stations
  } catch (err) {
    if (!request.signal.aborted) projectStationError.value = err.message
  } finally {
    if (projectStationsRequest === request) {
      projectStationsRequest = null
      projectStationsLoading.value = false
    }
  }
}
const canSaveStation = computed(() => !!stationForm.station.trim() && !!stationForm.name.trim() &&
  (stationForm.mode === 'add' || stationForm.name.trim() !== stationForm.originalName))
async function editProjectStation(station) {
  Object.assign(stationForm, { mode: station ? 'edit' : 'add', station: station?.station ?? '', originalName: station?.name ?? '', name: station?.name ?? '', error: '' })
  await nextTick()
  stationEditor.value?.querySelector('input:not(:disabled)')?.focus()
}
async function saveStation() {
  const id = activeProjectId.value
  if (!id || savingProjectStation.value || !canSaveStation.value) return
  const requestSession = session
  savingProjectStation.value = true
  stationForm.error = ''
  try {
    await api(`projects/${encodeURIComponent(id)}/stations/${encodeURIComponent(stationForm.station.trim())}`, {
      method: 'PUT',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ name: stationForm.name }),
    })
    if (!requestSession.signal.aborted && id === activeProjectId.value) {
      stationForm.mode = ''
      await loadProjectStations()
    }
  } catch (err) {
    if (!requestSession.signal.aborted && id === activeProjectId.value) stationForm.error = err.message
  } finally {
    if (!requestSession.signal.aborted) savingProjectStation.value = false
  }
}
function openProject(row, mode = 'project') {
  Object.assign(form, { id: row?.id ?? '', originalId: row?.id ?? '', originalName: row?.name ?? '', name: row?.name ?? '', numberEditable: !!row?.number_editable })
  projectFormError.value = ''
  projectNotice.value = ''
  dialog.value = mode
}

// SAC directory browser
const directoryVisible = ref(false)
const directoryTarget = ref('')
const directoryTargets = ref([])
const directoryParts = ref([])
const directoryEntries = shallowRef([])
const directoryCount = ref(0)
const directoryQuery = ref('')
const directoryLoading = ref(false)
const directoryError = ref('')
const fileOrder = ref({ key: 'start', descending: true })
const directoryOrder = ref({ key: 'name', descending: false })
const selectedOrder = ref(null)
const activeOrder = computed(() => selectedOrder.value ?? (directoryVisible.value ? directoryOrder.value : fileOrder.value))
const directoryColumns = columns.files.filter(([key]) => key !== 'project')
const listColumns = computed(() => directoryVisible.value ? directoryColumns : columns[page.value])
const nameOrder = new Intl.Collator('zh-CN', { numeric: true })
const directoryMatches = computed(() => {
  const term = directoryQuery.value.trim().toLowerCase()
  const matches = term ? directoryEntries.value.filter(item => item.name.toLowerCase().includes(term)) : directoryEntries.value
  if (!waveChoices.value.length) return matches
  const selected = [], others = []
  for (const item of matches) {
    if (waveChoiceIDs.value.has(item.id)) selected.push(item)
    else others.push(item)
  }
  if (selectedOrder.value) selected.sort(compareDirectory(selectedOrder.value))
  return selected.concat(others)
})
const { page: directoryPage, pages: directoryPages, shown: directoryRows, pageSize: directoryLimit } =
  usePagedRows(directoryMatches, 100, [directoryQuery])
let directoryRequest


function compareDirectory({ key, descending }) {
  const direction = descending ? -1 : 1
  return (a, b) => {
    if (a.folder !== b.folder) return a.folder ? -1 : 1
    const byName = nameOrder.compare(a.name, b.name)
    if (key === 'name') return direction * byName
    if (a.folder) return byName
    const left = a[key], right = b[key]
    if (left == null || right == null) return (left == null) - (right == null) || byName
    const difference = typeof left === 'string' ? nameOrder.compare(left, right) : left - right
    return direction * difference || byName
  }
}

function sortFiles(key) {
  const current = activeOrder.value
  const descending = current.key === key ? !current.descending : !['name', 'project', 'station', 'channel'].includes(key)
  const order = { key, descending }
  if (waveChoices.value.length) {
    selectedOrder.value = order
  } else if (directoryVisible.value) {
    directoryOrder.value = order
    directoryEntries.value = [...directoryEntries.value].sort(compareDirectory(order))
  } else {
    fileOrder.value = order
  }
  if (directoryVisible.value) directoryPage.value = 1
  else load(false, false, 1)
}

function switchFileView(directory) {
  if (directory === directoryVisible.value) return
  waveChoices.value = []
  directoryVisible.value = directory
  if (directory) browseDirectory([], '')
  else load(false)
}

async function browseDirectory(path, location = directoryTarget.value) {
  directoryRequest?.abort()
  directoryRequest = new AbortController()
  const { signal } = directoryRequest
  directoryLoading.value = true
  directoryError.value = ''
  const refresh = path === directoryParts.value && location === directoryTarget.value
  directoryTarget.value = location
  directoryParts.value = path
  if (!refresh) {
    directoryQuery.value = ''
    directoryPage.value = 1
    directoryEntries.value = []
  }
  try {
    const params = new URLSearchParams({ path: path.join('/') || '.', target: location, details: '1' })
    const result = await (await api('files/directory?' + params, { signal })).json()
    if (signal.aborted) return
    directoryTargets.value = result.targets
    directoryCount.value = result.files.length
    const entries = [
      ...result.folders.map(name => ({ name, folder: true })),
      ...result.files.map(file => ({
        ...file, folder: false,
        start: file.start ? Date.parse(file.start) / 1000 : null,
        sample_rate_hz: file.delta > 0 ? 1 / file.delta : null,
        recorded_points: file.missing == null ? null : file.points - file.missing,
      })),
    ].sort(compareDirectory(directoryOrder.value))
    directoryEntries.value = entries
  } catch (err) {
    if (!signal.aborted) {
      directoryEntries.value = []
      directoryError.value = err.message
    }
  } finally {
    if (!signal.aborted) directoryLoading.value = false
  }
}
onBeforeUnmount(() => directoryRequest?.abort())

watch(directoryVisible, visible => {
  if (!visible) {
    directoryRequest?.abort()
    directoryEntries.value = []
    waveChoices.value = []
  }
})
watch([page, authorization, recovery], () => {
  directoryVisible.value = false
  directoryTargets.value = []
})

// File actions and downloads
function searchFiles() {
  if (!fileFrom.value || !fileTo.value || fileFrom.value > fileTo.value ||
      Date.parse(fileTo.value) - Date.parse(fileFrom.value) > 30 * 86_400_000) {
    error.value = '请选择有效的日期范围，单次最多 31 天。'
    return
  }
  waveChoices.value = []
  fileQuery.value = { ...fileQuery.value, q: filter.value, from: fileFrom.value, to: fileTo.value, hour: fileHour.value }
  fileTracksToday = fileFrom.value === chinaDate(6) && fileTo.value === chinaDate()
  filePage.value = 1
  state.files = null
  load()
}

function changeFilePage(number) {
  if (!busy.value && number !== filePage.value) load(false, false, number)
}

function setPageSize(count) {
  if (directoryVisible.value) {
    directoryLimit.value = count
    return
  }
  if (page.value !== 'files') {
    stationPageSize.value = count
    return
  }
  filePageSize.value = count
  filePage.value = 1
  state.files = null
  load()
}

function showProjectFiles(project) {
  fileQuery.value = { ...fileQuery.value, project }
  state.files = null
  waveChoices.value = []
  if (page.value === 'files') {
    filePage.value = 1
    load()
  } else {
    navigate('files')
  }
}

function cancelBatch() {
  batchRequest?.abort()
  batchRequest = null
  downloadingFiles.value = false
}
async function saveDownload(path, filename, options) {
  const requestSession = session
  try {
    const file = await (await api(path, options)).blob()
    if (requestSession.signal.aborted || options?.signal?.aborted) return false
    const url = URL.createObjectURL(file)
    const link = document.createElement('a')
    link.href = url
    link.download = filename
    link.click()
    setTimeout(() => URL.revokeObjectURL(url), 30_000)
    return true
  } catch (err) {
    if (!requestSession.signal.aborted && !options?.signal?.aborted && page.value === 'files') {
      if (options?.signal) batchError.value = err.message
      else error.value = err.message
    }
    return false
  }
}

function download(row) {
  return saveDownload(`files/${row.id}/download`, row.name)
}

async function downloadSelected() {
  if (downloadingFiles.value || !batches.value.length) return
  if (batchIndex.value >= batches.value.length) batchIndex.value = 0
  const rows = batches.value[batchIndex.value]
  const request = new AbortController()
  batchRequest = request
  batchError.value = ''
  downloadingFiles.value = true
  try {
    const suffix = batches.value.length > 1 ? `-${batchIndex.value + 1}` : ''
    const ok = rows.length === 1
      ? await saveDownload(`files/${rows[0].id}/download`, rows[0].name, { signal: request.signal })
      : await saveDownload('files/batch-download', `SAC-files${suffix}.zip`, {
        signal: request.signal,
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ ids: rows.map(row => row.id) }),
      })
    if (ok && batchRequest === request) batchIndex.value++
  } finally {
    if (batchRequest === request) {
      batchRequest = null
      downloadingFiles.value = false
    }
  }
}


// Settings actions
async function testMQTT() {
  const active = session
  Object.assign(probe, { busy: true, message: '', error: '' })
  try {
    await api('settings/mqtt-test', {
      method: 'PUT', headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ broker: mqttAddress.value, username: settingsForm.mqtt_username,
        password: settingsForm.mqtt_password, keep_alive_seconds: Number(settingsForm.mqtt_keep_alive_seconds) }),
    })
    if (!active.signal.aborted) probe.message = '连接与认证通过。保存时将验证实际订阅权限。'
  } catch (e) {
    if (!active.signal.aborted) probe.error = e.message
  } finally { probe.busy = false }
}
function fillCollectionDefaults() {
  Object.assign(settingsForm, {
    io_profile: 'standard', MemoryCache: 1024, mqtt_queue_mib: 128,
    jopens_queue_packets: 4096, mqtt_max_past: '720h',
  })
  markSettingsDirty('storage')
}

function settingsValues(section) {
  if (section === 'service') return { ...serviceForm }
  if (section === 'archive') return {
    archive_targets: settingsForm.archive_targets.map(target => ({ ...target, min_free_gib: Number(target.min_free_gib) || 0 })),
    archivetime: settingsForm.archivetime,
    archive_mib_s: Number(settingsForm.archive_mib_s),
  }
  if (section === 'storage') return {
    storage: settingsForm.storage,
    mqtt_max_past: settingsForm.mqtt_max_past,
    MemoryCache: Number(settingsForm.MemoryCache),
    io_profile: settingsForm.io_profile,
    mqtt_queue_mib: Number(settingsForm.mqtt_queue_mib),
    jopens_queue_packets: Number(settingsForm.jopens_queue_packets),
  }
  return {
    mqtt_broker: mqttAddress.value,
    mqtt_client_id: settingsForm.mqtt_client_id.trim(),
    mqtt_keep_alive_seconds: Number(settingsForm.mqtt_keep_alive_seconds),
    mqtt_reconnect_seconds: Number(settingsForm.mqtt_reconnect_seconds),
    qos: Number(settingsForm.qos),
    mqtt_username: settingsForm.mqtt_username,
    mqtt_password: settingsForm.mqtt_password,
    topics: mqttTopics.value,
  }
}
function canSaveSettings(section) {
  if (!state.settings || !settingsStatus[section].dirty) return false
  if (section === 'service') return Object.values(serviceForm).every(value => String(value ?? '').trim())
  if (section === 'storage') {
    return !settingsStatus.archive.saving && ['storage', 'mqtt_max_past', 'MemoryCache', 'mqtt_queue_mib', 'jopens_queue_packets']
      .every(key => String(settingsForm[key] ?? '').trim())
  }
  if (section === 'archive') {
    return !settingsStatus.storage.saving && settingsForm.archivetime.trim() && String(settingsForm.archive_mib_s ?? '').trim() &&
      settingsForm.archive_targets.every(target => target.id.trim() && target.path.trim())
  }
  return !!mqttTopics.value.length && !!settingsForm.mqtt_keep_alive_seconds && !!settingsForm.mqtt_reconnect_seconds &&
    (mqttAdvanced.value || !endpoint.host.trim() || !!endpoint.port)
}
function markSettingsDirty(section) {
  if (section === 'mqtt') probe.message = probe.error = ''
  if (!settingsStatus[section].dirty) settingsStatus[section].revision = state.settings?.revision
  const status = settingsStatus[section]
  Object.assign(status, { dirty: true, message: '', error: '' })
  // Native input events can run before v-model has updated the field.
  nextTick(() => {
    if (status.dirty) status.dirty = JSON.stringify(settingsValues(section)) !== status.baseline
  })
}
async function toggleArchivePause(target) {
  const status = settingsStatus.archive
  if (status.saving || state.storage.archive_targets_pending) return
  if (status.dirty) return window.alert('请先保存或撤销存储设置中未保存的归档修改。')
  const { archive_targets, revision } = state.settings
  const selected = archive_targets?.find(t => t.id === target.id && t.path === target.path)
  if (!selected || !!selected.paused !== !!target.paused) {
    return window.alert('归档配置已变化，请刷新后重试。')
  }
  const prompt = target.paused
    ? '恢复后会继续转存和清理缺失文件的索引。请确认磁盘已挂载并完成数据核对。'
    : '新小时将跳过此位置。请等运行状态显示“已暂停”后再维护磁盘。'
  if (!window.confirm(`${target.paused ? '恢复' : '暂停'}归档位置 ${target.id}？\n${target.path}\n${prompt}`)) return
  const requestSession = session
  status.saving = true
  try {
    const targets = archive_targets.map(t => t === selected ? { ...t, paused: !t.paused } : t)
    const result = await (await api('settings', {
      method: 'PUT', headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ revision, archive_targets: targets }),
    })).json()
    if (requestSession.signal.aborted) return
    for (const draft of Object.values(settingsStatus)) {
      if (draft.dirty && draft.revision === revision) draft.revision = result.revision
    }
    await load(false)
  } catch (e) {
    if (!requestSession.signal.aborted) window.alert(e.message)
  } finally {
    if (!requestSession.signal.aborted) status.saving = false
  }
}
async function confirmArchiveVolume(target) {
  if (!window.confirm([`确认将 ${target.path} 绑定到当前存储？`, target.candidate_volume,
    '请先核对磁盘或网络共享。确认后将恢复转存、移除已转存的本地副本，并清理此位置缺失文件的索引。'].join('\n'))) return
  try {
    await api('storage/confirm-volume', {
      method: 'POST', headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ id: target.id, token: target.volume_token }),
    })
    await load(false)
  } catch (e) { window.alert(e.message) }
}
async function saveSettings(section) {
  const status = settingsStatus[section]
  if (!canSaveSettings(section) || status.saving) return
  const requestSession = session
  if (section === 'mqtt') probe.message = probe.error = ''
  Object.assign(status, { saving: true, message: '', error: '' })
  const values = settingsValues(section)
  try {
    const risk = { database: '数据库路径', storage: '本地缓冲路径', listen: '监听地址' }
    const changed = Object.keys(risk).filter(key => key in values && values[key].trim() !== state.settings[key])
    if (changed.length) {
      const lines = changed.map(key => risk[key] + '：' + state.settings[key] + ' → ' + values[key].trim())
      if (changed.includes('listen')) lines.push('请确认新端口可访问，修改后请使用新地址。')
      if (changed.some(key => key !== 'listen')) lines.push('切换路径不会迁移旧数据，采集可能短暂中断。')
      if (!window.confirm([...lines, '确认应用这些修改？'].join('\n'))) return
    }
    if (section === 'mqtt' && values.mqtt_broker && values.mqtt_broker !== state.settings.mqtt_broker && !values.mqtt_password) {
      throw new Error('更换 Broker 时请重新输入 MQTT 密码。')
    }
    values.revision = status.revision
    const result = await (await api('settings', {
      method: 'PUT',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(values),
    })).json()
    if (requestSession.signal.aborted) return
    // Other sections are disjoint. Keep their drafts when we saved this revision ourselves.
    for (const draft of Object.values(settingsStatus)) {
      if (draft.dirty && draft.revision === values.revision) draft.revision = result.revision
    }
    if (section === 'mqtt') {
      settingsForm.mqtt_password = ''
      probe.message = probe.error = ''
      await loadMQTT()
    }
    const cacheMessage = result.frame_cache_pending ? '波形缓存容量正在更新。' : result.frame_cache_applied ? '波形缓存容量已生效。' : ''
    const archiveMessage = section === 'archive' ? (result.archive_targets_pending ? '归档位置已提交在线切换。' : result.archive_targets_applied ? '归档位置已生效。' : '') : ''
    const address = section === 'service' && values.listen !== state.settings.listen ? ' 请通过新监听地址访问管理台。' : ''
    Object.assign(status, { dirty: false, message: '已保存。' + cacheMessage + archiveMessage + address })
    if (address) return
    if (page.value === 'storage') await load()
  } catch (err) {
    if (!requestSession.signal.aborted) status.error = err.message
  } finally {
    if (!requestSession.signal.aborted) status.saving = false
  }
}
function addArchiveTarget() {
  const used = new Set(settingsForm.archive_targets.map(target => target.id.trim().toLowerCase()))
  let number = 1
  while (used.has(`nas-${number}`)) number++
  settingsForm.archive_targets.push({ id: `nas-${number}`, path: '', min_free_gib: 0 })
  markSettingsDirty('archive')
}
function removeArchiveTarget(index) {
  settingsForm.archive_targets.splice(index, 1)
  markSettingsDirty('archive')
}
function openHourReview(review) {
  hourReview.value = review
  settingsSection.value = 'jopens'
  navigate('storage')
  window.scrollTo(0,0)
}

// Waveform preview
function toggleWaveChoice(row) {
  if (waveChoiceIDs.value.has(row.id)) {
    waveChoices.value = waveChoices.value.filter(choice => choice.id !== row.id)
  } else {
    waveChoices.value = [...waveChoices.value, row]
  }
  if (!directoryVisible.value) load(false, false, 1)
}

function clearFileSelection() {
  waveChoices.value = []
  if (!directoryVisible.value) load(false, false, 1)
}

watch([page, authorization, stationSource], clearStationChoices)
watch([stationSearch, stationFilter], () => {
  if (offlineChoices.value.size && !deletingStation.value) clearStationChoices()
})
function previewLive(stations) {
  liveStations.value = stations
  livePaused.value = false
  preview([])
}

function pruneLivePreview(online, jopens) {
  const current = liveStations.value
  if (!current || Boolean(current[0].jopens) !== jopens || dialog.value !== 'wave') return
  const remaining = current.filter(row => online.has(jopens ? row.jopens : stationKey(row)))
  if (remaining.length === current.length) return
  if (!remaining.length) {
    dialog.value = ''
    return
  }
  liveStations.value = remaining
  wavePage.value = Math.min(wavePage.value, wavePageCount.value)
}

watch([liveStations, livePaused, dialog, wavePage], ([stations, paused, mode, pageNo], previous, cleanup) => {
  if (!stations || mode !== 'wave') return
  if (previous[3] !== pageNo || previous[0] !== stations) {
    const keys = new Set(stations.map(row => row.jopens || stationKey(row)))
    waveTraces.value = paused ? waveTraces.value.filter(t => keys.has(t.liveKey)) : []
    waveError.value = liveNotice.value = ''
  }
  if (paused) return
  const visible = stations.slice((pageNo - 1) * wavePageSize, pageNo * wavePageSize)
  const controller = new AbortController()
  const { signal } = controller
  let refresh
  cleanup(() => {
    controller.abort()
    clearTimeout(refresh)
    waveLoading.value = false
  })
  async function update() {
    try {
      waveLoading.value = !waveTraces.value.length && !waveError.value
      const traces = [], notices = []
      // The server allows one local waveform read at a time.
      for (const { network, station_group, station, jopens } of visible) {
        const query = new URLSearchParams(jopens ? { jopens } : { network, station_group, station })
        const duplicate = visible.some(r => r.station === station && (r.network !== network || r.station_group !== station_group))
        const name = jopens || (duplicate ? [network, station_group, station].join('/') : station)
        try {
          const data = await (await api(`stations/live/waveform?${query}`, { signal: statusSignal(signal) })).json()
          if (signal.aborted) return
          if (!data.length) notices.push(name + ' 近 60 秒暂无已写入的波形')
          for (const { header, trace } of data) {
            traces.push({ header, trace, row: { station: name, channel: header.channel, jopens },
              liveKey: jopens || stationKey({ network, station_group, station }) })
          }
        } catch (err) {
          if (signal.aborted) return
          notices.push(name + ' ' + err.message)
        }
      }
      waveTraces.value = traces
      waveError.value = traces.length ? '' : notices.join('；')
      liveNotice.value = traces.length ? notices.join('；') : ''
    } finally {
      if (!signal.aborted) {
        waveLoading.value = false
        refresh = setTimeout(update, 2000)
      }
    }
  }
  update()
})

function preview(rows) {
  waveRows.value = rows
  wavePage.value = 1
  dialog.value = 'wave'
}

async function loadWave(retryID = null) {
  const offset = (wavePage.value - 1) * wavePageSize
  const rows = waveRows.value.slice(offset, offset + wavePageSize)
  const targets = retryID === null ? rows : rows.filter(row => row.id === retryID)
  if (!targets.length) return
  waveRequest?.abort()
  const request = new AbortController()
  waveRequest = request
  waveLoading.value = true
  waveError.value = ''
  if (retryID === null) {
    waveTraces.value = []
    waveFailures.value = []
  }
  const results = new Map([...waveTraces.value, ...waveFailures.value].map(result => [result.row.id, result]))
  const query = new URLSearchParams({ interval_ms: waveInterval.value, sampling: waveSampling.value })
  try {
    for (const row of targets) {
      try {
        const data = await (await api(`files/${row.id}/waveform?${query}`, { signal: request.signal })).json()
        results.set(row.id, { ...data, row })
      } catch (err) {
        if (request.signal.aborted) return
        results.set(row.id, { row, error: err.message })
      }
    }
    if (!request.signal.aborted) {
      const ordered = rows.map(row => results.get(row.id)).filter(Boolean)
      waveTraces.value = ordered.filter(result => 'trace' in result)
      waveFailures.value = ordered.filter(result => 'error' in result)
    }
  } finally {
    if (waveRequest === request) {
      waveRequest = null
      waveLoading.value = false
    }
  }
}

async function drawWave() {
  const box = waveBox.value
  if (!box || !waveTraces.value.length || dialog.value !== 'wave') return
  try {
    chartModule ||= import('./wave-chart.js')
    const { createWaveChart } = await chartModule
    if (waveBox.value !== box || !waveTraces.value.length || dialog.value !== 'wave') return
    if (waveChartBox !== box) {
      disposeWaveChart()
      waveChart = createWaveChart(box)
      waveChartBox = box
    }
    waveChart.resize()
    waveChart.draw(waveTraces.value, waveNormalization.value, waveGain.value, waveRows.value)
  } catch {
    chartModule = null
    if (waveBox.value === box && dialog.value === 'wave') waveError.value = '波形图加载失败，请重试。'
  }
}

function disposeWaveChart() {
  waveChart?.dispose()
  waveChart = waveChartBox = null
}

watch(dialog, value => {
  if (value === 'wave') return
  liveStations.value = null
  waveError.value = ''
  waveRequest?.abort()
  waveTraces.value = []
  waveFailures.value = []
  disposeWaveChart()
})
watch([dialog, waveRows, wavePage, waveInterval, waveSampling], () => {
  if (dialog.value === 'wave' && !liveStations.value) loadWave()
})
watch([waveTraces, waveNormalization, waveGain], drawWave, { flush: 'post' })
const resize = () => { if (waveChart) drawWave() }

// Watchers
watch(activeProjectId, id => {
  projectStationsRequest?.abort()
  projectStations.value = null
  projectStationSearch.value = ''
  projectStationPage.value = 1
  projectStationError.value = ''
  stationForm.mode = ''
  if (id) loadProjectStations()
})
watch(dialog, value => { if (value) dialogMounted.value = true })

watch(() => page.value === 'overview' && !!authorization.value && !recovery.value, (active, _, onCleanup) => {
  if (!active) return
  const poll = setInterval(() => {
    if (!liveRequest) loadLive(true)
    loadIngestHealth()
  }, realtimeRefreshSeconds * 1000)
  onCleanup(() => clearInterval(poll))
}, { immediate: true })
watch(() => page.value === 'stations' && stationSource.value === 'mqtt' && !!authorization.value && !recovery.value, (active, _, onCleanup) => {
  if (!active) return
  const poll = setInterval(() => {
    if (!liveRequest) loadLive(true)
    if (!busy.value && !pageRequest) load(false, true)
  }, realtimeRefreshSeconds * 1000)
  onCleanup(() => clearInterval(poll))
}, { immediate: true })
watch(stationSource, source => {
  if (source === 'mqtt' && page.value === 'stations' && authorization.value && !liveRequest) loadLive()
})

watch(page, name => {
  cancelBatch()
  cancelLoading()
  history.replaceState(null, '', `#${name}`)
  if (name === 'files') {
    filePage.value = 1
    state.files = null
  }
  if (name === 'stations') {
    stationPage.value = 1
    stationSource.value = 'mqtt'
  }
  load()
})
watch(waveChoices, choices => {
  if (!choices.length) selectedOrder.value = null
  cancelBatch()
  batchIndex.value = 0
  batchError.value = ''
}, { flush: 'sync' })

// Lifecycle
onMounted(() => {
  if (authorization.value) refreshPage()
  timer = setInterval(() => {
    if (!authorization.value) return
    loadMQTT()
    if (page.value !== 'files' && !busy.value && !pageRequest) load(false, true)
  }, refreshSeconds * 1000)
  fileTimer = setInterval(() => {
    if (!authorization.value || page.value !== 'files' || directoryVisible.value || busy.value || pageRequest) return
    if (fileTracksToday && filePage.value === 1 && fileQuery.value.to !== chinaDate()) {
      const { from, to } = fileQuery.value
      if (fileFrom.value === from) fileFrom.value = chinaDate(6)
      if (fileTo.value === to) fileTo.value = chinaDate()
      fileQuery.value = { ...fileQuery.value, from: chinaDate(6), to: chinaDate() }
      state.files = null
    }
    load(false, true)
  }, 5000)
  window.addEventListener('resize', resize)
})
onBeforeUnmount(() => { session.abort(); cancelLoading(); projectStationsRequest?.abort(); mqttRequest?.abort(); waveRequest?.abort(); clearInterval(timer); clearInterval(fileTimer); window.removeEventListener('resize', resize); disposeWaveChart() })

</script>

<template>
  <main v-if="!authorization" class="login">
    <form class="login-box" aria-labelledby="login-heading" novalidate @submit.prevent="startSession">
      <div class="login-brand">
        <span class="wave-mark" aria-hidden="true"><span></span></span>
        <div>
          <h1 id="login-heading">Sac Manager</h1>
          <p>地动仪数据采集系统</p>
        </div>
      </div>
      <div class="login-fields">
        <div class="login-field">
          <label for="admin-username">用户名</label>
          <ElInput id="admin-username" v-model="usernameInput" autocomplete="username" :disabled="loginPending" required />
        </div>
        <div class="login-field">
          <label for="admin-password">密码</label>
          <ElInput id="admin-password" v-model="passwordInput" type="password" show-password autocomplete="current-password" :disabled="loginPending" required />
        </div>
        <template v-if="firstLogin">
          <div class="login-field"><label for="new-password">新密码</label><ElInput id="new-password" v-model="newPassword" type="password" show-password autocomplete="new-password" required /></div>
          <div class="login-field"><label for="confirm-password">确认新密码</label><ElInput id="confirm-password" v-model="confirmPassword" type="password" autocomplete="new-password" required /></div>
        </template>
      </div>
      <p v-if="loginError" class="failure" role="alert">{{ loginError }}</p>
      <ElButton class="login-submit" type="primary" native-type="submit" :loading="loginPending">{{ firstLogin ? '修改密码并登录' : '登录' }}</ElButton>
    </form>
  </main>
  <main v-else-if="recovery" class="recovery-page">
    <section class="recovery-panel" aria-labelledby="recovery-heading">
      <header><strong>Sac Manager</strong><ElButton text :disabled="recoverySaving" @click="logout">退出登录</ElButton></header>
      <h1 id="recovery-heading">采集和归档已暂停</h1>
      <p role="alert">{{ recovery.error }}</p>
      <h2>存储设置</h2>
      <p>本地缓冲目录 <code>{{ recovery.storage }}</code></p>
      <p v-if="recovery.retry_only">请先恢复磁盘写入，再重试。重试沿用原存储配置，不会重新绑定目录或清理索引。</p>
      <p v-else>请确认当前挂载正确。保存后将使用这个目录恢复采集和归档，自动清理本地已缺失文件的索引。即使目录为空也能启用。旧盘文件和已归档数据会保留。</p>
      <p v-if="recoveryError" role="alert" class="failure">{{ recoveryError }}</p>
      <p v-if="recoverySaving" role="status">正在恢复服务，请保持页面打开。</p>
      <ElButton class="save-button" type="primary" :loading="recoverySaving" @click="savePausedStorage">{{ recovery.retry_only ? '重试恢复' : '保存存储设置' }}</ElButton>
    </section>
  </main>
  <div v-else class="shell">
    <aside class="sidebar">
      <div class="brand">
        <span class="wave-mark" aria-hidden="true"><span></span></span>
        <div><strong>Sac Manager</strong><small>地动仪数据采集系统</small></div>
      </div>
      <nav aria-label="管理菜单">
        <button v-for="[key,label,icon] in nav" :key="key" :class="{ active: page === key }" :aria-current="page === key ? 'page' : undefined" @click="navigate(key)">
          <component :is="icon" class="nav-icon" aria-hidden="true" />{{ label }}
        </button>
      </nav>
      <button class="signout" @click="logout"><SwitchButton class="nav-icon" aria-hidden="true" />退出登录</button>
    </aside>
    <main class="workspace">
      <header class="topbar">
        <span class="breadcrumb">数据系统 <span aria-hidden="true">/</span> <strong>{{ title }}</strong></span>
        <BeijingTime />
        <button class="refresh" @click="refreshPage" :disabled="busy || liveLoading"><RefreshRight aria-hidden="true" />{{ busy || liveLoading ? '刷新中…' : '刷新' }}</button>
      </header>
      <section class="page">
        <div class="page-title"><h1>{{ title }}</h1><ElButton v-if="page==='projects'" :icon="Plus" type="primary" @click="openProject(null)">新增项目</ElButton></div>

        <div class="failure" role="alert" v-if="error || refreshError">{{ error || refreshError }}</div>
        <template v-if="page === 'overview'">
          <p v-if="ingestHealth?.ingest_pause" class="failure ingest-banner" role="alert">
            <strong>采集已暂停</strong>　{{ ingestHealth.ingest_pause }}。归档转存继续运行，空间恢复后自动采集。
          </p>
          <p v-if="ingestHealth?.storage_alerts?.length" class="failure ingest-banner" role="alert">
            <strong>存储空间不足</strong>　{{ ingestHealth.storage_alerts.map(a => a.name + '可用 ' + size(a.available)).join('，') }}
          </p>
          <p v-if="ingestAlert" class="failure ingest-banner" role="alert">
            采集告警：本分钟丢弃 {{ ingestLatest.dropped ?? 0 }} 条报文（队列满/写入失败），请查看下方「采集健康」。
          </p>
          <div class="cards overview-cards">
            <article class="online-card">
              <button class="online-metric" @click="navigate('stations')">
                <span class="metric-label"><CircleCheck class="metric-icon" aria-hidden="true" />在线台站<ArrowRight class="station-arrow" aria-hidden="true" /></span>
                <span class="metric-value">{{ formatCount(live?.online) }} <small>台</small></span>
              </button>
            </article>
            <article>
              <div class="metric-label"><Link class="metric-icon" aria-hidden="true" />MQTT 运行状态</div>
              <div class="metric-value mqtt-metric" :class="mqttIndicator.tone" role="status">
                {{ mqttIndicator.text }} <small v-if="mqttIndicator.detail">{{ mqttIndicator.detail }}</small>
              </div>
            </article>
            <article v-for="[label,value,unit,icon] in cards" :key="label">
              <div class="metric-label"><component :is="icon" class="metric-icon" aria-hidden="true" />{{ label }}</div>
              <div class="metric-value">{{ value ?? '—' }} <small>{{ unit }}</small></div>
            </article>
          </div>
          <p v-if="ingestHealthUnavailable && healthUpdated" class="failure" role="status">采集统计暂不可用，以下显示 {{ statusClock.format(healthUpdated) }} 的数据。</p>
          <article class="ingest-panel ingest-dashboard" aria-labelledby="ingest-health-title">
            <section class="panel volume-panel" :class="{ 'ingest-alert': ingestAlert }">
              <div class="panel-heading status-heading">
                <h2 id="ingest-health-title"><DataLine aria-hidden="true" />采集健康 <span class="config-path">每 {{ realtimeRefreshSeconds }} 秒更新</span></h2>
                <span v-if="ingestHealth?.ingest_pause" class="badge warning" role="status">采集暂停</span>
                <span v-else class="badge" :class="ingestAlert ? 'offline' : ingestStall || ingestMissing || ingestHealthUnavailable || ingestLatest.empty_payload > 0 ? 'warning' : ingestLatest.submitted ? 'good' : 'neutral'" role="status">
                  {{ ingestHealthUnavailable ? '统计暂不可用' : ingestAlert ? '告警：正在丢弃数据' : ingestStall ? '注意：归档落后' : ingestMissing ? '统计缺失' : ingestLatest.empty_payload > 0 ? '收到空报文' : ingestLatest.submitted ? '正常' : ingestLatest.minute != null ? '无提交' : '等待统计' }}
                </span>
              </div>
              <template v-if="visibleMinutes.length">
                <div class="trend-heading">
                  <strong>每分钟提交量 <small v-if="ingestPeak">峰值 {{ formatCount(ingestPeak) }}</small></strong>
                  <div class="trend-period" role="group" aria-label="提交量时间范围">
                    <button v-for="n in [15, 30, 60]" :key="n" :aria-pressed="trendMinutes === n" @click="trendMinutes = n">{{ n }} 分钟</button>
                  </div>
                </div>
                <div class="volume-plot">
                  <div class="plot-lines" aria-hidden="true"><i v-for="n in 4" :key="n"></i></div>
                  <span v-if="!ingestPeak" class="no-volume">所选时段暂无提交记录</span>
                  <div class="ingest-chart" role="img" aria-label="每分钟提交量，颜色对应采集状态">
                    <span v-for="row in visibleMinutes" :key="row.minute"
                      :class="row.color"
                      :style="{ height: row.color === 'missing' ? '8%' : barHeight(row.submitted, ingestPeak, row.color) }"
                      :title="`${clock(row.minute)} · ${row.label}${row.color === 'missing' ? '' : ` · 提交 ${row.submitted} · 写入 ${row.written} · 丢弃 ${row.dropped} · 空报文 ${row.empty_payload ?? 0} · 入队 ${row.push_max_ms ?? 0} ms`}`"></span>
                  </div>
                </div>
                <div class="trend-times" aria-hidden="true">
                  <span v-for="minute in trendTicks" :key="minute">{{ clock(minute) }}</span>
                </div>
                <IngestLegend :labels="ingestLabels" />
              </template>
              <p v-else class="panel-empty" role="status">{{ ingestHealthUnavailable ? '暂时无法读取采集统计' : '等待采集统计写入…' }}</p>
            </section>
            <section class="panel cache-health" aria-labelledby="cache-health-title">
              <div class="cache-health-heading">
                <h3 id="cache-health-title"><Box aria-hidden="true" />波形缓存</h3>
                <span v-if="cacheCurrent" class="config-path">{{ statusClock.format(cacheCurrent.updated_at * 1000) }} 更新</span>
              </div>
              <template v-if="cacheCurrent">
                <div class="cache-columns">
                  <div class="cache-capacity">
                    <div class="cache-heading"><span>内存占用</span><small>总计 {{ size(cacheCurrent.capacity_bytes) }}</small></div>
                    <div class="cache-ring" role="meter" aria-label="波形缓存占用" :aria-valuenow="cacheUsage" aria-valuemin="0" aria-valuemax="100">
                      <svg viewBox="0 0 60 60" fill="none" stroke-width="5" aria-hidden="true">
                        <circle cx="30" cy="30" r="27" stroke="#e5edfd" />
                        <circle v-if="cacheUsage" cx="30" cy="30" r="27" pathLength="100" :stroke-dasharray="`${cacheUsage} 100`"
                          stroke="currentColor" stroke-linecap="round" transform="rotate(-90 30 30)" />
                      </svg>
                      <div class="ring-label">
                        <b>{{ cacheUsage.toFixed(1) }}%</b>
                        <small>已用 {{ size(cacheCurrent.bytes) }}</small>
                      </div>
                    </div>
                  </div>
                  <div class="cache-retention">
                    <div class="cache-heading"><span>实际留存</span><small>近 {{ ingestHealth?.window_minutes ?? 60 }} 分钟</small></div>
                    <b>{{ cacheDuration(cacheCurrent.span_seconds) }}</b>
                    <MetricTrend :metric="retentionMetric" :rows="cacheTimeline" />
                  </div>
                </div>
                <small v-if="cacheCurrent.bytes > cacheCurrent.capacity_bytes">正在清除最早的缓存</small>
                <dl class="cache-metrics">
                  <div>
                    <dt>缓存报文</dt>
                    <dd>{{ formatCount(cacheCurrent.packets) }} <small>条</small></dd>
                    <small v-if="cacheMinute">近 1 分钟清理 {{ formatCount(cacheMinute.evicted) }} 条</small>
                  </div>
                  <div>
                    <dt>数据回补</dt>
                    <dd>{{ formatCount(cacheMinute?.replayed_windows) }} <small>个区间</small></dd>
                    <small v-if="cacheMinute">巡检 {{ formatCount(cacheMinute.checked_windows) }} 个区间</small>
                  </div>
                </dl>
              </template>
              <p v-else class="cache-empty" role="status">{{ ingestHealthUnavailable ? '暂时无法读取波形缓存状态' : '等待波形缓存数据…' }}</p>
            </section>
            <section class="panel ingest-details">
              <h3><Odometer aria-hidden="true" />采集指标 <small>采集 {{ ingestHealth?.window_minutes ?? 60 }} 分钟　·　文件与磁盘 5 分钟</small></h3>
              <div class="metric-grid">
                <section v-for="item in ingestCharts" :key="item.id" class="mini-metric"
                  :class="{ 'metric-danger': item.danger, 'metric-warning': item.warning && !item.danger }">
                  <div v-if="item.values.length > 1" class="paired-readings">
                    <div v-for="(value,i) in item.values" :key="i" :class="{ flagged: item.flagged[i] }">
                      <h4><i :style="{ background:item.lines[i][2] }"></i>{{ item.lines[i][1] }}</h4>
                      <b>{{ value }}</b>
                    </div>
                  </div>
                  <template v-else>
                    <h4>{{ item.title }}</h4>
                    <b>{{ item.values[0] }}</b>
                  </template>
                  <div :class="{ 'capacity-row': item.usage != null }">
                    <div v-if="item.usage != null" class="capacity-view">
                      <meter min="0" max="100" :value="Math.min(100,item.usage)" :aria-label="item.title + '占用率'"></meter>
                      <span>{{ item.usage.toFixed(1) }}%</span>
                    </div>
                    <MetricTrend :metric="item" :rows="item.live ? diskSamples : ingestTimeline" />
                  </div>
                  <small v-if="item.note">{{ item.note }}</small>
                </section>
              </div>
            </section>
            <section v-if="ingestStations.length" class="panel table-panel ingest-stations" aria-labelledby="ingest-stations-title">
              <div class="panel-heading">
                <h3 id="ingest-stations-title">丢帧台站</h3>
                <span class="config-path">最近 10 分钟累计 · 详情为最近一次异常原因</span>
              </div>
              <div class="table-scroll"><table>
                <thead><tr><th scope="col">台站</th><th scope="col">时间越界</th><th scope="col">格式错误</th><th scope="col">空报文</th><th scope="col">详情</th></tr></thead>
                <tbody><tr v-for="row in ingestStations" :key="row.station"
                  :class="{ 'payload-error': row.invalid > 0 || row.empty_payload > 0 }">
                  <td>{{ row.station }}</td>
                  <td v-for="key in ['stale', 'invalid', 'empty_payload']" :key="key" :class="{ 'loss-count': row[key] > 0 }">
                    {{ row[key] ?? 0 }}
                  </td>
                  <td class="detail-cell" :title="row.detail">{{ row.detail || '—' }}</td>
                </tr></tbody>
              </table></div>
            </section>
          </article>
          <Jopens view="status" :api="api" @review="openHourReview" />
          <article class="panel table-panel">
            <div class="panel-heading station-heading status-heading">
              <h2>在线台站 <span class="badge good" v-if="live">{{ live.online }} 台</span> <span v-if="live" class="config-path">每 {{ realtimeRefreshSeconds }} 秒刷新 · 近 {{ live.window_seconds }} 秒波形</span></h2>
            </div>
            <p v-if="stationDetailsFailed" role="alert" class="failure">
              台站资料刷新失败。{{ stationDetailsUpdated ? '归档信息可能已过期，上次更新于北京时间 ' + statusClock.format(stationDetailsUpdated) : '归档信息暂不可用' }}。
            </p>
            <div class="table-scroll live-table">
              <table>
                <thead><tr>
                  <th v-for="[key,label] in columns.live" :key="key" scope="col">{{ label }}</th>
                  <LiveActions :count="chosenStations.length" @preview="previewLive(chosenStations)" @clear="liveChoices.clear()" />
                </tr></thead>
                <tbody>
                  <tr v-for="row in liveRows" :key="stationKey(row)" :class="{ 'file-selected': isChosen(row) }">
                    <td v-for="[key] in columns.live" :key="key">{{ showCell(row, key) }}</td>
                    <LiveActions :row="row" :selected="isChosen(row)" @toggle="toggleStation(row)" @preview="previewLive([row])" />
                  </tr>
                  <tr v-if="!liveRows.length">
                    <td :colspan="columns.live.length + 1" class="empty" role="status">{{ liveError || (liveLoading ? '正在读取在线台站…' : '当前没有在线台站') }}</td>
                  </tr>
                </tbody>
              </table>
            </div>
          </article>
        </template>
        <article v-if="page === 'overview'" class="panel archive-volume" aria-labelledby="archive-title">
          <div class="panel-heading">
            <h2 id="archive-title">最近 {{ archiveDays }} 天数据采集量</h2>
            <div class="trend-period" role="group" aria-label="数据采集量时间范围">
              <button v-for="n in [7, 15, 30]" :key="n" type="button" :aria-pressed="archiveDays === n"
                @click="archiveDays = n">{{ n }} 天</button>
            </div>
          </div>
          <p v-if="state.overview?.deferred_raw" role="status">有 {{ state.overview.deferred_raw }} 个多通道波形包暂时无法确定排列，已自动暂存。</p>
          <template v-if="archiveTrend">
            <div class="archive-summary" aria-live="polite">
              <span>累计 <b>{{ size(archiveTrend.total) }}</b></span>
              <span>日均 <b>{{ size(Math.round(archiveTrend.total / archiveDays)) }}</b></span>
              <span>单日峰值 <b>{{ size(archiveTrend.peak) }}</b></span>
            </div>
            <div class="archive-plot">
              <div class="archive-axis" aria-hidden="true">
                <span v-for="tick in [4,3,2,1,0]" :key="tick">{{ archiveTrend.peak ? size(archiveTrend.scale * tick / 4) : '' }}</span>
              </div>
              <div class="archive-bars" :class="'days-' + archiveDays">
                <span v-if="!archiveTrend.peak" class="no-volume">所选时段暂无归档数据</span>
                <button v-for="({ day, bytes }, i) in archiveTrend.days" :key="day" type="button"
                  :aria-label="day + ' ' + size(bytes)" :class="{ right: i >= archiveDays / 2 }">
                  <i :style="{ height: 100 * bytes / archiveTrend.scale + '%' }"></i>
                  <time :datetime="day">{{ day.slice(5) }}</time>
                  <span class="archive-tip" aria-hidden="true">{{ day }} · {{ size(bytes) }}</span>
                </button>
              </div>
            </div>
            <p class="online-window">按北京时间统计每日归档量 · 更新于 {{ show(state.overview.archive_updated, 'latest') }}</p>
          </template>
          <p v-else class="panel-empty" role="status">{{ refreshError ? '归档统计暂不可用' : '等待归档统计更新…' }}</p>
        </article>
        <template v-else-if="page === 'storage'">
          <nav class="settings-navigation" aria-label="系统设置分区">
            <button v-for="[key, label, Icon] in settingsNavigation" :key="key" type="button"
              :aria-pressed="settingsSection === key" @click="settingsSection = key">
              <component :is="Icon" aria-hidden="true" />
              {{ label }}
              <span v-if="settingsStatus[key]?.dirty || (key === 'storage' && settingsStatus.archive.dirty)" class="settings-unsaved" title="有未保存的更改" aria-label="有未保存的更改"></span>
            </button>
          </nav>

          <div v-if="settingsSection === 'runtime'" class="settings-content">
            <div class="settings-metrics" aria-label="运行摘要">
              <article class="panel settings-metric">
                <h2>本地磁盘</h2>
                <p class="settings-metric-value">{{ size(state.storage?.available) }} <small>可用</small></p>
                <p class="config-path">{{ state.storage?.path || '—' }}</p>
                <p v-if="state.storage?.capacity" class="config-path">总容量 {{ size(state.storage.capacity) }}</p>
                <p v-if="state.storage?.archivetime" class="config-path">归档等待期 {{ state.storage.archivetime }}</p>
                <span v-if="state.storage && !state.storage.accessible" class="badge offline">不可访问</span>
                <span v-else-if="state.storage?.capacity && state.storage.available < state.storage.capacity / 10" class="badge warning">可用空间低于 10%</span>
              </article>
              <article class="panel settings-metric">
                <h2>SAC 文件</h2>
                <p class="settings-metric-value">{{ formatCount(state.storage?.files) }} <small>个</small></p>
                <p class="config-path">已索引 {{ size(state.storage?.indexed_bytes) }}</p>
                <p class="config-path">到期待封存 {{ formatCount(state.storage?.pending_archives) }} 路小时波形</p>
                <p v-if="state.storage?.oldest_pending_hour" class="config-path">最早 {{ show(state.storage.oldest_pending_hour, 'seen') }}</p>
              </article>
              <article class="panel settings-metric">
                <h2>数据库</h2>
                <p class="settings-metric-value">{{ size(state.storage?.database_bytes) }}</p>
                <p v-if="state.storage?.database_capacity" class="config-path">所在磁盘 {{ size(state.storage.database_available) }} 可用 / {{ size(state.storage.database_capacity) }}</p>
                <span v-if="state.storage?.database_low_space" class="badge warning">可用空间低于 10%</span>
              </article>
              <article class="panel settings-metric">
                <h2>MQTT 连接</h2>
                <span class="badge" :class="mqttIndicator.tone" role="status">
                  {{ mqttIndicator.detail ? mqttIndicator.text + ' · ' + mqttIndicator.detail : mqttIndicator.text }}
                </span>
                <p class="config-path">{{ state.storage?.mqtt_broker || '—' }}</p>
              </article>
            </div>

            <section class="panel settings-archive-status" aria-labelledby="settings-target-status-title">
              <div class="panel-heading settings-section-heading">
                <h2 id="settings-target-status-title">归档位置运行状态</h2>
                <ElButton native-type="button" @click="settingsSection = 'storage'">归档设置</ElButton>
              </div>
              <p v-if="state.storage?.archive_targets_pending" class="settings-switch-status" role="status">正在等待转存和后台检查结束，请等目标位置显示“已暂停”后再维护。</p>
              <p v-else-if="state.storage?.archive_targets?.length && state.storage.archive_targets.every(t => t.paused)" class="settings-switch-status" role="status">所有归档位置已暂停，待转存文件保留在本地，请留意缓冲盘空间。</p>
              <div v-if="state.storage?.archive_targets?.length" class="settings-archive-cards">
                <article v-for="target in state.storage.archive_targets" :key="target.id" class="settings-archive-card">
                  <header>
                    <h3>{{ target.id }}</h3>
                    <span class="badge" :class="target.paused ? 'archive-paused' : target.error ? 'offline' : target.phase === 'processing' || target.checked ? 'good' : ''">
                      {{ archivePhases[target.phase] || (target.error ? '待重试' : target.checked ? '可用' : '检测中') }}
                    </span>
                  </header>
                  <p class="config-path">{{ target.path }}</p>
                  <p v-if="target.error" class="settings-archive-error">{{ archiveErrorSummary(target) }}</p>
                  <template v-if="target.volume_token">
                    <p class="config-path">当前存储 {{ target.candidate_volume }}</p>
                    <ElButton native-type="button" @click="confirmArchiveVolume(target)">确认绑定当前存储</ElButton>
                  </template>
                  <dl class="settings-archive-metrics">
                    <div>
                      <dt>可用空间</dt>
                      <dd>{{ size(target.capacity ? target.available : null) }}</dd>
                      <dd v-if="target.capacity" class="config-path">总容量 {{ size(target.capacity) }}</dd>
                    </div>
                    <div>
                      <dt>待转存</dt>
                      <dd>{{ target.counts_ready ? formatCount(target.pending_files) + ' 个' : '—' }}</dd>
                      <dd v-if="target.counts_ready" class="config-path">{{ size(target.pending_bytes) }}</dd>
                    </div>
                    <div>
                      <dt>已转存</dt>
                      <dd>{{ target.counts_ready ? formatCount(target.archived_files) + ' 个' : '—' }}</dd>
                      <dd v-if="target.counts_ready" class="config-path">{{ size(target.archived_bytes) }}</dd>
                    </div>
                  </dl>
                  <p v-if="target.counts_ready && target.first_hour" class="config-path">归档时段（北京时间）{{ target.first_hour }}<template v-if="target.last_hour !== target.first_hour"> 至 {{ target.last_hour }}</template></p>
                  <p v-if="target.counts_ready && target.cleanup_pending_files" class="config-path">{{ target.cleanup_pending_files }} 个本地副本待清理</p>
                  <div class="archive-footer">
                    <details class="settings-archive-details">
                      <summary>运行详情</summary>
                      <p v-if="target.paused" class="config-path">转存和索引清理已暂停。维护期间请避免读取此盘文件。</p>
                      <p v-if="target.error && target.error !== archiveErrorSummary(target)" class="settings-archive-error">{{ target.error }}</p>
                      <dl>
                        <dt>最低保留空间</dt><dd>{{ target.min_free_gib ?? 0 }} GiB</dd>
                        <dt>最近检查</dt><dd>{{ show(target.last_check_at, 'seen') }}</dd>
                        <dt>下次检查</dt><dd>{{ show(target.next_check_at, 'seen') }}</dd>
                        <dt>最近转存</dt><dd>{{ show(target.last_moved_at, 'seen') }}</dd>
                        <dt>最近一轮转存</dt><dd>{{ target.last_check_at ? target.last_batch + ' 个' : '—' }}</dd>
                      </dl>
                      <p class="config-path">以上时间均为北京时间。</p>
                    </details>
                    <ElButton native-type="button" class="archive-toggle" text :type="target.paused ? 'primary' : 'default'"
                      :icon="target.paused ? VideoPlay : VideoPause" :disabled="settingsStatus.archive.saving || state.storage.archive_targets_pending"
                      @click="toggleArchivePause(target)">{{ target.paused ? '恢复归档' : '暂停归档' }}</ElButton>
                  </div>
                </article>
              </div>
              <p v-else class="panel-empty">{{ state.storage ? '暂无运行中的归档位置。' : refreshError ? '归档运行状态暂不可用。' : '正在读取归档运行状态…' }}</p>
            </section>
          </div>

          <div v-else-if="settingsSection === 'storage'" class="settings-content">
            <form class="panel settings-config interactive-form" aria-labelledby="settings-buffer-title" @submit.prevent="saveSettings('storage')">
              <div class="panel-heading settings-section-heading">
                <h2 id="settings-buffer-title">本地采集</h2>
                <ElButton native-type="button" :disabled="!state.settings || settingsStatus.storage.saving" @click="fillCollectionDefaults">默认参数</ElButton>
              </div>
              <fieldset class="settings-edit-fields settings-buffer-fields" :disabled="settingsStatus.storage.saving">
                <label>本地缓冲路径
                  <ElInput v-model="settingsForm.storage" aria-label="本地缓冲路径" @input="markSettingsDirty('storage')" />
                  <span class="settings-note">切换缓冲路径前请先复制完整目录。使用空目录时请配套新数据库。</span>
                </label>
                <label>磁盘写入模式
                  <select v-model="settingsForm.io_profile" aria-label="磁盘写入模式" @change="markSettingsDirty('storage')">
                    <option value="standard">实时优先 · 5 秒 / 32 MiB</option>
                    <option value="balanced">均衡模式 · 10 秒 / 128 MiB</option>
                    <option value="maximum">低频写入 · 30 秒 / 256 MiB</option>
                  </select>
                  <span class="settings-note">每路独立计量。延长合并时间会增加断电时未落盘的数据量。</span>
                </label>
                <label>波形缓存容量（MiB）
                  <ElInput v-model="settingsForm.MemoryCache" aria-label="波形缓存容量（MiB）" type="number" min="1" step="1" required @input="markSettingsDirty('storage')" />
                  <span class="settings-note">保存后在线调整内存容量。</span>
                </label>
                <label>MQTT 接收队列（MiB）
                  <ElInput v-model="settingsForm.mqtt_queue_mib" aria-label="MQTT 接收队列（MiB）" type="number" min="1" max="16384" step="1" required @input="markSettingsDirty('storage')" />
                  <span class="settings-note">缩容时保留积压，容量不足时拒收新包。</span>
                </label>
                <label>JOPENS 接收队列（包）
                  <ElInput v-model="settingsForm.jopens_queue_packets" aria-label="JOPENS 接收队列（包）" type="number" min="1" max="131072" step="1" required @input="markSettingsDirty('storage')" />
                  <span class="settings-note">在线调整，队列满时等待写入。</span>
                </label>
                <label>MQTT 迟到接收时限
                  <ElInput v-model="settingsForm.mqtt_max_past" aria-label="MQTT 迟到接收时限" placeholder="例如 720h" @input="markSettingsDirty('storage')" />
                  <span class="settings-note">超过时限的 MQTT 数据将被忽略，保存后生效。</span>
                </label>
              </fieldset>
              <div class="settings-actions">
                <p v-if="settingsStatus.storage.error" class="failure" role="alert">{{ settingsStatus.storage.error }}</p>
                <p v-else-if="settingsStatus.storage.message" class="success-note" role="status">{{ settingsStatus.storage.message }}</p>
                <ElButton class="save-button" type="primary" native-type="submit" :loading="settingsStatus.storage.saving" :disabled="!canSaveSettings('storage')">保存采集设置</ElButton>
              </div>
            </form>
            <form class="panel settings-config interactive-form" aria-labelledby="settings-archive-title" @submit.prevent="saveSettings('archive')">
              <div class="panel-heading settings-section-heading">
                <h2 id="settings-archive-title">归档设置</h2>
                <ElButton native-type="button" :icon="Plus" :disabled="!state.settings || settingsStatus.archive.saving || settingsForm.archive_targets.length >= 32"
                  @click="addArchiveTarget">添加归档位置</ElButton>
              </div>
              <fieldset class="settings-edit-fields settings-buffer-fields" :disabled="settingsStatus.archive.saving">
                <label>归档等待期
                  <ElInput v-model="settingsForm.archivetime" aria-label="归档等待期" placeholder="例如 24h" @input="markSettingsDirty('archive')" />
                  <span class="settings-note">归档前额外保留 2 小时缓冲，保存后生效。</span>
                </label>
                <label>归档总限速（MiB/s）
                  <ElInput v-model="settingsForm.archive_mib_s" aria-label="归档总限速（MiB/s）" type="number" min="0" max="1024" step="1" required @input="markSettingsDirty('archive')" />
                  <span class="settings-note">0 表示不限速。启用限速后，实时写入繁忙时自动降速。</span>
                </label>
              </fieldset>
              <fieldset class="settings-edit-fields settings-target-form" :disabled="settingsStatus.archive.saving">
                <p class="settings-note">保存后在线切换归档位置，已转存的文件仍从原位置读取。</p>
                <p v-if="settingsForm.archive_targets.length > 1" class="settings-note">按列表顺序循环选盘，跳过已暂停的位置。扣除保留空间和待转存量后，当前盘放不下整小时文件时检查下一盘。所有位置都放不下时保留在本地。</p>
                <p v-if="settingsForm.archive_targets.length" class="settings-note">在“运行状态”中可单独暂停或恢复归档位置。</p>
                <p v-if="!settingsForm.archive_targets.length" class="settings-note">暂无已配置的归档位置。</p>
                <div v-for="(target, index) in settingsForm.archive_targets" :key="index" class="archive-target-fields">
                  <label>位置编号{{ target.paused ? '（已暂停）' : '' }}<ElInput v-model="target.id" :aria-label="'位置 ' + (index + 1) + ' 编号'" @input="markSettingsDirty('archive')" /></label>
                  <label>路径<ElInput v-model="target.path" :aria-label="'位置 ' + (index + 1) + ' 路径'" placeholder="服务器上的绝对路径" @input="markSettingsDirty('archive')" /></label>
                  <label>最低剩余 GiB<ElInput v-model.number="target.min_free_gib" :aria-label="'位置 ' + (index + 1) + ' 最低剩余空间'" type="number" min="0" step="1" @input="markSettingsDirty('archive')" /></label>
                  <ElButton native-type="button" @click="removeArchiveTarget(index)">移除</ElButton>
                </div>
                <p v-if="settingsForm.archive_targets.length" class="settings-note">编号以英文字母或数字开头，可含短横线和下划线，最多 64 位，大小写视为相同。</p>
              </fieldset>
              <div class="settings-actions">
                <p v-if="settingsStatus.archive.error" class="failure" role="alert">{{ settingsStatus.archive.error }}</p>
                <p v-else-if="settingsStatus.archive.message" class="success-note" role="status">{{ settingsStatus.archive.message }}</p>
                <ElButton class="save-button" type="primary" native-type="submit" :loading="settingsStatus.archive.saving" :disabled="!canSaveSettings('archive')">保存归档设置</ElButton>
              </div>
            </form>
          </div>

          <div v-else-if="settingsSection === 'service'" class="settings-content">
            <form class="panel settings-config interactive-form" @submit.prevent="changeAccount">
              <div class="panel-heading"><h2>管理员账号</h2></div>
              <fieldset class="settings-edit-fields settings-mqtt-fields" :disabled="account.saving">
                <label>用户名<ElInput v-model="account.username" autocomplete="username" /></label>
                <label>新密码（至少 8 位）<ElInput v-model="account.password" type="password" show-password autocomplete="new-password" /></label>
                <label>确认新密码<ElInput v-model="account.confirm" type="password" autocomplete="new-password" /></label>
              </fieldset>
              <div class="settings-actions">
                <p v-if="account.confirm && account.password !== account.confirm" class="failure" role="alert">两次输入的密码不一致</p>
                <p v-else-if="account.error" class="failure" role="alert">{{ account.error }}</p>
                <ElButton class="save-button" type="primary" native-type="submit" :loading="account.saving" :disabled="!canSaveAccount">保存并重新登录</ElButton>
              </div>
            </form>
            <form class="panel settings-config interactive-form" @submit.prevent="saveSettings('service')">
              <div class="panel-heading"><div><h2>服务与采集参数</h2>
                <p class="settings-note">切换数据库不会迁移数据。修改监听地址后请通过新地址访问，Docker 部署请在 Compose 中修改宿主机映射端口，容器监听地址固定。</p>
              </div></div>
              <fieldset class="settings-edit-fields settings-mqtt-fields" :disabled="settingsStatus.service.saving">
                <label v-for="(label, key) in serviceFields" :key="key" :class="{ 'settings-field-wide': key === 'database' }">{{ label }}
                  <ElInput v-model="serviceForm[key]" :disabled="key === 'listen' && state.settings?.docker" @input="markSettingsDirty('service')" />
                </label>
              </fieldset>
              <div class="settings-actions">
                <p v-if="settingsStatus.service.error" class="failure" role="alert">{{ settingsStatus.service.error }}</p>
                <p v-else-if="settingsStatus.service.message" class="success-note" role="status">{{ settingsStatus.service.message }}</p>
                <ElButton class="save-button" type="primary" native-type="submit" :loading="settingsStatus.service.saving" :disabled="!canSaveSettings('service')">保存服务设置</ElButton>
              </div>
            </form>
          </div>

          <div v-else-if="settingsSection === 'mqtt'" class="mqtt-layout">
            <form class="panel settings-config interactive-form" aria-labelledby="settings-mqtt-title" @submit.prevent="saveSettings('mqtt')">
              <div class="panel-heading settings-section-heading">
                <div>
                  <h2 id="settings-mqtt-title">Broker 与主题配置</h2>
                  <p class="settings-note">清空地址并保存可暂停采集。订阅失败时自动恢复原配置。</p>
                </div>
                <button type="button" class="link" :disabled="settingsStatus.mqtt.saving || probe.busy" @click="switchEndpointMode">{{ mqttAdvanced ? '分项填写' : '完整地址' }}</button>
              </div>
              <fieldset class="settings-edit-fields settings-mqtt-fields" :disabled="!state.settings || settingsStatus.mqtt.saving || probe.busy" @input="markSettingsDirty('mqtt')">
                <label v-if="mqttAdvanced" class="settings-field-wide">MQTT Broker 完整地址
                  <ElInput v-model="settingsForm.mqtt_broker" placeholder="例如 wss://host:443/mqtt" />
                  <span class="settings-note">支持 TCP、TLS、WebSocket 和 Unix 套接字。用户名和密码请在下方填写。</span>
                </label>
                <template v-else>
                  <label>服务器主机<ElInput v-model="endpoint.host" placeholder="域名或 IP 地址" pattern="[^/?#@\s]+" /></label>
                  <label>端口<ElInput v-model="endpoint.port" type="number" min="1" max="65535" step="1" :required="!!endpoint.host.trim()" /></label>
                </template>
                <label>客户端 ID<ElInput v-model="settingsForm.mqtt_client_id" maxlength="128" :placeholder="defaultClientID" /></label>
                <label>QoS<select v-model="settingsForm.qos" aria-label="QoS">
                  <option :value="0">0 · 最多一次</option><option :value="1">1 · 至少一次</option>
                </select></label>
                <label>MQTT 用户名<ElInput v-model="settingsForm.mqtt_username" autocomplete="username" :required="!!mqttAddress" /></label>
                <label>MQTT 密码<ElInput v-model="settingsForm.mqtt_password" type="password" show-password autocomplete="new-password" :placeholder="state.settings?.mqtt_password_set ? '留空使用已保存的密码' : '请输入密码'" /></label>
                <label>Keep Alive（秒）<ElInput v-model="settingsForm.mqtt_keep_alive_seconds" type="number" min="1" max="65535" step="1" required /></label>
                <label>重连间隔（秒）<ElInput v-model="settingsForm.mqtt_reconnect_seconds" type="number" min="1" max="300" step="1" required /></label>
                <label v-if="!mqttAdvanced">TLS 加密<select v-model="endpoint.tls" aria-label="TLS 加密" @change="changeTLS">
                  <option :value="false">禁用</option><option :value="true">启用</option>
                </select></label>
                <label class="settings-field-wide">订阅主题（每行一个）<textarea v-model="settingsForm.topics" rows="3" required></textarea></label>
                <p class="settings-note settings-field-wide">客户端 ID 留空时使用 {{ defaultClientID }}。更换 ID 会建立新的持久会话。断线后逐步延长重试时间，最长为设定的重连间隔。</p>
              </fieldset>
              <div class="settings-actions">
                <p v-if="probe.error" class="failure" role="alert">{{ probe.error }}</p>
                <p v-else-if="probe.message" class="success-note" role="status">{{ probe.message }}</p>
                <p v-else-if="settingsStatus.mqtt.error" class="failure" role="alert">{{ settingsStatus.mqtt.error }}</p>
                <p v-else-if="settingsStatus.mqtt.message" class="success-note" role="status">{{ settingsStatus.mqtt.message }}</p>
                <ElButton native-type="button" :loading="probe.busy" :disabled="!mqttAddress || settingsStatus.mqtt.saving" @click="testMQTT">测试连接</ElButton>
                <ElButton class="save-button" type="primary" native-type="submit" :loading="settingsStatus.mqtt.saving" :disabled="probe.busy || !canSaveSettings('mqtt')">保存 MQTT 设置</ElButton>
              </div>
            </form>
            <aside class="panel mqtt-status-panel" v-if="state.settings">
              <div class="panel-heading">
                <h2>当前连接状态</h2>
                <span class="badge" :class="mqttIndicator.tone" role="status">{{ mqttIndicator.text }}</span>
              </div>
              <div class="mqtt-state-line"><span>MQTT 3.1.1</span><strong>{{ mqttUnavailable || !mqtt ? '订阅状态未知' : mqttIndicator.detail || (mqtt.enabled ? '订阅未就绪' : '未启用订阅') }}</strong></div>
              <dl>
                <div><dt>Broker</dt><dd>{{ state.settings.mqtt_broker || '未配置' }}</dd></div>
                <div><dt>客户端 ID</dt><dd>{{ state.settings.mqtt_client_id || defaultClientID }}</dd></div>
                <div><dt>订阅主题</dt><dd>{{ state.settings.topics.join('\n') }}</dd></div>
                <div><dt>采集状态</dt><dd>{{ collectionStatus }}</dd></div>
                <div><dt>QoS</dt><dd>{{ state.settings.qos }}</dd></div>
                <div><dt>Keep Alive</dt><dd>{{ state.settings.mqtt_keep_alive_seconds }} 秒</dd></div>
                <div><dt>重连间隔</dt><dd>{{ state.settings.mqtt_reconnect_seconds }} 秒</dd></div>
                <div><dt>传输方式</dt><dd>{{ mqttTransport(state.settings.mqtt_broker) }}</dd></div>
              </dl>
            </aside>
          </div>
        </template>
        <template v-else-if="page === 'projects'">
          <p v-if="projectNotice" class="project-notice" role="status"><CircleCheck aria-hidden="true" />{{ projectNotice }}</p>
          <div class="panel project-layout">
            <section class="project-list" aria-labelledby="project-list-heading" :aria-busy="busy">
              <div class="project-list-header">
                <div class="project-list-title">
                  <h2 id="project-list-heading">项目列表</h2>
                  <span v-if="state.projects" class="project-count">
                    {{ projectSearch.trim() ? `${filteredProjects.length} / ${state.projects.length}` : `共 ${state.projects.length} 个` }}
                  </span>
                </div>
                <ElInput v-model="projectSearch" :prefix-icon="Search" aria-label="搜索项目" placeholder="搜索项目名称或编号" clearable />
              </div>
              <ul v-if="filteredProjects.length">
                <li v-for="project in filteredProjects" :key="project.id">
                  <button type="button" class="project-picker" :aria-pressed="project.id === activeProjectId"
                    @click="selectedProjectId = project.id; projectNotice = ''">
                    <span class="project-picker-icon"><FolderOpened aria-hidden="true" /></span>
                    <span class="project-picker-label">
                      <strong>{{ project.name }}</strong>
                      <small>{{ project.id }}</small>
                    </span>
                    <ArrowRight class="project-picker-arrow" aria-hidden="true" />
                  </button>
                </li>
              </ul>
              <div v-else class="project-list-empty" role="status">
                <p>{{ busy ? '正在读取项目…' : refreshError ? '项目列表暂不可用' : projectSearch.trim() && state.projects?.length ? '没有匹配的项目' : '暂无项目' }}</p>
                <button v-if="!busy && !refreshError && projectSearch.trim() && state.projects?.length" class="link" @click="projectSearch = ''">清除搜索</button>
              </div>
            </section>

            <div v-if="activeProject" class="project-detail" :key="activeProject.id">
              <section class="project-summary" aria-labelledby="active-project-heading">
                <div class="project-summary-header">
                  <div class="project-identity">
                    <span class="project-identity-icon"><FolderOpened aria-hidden="true" /></span>
                    <div>
                      <h2 id="active-project-heading">{{ activeProject.name }}</h2>
                      <p class="project-identity-meta">
                        <span>项目编号 {{ activeProject.id }}</span>
                        <span v-if="!activeProject.number_editable" class="project-default">默认采集</span>
                      </p>
                    </div>
                  </div>
                  <div class="project-buttons">
                    <ElButton :icon="EditPen" @click="openProject(activeProject)">编辑项目</ElButton>
                    <ElButton :icon="Document" type="primary" @click="showProjectFiles(activeProject.id)">查看 SAC 文件</ElButton>
                  </div>
                </div>
                <dl class="project-summary-metrics">
                  <div><dt><Connection aria-hidden="true" />台站</dt><dd>{{ formatCount(projectStations?.length) }}</dd></div>
                  <div><dt><Document aria-hidden="true" />SAC 文件</dt><dd>{{ formatCount(activeProject.files) }}</dd></div>
                  <div><dt><Box aria-hidden="true" />归档数据量</dt><dd>{{ size(activeProject.bytes) }}</dd></div>
                </dl>
              </section>

              <section class="table-panel project-stations" aria-labelledby="project-stations-heading">
                <div class="panel-heading project-station-tools">
                  <h2 id="project-stations-heading">项目台站</h2>
                  <div class="project-buttons">
                    <ElInput v-model="projectStationSearch" :prefix-icon="Search" class="station-search" aria-label="搜索项目台站" placeholder="搜索台站编号或名称" clearable />
                    <ElButton :icon="Plus" plain :disabled="savingProjectStation" @click="editProjectStation()">登记台站</ElButton>
                  </div>
                </div>
                <form v-if="stationForm.mode" ref="stationEditor" class="interactive-form station-form project-station-editor" @submit.prevent="saveStation">
                  <label>台站编号<ElInput v-model.trim="stationForm.station" :disabled="stationForm.mode === 'edit' || savingProjectStation" required /></label>
                  <label>台站名称<ElInput v-model.trim="stationForm.name" :disabled="savingProjectStation" required /></label>
                  <p v-if="stationForm.error" class="failure" role="alert">{{ stationForm.error }}</p>
                  <div class="project-buttons">
                    <ElButton :disabled="savingProjectStation" @click="stationForm.mode = ''">取消</ElButton>
                    <ElButton class="save-button" type="primary" native-type="submit" :loading="savingProjectStation" :disabled="!canSaveStation">保存台站</ElButton>
                  </div>
                </form>
                <div v-if="projectStationError" class="project-station-error">
                  <p role="alert">{{ projectStationError }}</p>
                  <button class="link" @click="loadProjectStations">重试</button>
                </div>
                <div class="table-scroll" :aria-busy="projectStationsLoading">
                  <table>
                    <thead><tr><th scope="col">台站编号</th><th scope="col">台站名称</th><th scope="col">操作</th></tr></thead>
                    <tbody>
                      <tr v-for="station in shownProjectStations" :key="station.station">
                        <td>{{ station.station }}</td><td>{{ station.name || '—' }}</td>
                        <td><button class="link" :aria-label="`编辑台站 ${station.station} 的名称`" :disabled="savingProjectStation" @click="editProjectStation(station)">编辑名称</button></td>
                      </tr>
                      <tr v-if="!shownProjectStations.length">
                        <td colspan="3" class="empty">
                          <p>{{ projectStationsLoading ? '正在读取台站…' : projectStationError ? '台站列表暂不可用' : projectStationSearch.trim() ? '没有匹配的台站' : '暂无台站' }}</p>
                          <button v-if="!projectStationsLoading && !projectStationError && projectStationSearch.trim()" class="link" @click="projectStationSearch = ''">清除搜索</button>
                        </td>
                      </tr>
                    </tbody>
                  </table>
                </div>
                <footer v-if="projectStations?.length" class="pagination project-pagination">
                  <span>{{ projectStationSearch.trim() ? `匹配 ${filteredProjectStations.length} 台` : `共 ${projectStations.length} 台` }}</span>
                  <template v-if="projectStationPageCount > 1">
                    <span>第 {{ projectStationPage }} / {{ projectStationPageCount }} 页</span>
                    <ElButton :disabled="projectStationPage === 1" @click="projectStationPage--">上一页</ElButton>
                    <ElButton :disabled="projectStationPage === projectStationPageCount" @click="projectStationPage++">下一页</ElButton>
                  </template>
                </footer>
              </section>

              <footer v-if="activeProject.number_editable" class="project-detail-footer">
                <button class="link project-delete" @click="openProject(activeProject, 'project-delete')"><Delete aria-hidden="true" />删除项目</button>
              </footer>
            </div>
            <div v-else class="project-detail-empty">
              <FolderOpened aria-hidden="true" />
              <p>{{ busy ? '正在读取项目…' : refreshError ? '项目详情暂不可用' : '新建项目后可登记台站并查看 SAC 文件' }}</p>
            </div>
          </div>
        </template>
        <template v-else>
        <nav v-if="page === 'stations'" class="settings-navigation" aria-label="台站数据源">
          <button type="button" :aria-pressed="stationSource === 'mqtt'" @click="stationSource = 'mqtt'"><Connection />MQTT 台站</button>
          <button type="button" :aria-pressed="stationSource === 'jopens'" @click="stationSource = 'jopens'"><DataLine />JOPENS 台站</button>
        </nav>
        <nav v-if="page === 'files'" class="settings-navigation" aria-label="SAC 文件视图">
          <button type="button" :aria-pressed="!directoryVisible" @click="switchFileView(false)"><Search />文件检索</button>
          <button type="button" :aria-pressed="directoryVisible" @click="switchFileView(true)"><FolderOpened />目录索引</button>
        </nav>
        <Jopens ref="jopensStations" view="stations" v-if="page === 'stations' && stationSource === 'jopens'"
          :api="api" :projects-for-station="projectsForStation" @preview="previewLive" @online="pruneLivePreview($event, true)" />
        <article v-else class="panel table-panel" :class="{ 'mqtt-stations': page === 'stations', 'file-panel': page === 'files', 'directory-panel': directoryVisible }" :aria-label="directoryVisible ? 'SAC 文件目录索引' : undefined">
          <template v-if="page === 'stations'">
            <div class="panel-heading station-heading">
              <h2>MQTT 台站列表 <span v-if="stationLive" class="badge good">在线 {{ stationLive.online }} 台</span></h2>
              <small>实时状态每 {{ realtimeRefreshSeconds }} 秒刷新</small>
            </div>
            <StationFilters v-model:search="stationSearch" v-model:filter="stationFilter" label="搜索 MQTT 台站" />
            <p v-if="confirmingRemoval" class="online-window" role="status">仅删除所选 {{ offlineChoices.size }} 个离线台站的状态记录，保留 SAC 文件和项目归属。重新上线后自动恢复显示。</p>
            <p v-if="removalError" class="failure" role="alert">{{ removalError }}</p>
            <p v-if="liveError" class="failure" role="status">台站在线状态暂不可用</p>
          </template>
          <form v-if="page==='files'" class="panel-heading search archive-search" @submit.prevent="directoryVisible ? browseDirectory(directoryParts) : searchFiles()">
            <template v-if="directoryVisible">
              <select aria-label="存储位置" :value="directoryTarget" @change="browseDirectory([], $event.target.value)">
                <option value="">本地磁盘</option>
                <option v-for="id in directoryTargets" :key="id" :value="id">归档 · {{ id }}</option>
              </select>
              <ElInput v-model="directoryQuery" :prefix-icon="Search" placeholder="筛选当前目录的文件或子目录" clearable
                aria-label="筛选当前目录" />
              <ElButton native-type="button" :icon="RefreshRight" :loading="directoryLoading" @click="browseDirectory(directoryParts)">刷新</ElButton>
            </template>
            <template v-else>
              <label>起始日期 <input v-model="fileFrom" type="date" required /></label>
              <label>结束日期 <input v-model="fileTo" type="date" required /></label>
              <label>小时（北京时间）
                <select v-model="fileHour">
                  <option value="">全部小时</option>
                  <option v-for="hour in fileHours" :key="hour" :value="hour">{{ hour }}:00–{{ hour }}:59</option>
                </select>
              </label>
              <ElInput v-model="filter" :prefix-icon="Search" aria-label="搜索文件" placeholder="按文件名或台站搜索" clearable />
              <ElButton type="primary" native-type="submit" :disabled="busy">搜索</ElButton>
            </template>
            <div class="file-batch-actions">
              <ElButton native-type="button" :type="canCompareWaves ? 'primary' : undefined" :disabled="!canCompareWaves" @click="preview(waveChoices)">对比波形<span v-if="waveChoices.length">（{{ waveChoices.length }}）</span></ElButton>
              <ElButton native-type="button" :type="waveChoices.length ? 'primary' : undefined" :icon="Download" :disabled="!waveChoices.length" :loading="downloadingFiles" @click="downloadSelected">
                {{ downloadingFiles ? '正在下载' : batches.length && batchIndex === batches.length ? '重新下载' : batches.length > 1 ? '下载第 ' + (batchIndex + 1) + ' 批' : '批量下载' }}
              </ElButton>
              <ElButton v-if="downloadingFiles" native-type="button" @click="cancelBatch">取消下载</ElButton>
            </div>
          </form>
          <div v-if="directoryVisible" class="directory-info">
            <nav class="directory-path" aria-label="目录路径">
              <button @click="browseDirectory([])">根目录</button>
              <template v-for="(part, i) in directoryParts" :key="i">
                / <button @click="browseDirectory(directoryParts.slice(0, i + 1))">{{ part }}</button>
              </template>
            </nav>
            <p v-if="directoryLoading" role="status">正在读取目录…</p>
            <p v-else-if="directoryError" class="failure" role="alert">{{ directoryError }}</p>
            <div v-else class="directory-summary" role="status">
              <span>当前目录有 {{ directoryEntries.length - directoryCount }} 个子目录，{{ directoryCount }} 个 SAC 文件
                <template v-if="directoryQuery.trim()"> · 匹配 {{ directoryMatches.length }} 项</template>
              </span>
            </div>
          </div>
          <p v-if="page === 'files' && waveChoices.length" class="file-selection" role="status">
            已选 {{ waveChoices.length }} 个文件，约 {{ size(selectedBytes) }} · 已发起 {{ batchIndex }}/{{ batches.length }} 批下载（每包最多 512 MiB，单文件直接下载）
            <button type="button" class="link" :disabled="downloadingFiles" @click="clearFileSelection">清空选择</button>
          </p>
          <p v-if="page === 'files' && batchError" class="failure" role="alert">{{ batchError }}</p>
          <div v-if="page === 'files' && !directoryVisible && fileQuery.project" class="project-file-filter">
            <span class="badge">项目 {{ fileQuery.project }}</span>
            <button class="link" @click="showProjectFiles('')">查看全部项目</button>
          </div>
          <div class="table-scroll" :class="{ 'file-table': page === 'files' }"
            :tabindex="page === 'files' ? 0 : undefined" :role="page === 'files' ? 'region' : undefined"
            :aria-label="page === 'files' ? 'SAC 文件表格' : undefined">
            <table>
              <thead>
                <tr>
                  <th v-for="[key, label] in listColumns" :key="key" scope="col"
                    :aria-sort="page === 'files' ? (key === activeOrder.key ? (activeOrder.descending ? 'descending' : 'ascending') : 'none') : undefined">
                    <button v-if="page === 'files'" class="file-sort" type="button" @click="sortFiles(key)">
                      {{ label }} <span aria-hidden="true">{{ key !== activeOrder.key ? '↕' : activeOrder.descending ? '↓' : '↑' }}</span>
                    </button>
                    <template v-else>{{ label }}</template>
                  </th>
                  <th v-if="page === 'files'" class="file-actions-cell" scope="col">操作</th>
                  <LiveActions v-else-if="page === 'stations'" :count="chosenStations.length" :offline-count="offlineChoices.size"
                    :confirming="confirmingRemoval" :deleting="deletingStation" @remove="confirmingRemoval = true"
                    @cancel="confirmingRemoval = false" @confirm="deleteOfflineStations" @preview="previewLive(chosenStations)" @clear="clearStationChoices" />
                </tr>
              </thead>
              <tbody>
                <tr v-for="(row, i) in rows" :key="page === 'stations' ? stationKey(row) : row.id ?? row.name ?? i"
                  :class="{ 'file-selected': page === 'stations' ? isChosen(row) : waveChoiceIDs.has(row.id) }">
                  <td v-for="[key] in listColumns" :key="key">
                    <template v-if="directoryVisible && key === 'name'">
                      <button v-if="row.folder" class="directory-entry link" type="button" @click="browseDirectory([...directoryParts, row.name])"><FolderOpened />{{ row.name }}/</button>
                      <button v-else class="directory-entry link" type="button" :title="row.name" @click="preview([row])"><Document />{{ row.name }}</button>
                      <small v-if="!row.folder" class="directory-meta">
                        {{ showCell(row, 'station') }} · {{ showCell(row, 'channel') }} · {{ showCell(row, 'sample_rate_hz') }} · {{ size(row.size) }}<br>
                        开始 {{ showCell(row, 'start') }}<br>
                        总点数 {{ showCell(row, 'points') }} · 有效 {{ showCell(row, 'recorded_points') }} · 缺失 {{ showCell(row, 'missing') }}
                      </small>
                    </template>
                    <StationStatus v-else-if="key === 'status'" :status="row.status" />
                    <template v-else>{{ showCell(row, key) }}</template>
                  </td>
                  <LiveActions v-if="page === 'stations'" :row="row" :selected="isChosen(row)" :deleting="deletingStation"
                    @toggle="toggleStation(row)" @preview="previewLive([row])" />
                  <td v-if="page === 'files'" class="file-actions-cell">
                    <div v-if="!row.folder" class="file-actions">
                      <label class="file-action file-choice" data-tooltip="选择文件">
                        <input type="checkbox" :aria-label="`选择 ${row.name}`"
                          :checked="waveChoiceIDs.has(row.id)" @change="toggleWaveChoice(row)" />
                        <span class="file-choice-mark" aria-hidden="true"><Check /></span>
                      </label>
                      <button type="button" class="file-action" aria-label="查看波形" @click="preview([row])">
                        <DataLine aria-hidden="true" />
                      </button>
                      <button type="button" class="file-action" aria-label="数据下载" @click="download(row)">
                        <Download aria-hidden="true" />
                      </button>
                    </div>
                  </td>
                </tr>
              </tbody>
            </table>
          </div>
          <div v-if="directoryVisible && !rows.length && !directoryError && !directoryLoading" class="empty" role="status">
            <FolderOpened aria-hidden="true" />{{ directoryQuery.trim() ? '没有匹配项' : '此目录下没有子目录或 SAC 文件' }}
          </div>
          <div v-if="!directoryVisible && !rows.length" class="empty" role="status">
            <FolderOpened v-if="!busy" aria-hidden="true" />{{ busy ? '加载中…' : '暂无记录' }}
          </div>
          <PageNavigation v-if="directoryVisible" :total="directoryMatches.length" unit="项" :size="directoryLimit"
            :page="directoryPage" :pages="directoryPages" @change="directoryPage = $event" @resize="setPageSize" />
          <PageNavigation v-else-if="page === 'files'" :total="state.files?.total" unit="个文件" :size="filePageSize"
            :page="filePage" :pages="filePageCount" :disabled="busy" @change="changeFilePage" @resize="setPageSize" />
          <PageNavigation v-else-if="page === 'stations'" :total="filteredStations.length" unit="个台站" :size="stationPageSize"
            :page="stationPage" :pages="stationPageCount" @change="stationPage = $event" @resize="setPageSize" />
        </article>
        </template>
        <KeepAlive>
          <Jopens view="settings" :review="hourReview" @reviewed="hourReview = null" v-if="page === 'storage' && settingsSection === 'jopens'" :api="api" @dirty="settingsStatus.jopens.dirty = $event" />
        </KeepAlive>
      </section>
    </main>
    <ElDialog v-if="dialogMounted" class="console-dialog" :class="{ 'wave-dialog': dialog === 'wave' }"
      :model-value="!!dialog" :title="dialogTitle"
      :width="dialog==='wave'?'min(96vw, 1500px)':'min(480px, 94vw)'" :align-center="dialog === 'wave'" append-to-body
      :show-close="!savingProject" :close-on-click-modal="!savingProject" :close-on-press-escape="!savingProject"
      @update:model-value="value => { if (!value && !savingProject) dialog = '' }" @opened="drawWave">
      <template v-if="dialog==='wave'">
        <div class="wave-controls">
          <div class="wave-control-group" role="group" aria-label="归一化">
            <button type="button" :aria-pressed="waveNormalization==='station'" @click="waveNormalization='station'">单台归一化</button>
            <button type="button" :aria-pressed="waveNormalization==='global'" @click="waveNormalization='global'">{{ wavePageCount > 1 ? '本页统一归一化' : '全局归一化' }}</button>
          </div>
          <div class="wave-control-group" role="group" aria-label="幅值倍数">
            <span>幅值倍数</span><button type="button" aria-label="减小幅值倍数" :disabled="waveGain<=0.25" @click="waveGain-=0.25">−</button><output aria-live="polite">{{ waveGain }}</output><button type="button" aria-label="增大幅值倍数" :disabled="waveGain>=8" @click="waveGain+=0.25">+</button>
          </div>
          <template v-if="liveStations">
            <span>近 60 秒 · {{ livePaused ? '已暂停' : '每 2 秒刷新' }} · 峰值保留</span>
            <button type="button" :disabled="!livePaused && !waveTraces.length" @click="livePaused = !livePaused">{{ livePaused ? '继续刷新' : '暂停刷新' }}</button>
            <span class="wave-interval">{{ [...new Set(waveTraces.map(({ header }) => header.channel + ' ' + Math.round(1 / header.delta) + ' Hz'))].join(' · ') }}</span>
          </template>
          <template v-else>
          <label>降采样间隔（毫秒） <select v-model.number="waveInterval"><option v-for="interval in [40, 80, 160, 320, 640, 1000]" :key="interval" :value="interval">{{ interval }}</option></select></label>
          <label>降采样方式 <select v-model="waveSampling"><option value="decimate">抽取法降采样</option><option value="extrema">峰值保留</option></select></label>
          <span v-if="effectiveIntervals.some(interval => Math.abs(interval - waveInterval) > 0.05)" class="wave-interval">实际间隔 {{ effectiveIntervals.join(' / ') }} ms</span>
          </template>
        </div>
        <div v-if="wavePageCount > 1" class="wave-controls" role="group" aria-label="波形分页">
          <button type="button" :disabled="wavePage === 1 || (liveStations && livePaused)" @click="wavePage--">上一页</button>
          <span role="status">第 {{ wavePage }} / {{ wavePageCount }} 页 · {{ liveStations ? liveCountLabel : waveRows.length + ' 条波形' }}</span>
          <button type="button" :disabled="wavePage === wavePageCount || (liveStations && livePaused)" @click="wavePage++">下一页</button>
        </div>
        <p v-if="liveStations && liveNotice" class="failure" role="status">{{ liveNotice }}</p>
        <div v-if="waveFailures.length" class="failure wave-file-errors" role="alert">
          <p>{{ waveFailures.length }} 个文件读取失败</p>
          <ul>
            <li v-for="{ row, error: message } in waveFailures" :key="row.id">
              {{ row.name }}（{{ message }}）
              <button type="button" class="link" :aria-label="`重试读取 ${row.name}`"
                :disabled="waveLoading" @click="loadWave(row.id)">重试</button>
            </li>
          </ul>
        </div>
        <div v-show="waveLoading || waveTraces.length || waveError" class="wave-panel" :aria-busy="waveLoading">
          <div ref="waveBox" class="wave-chart" role="img" aria-label="SAC 波形图，北京时间横轴" :style="{ minHeight: (waveTraces.length * 64 + 21) + 'px', visibility: !waveTraces.length || waveError ? 'hidden' : 'visible' }"></div>
          <p v-if="waveLoading && !waveTraces.length" class="wave-status" role="status">正在读取 SAC 波形…</p>
          <div v-else-if="waveError" class="wave-status" role="alert"><p>{{ waveError }}</p><button v-if="!liveStations" class="link" @click="loadWave()">重试</button></div>
        </div>
      </template>
      <div v-else-if="dialog==='project-delete'" class="interactive-form">
        <p>删除项目「{{ form.name }}」（{{ form.originalId }}）？已有 SAC 文件仍可在 SAC 文件页面查看和下载。</p>
        <p v-if="projectFormError" class="failure" role="alert">{{ projectFormError }}</p>
        <div class="project-buttons">
          <ElButton :disabled="savingProject" @click="dialog=''">取消</ElButton>
          <ElButton type="danger" :loading="savingProject" @click="deleteProject">确认删除</ElButton>
        </div>
      </div>
      <form v-else class="interactive-form" @submit.prevent="save">
        <label>项目编号<ElInput v-model="form.id" :disabled="savingProject || (!!form.originalId && !form.numberEditable)" required /></label>
        <small v-if="form.originalId && !form.numberEditable">默认采集项目编号固定</small>
        <label>项目名称<ElInput v-model="form.name" :disabled="savingProject" required /></label>
        <p v-if="projectFormError" class="failure" role="alert">{{ projectFormError }}</p>
        <ElButton class="save-button" type="primary" native-type="submit" :loading="savingProject" :disabled="!canSaveProject">{{ form.originalId ? '保存' : '创建项目' }}</ElButton>
      </form>
    </ElDialog>
  </div>
</template>

<style>
.file-panel { --file-inset: 20px; }
.file-panel :is(.archive-search, .directory-info, .file-selection, .project-file-filter) { padding-inline: var(--file-inset); }
.directory-info, .file-selection { padding-bottom: 14px; font-size: 13px; color: var(--muted); }
.file-selection { display: flex; align-items: center; flex-wrap: wrap; gap: 6px 10px; line-height: 20px; }
.directory-meta { display: none; }
.directory-path, .directory-entry { display: flex; align-items: center; gap: 8px; }
.directory-path { flex-wrap: wrap; margin-bottom: 10px; }
.directory-path button, .file-sort { border: 0; background: transparent; padding: 0; color: var(--accent); font: inherit; }
.directory-entry, .directory-path button { overflow-wrap: anywhere; white-space: normal; text-align: left; }
.directory-entry svg { width: 17px; height: 17px; flex: none; }
.directory-entry { color: var(--text); }
.directory-entry svg, .directory-entry:hover { color: var(--accent); }
.file-sort { color: inherit; }
.file-sort span { color: var(--muted); }
.file-sort:hover, th:not([aria-sort=none]) .file-sort span { color: var(--accent); }
.directory-entry:hover, .directory-path button:hover { text-decoration: underline; }
.directory-panel .file-table :is(th, td) { padding-inline: 8px; }
.directory-panel .file-table td:first-child { min-width: 152px; }
.directory-panel .file-table .file-actions-cell { position: sticky; right: 0; background: white; }
tbody tr.file-selected td { background: var(--accent-soft); }
.directory-panel .file-table th.file-actions-cell { background: var(--surface-tint); }
@media (max-width: 760px) {
  .file-panel { --file-inset: 12px; }
  .directory-panel .archive-search { display: grid; grid-template-columns: minmax(0, 1fr) auto; }
  .directory-panel .archive-search .el-input { grid-column: 1 / -1; grid-row: 2; }
  .directory-panel .file-batch-actions { grid-column: 1 / -1; }
  .directory-panel .file-table :is(table, tbody) { display: block; }
  .directory-panel .file-table tr { display: flex; align-items: stretch; }
  .directory-panel .file-table thead { display: block; overflow-x: auto; background: var(--surface-tint); }
  .directory-panel .file-table thead tr { width: max-content; }
  .directory-panel .file-table th.file-actions-cell,
  .directory-panel .file-table td:not(:first-child):not(.file-actions-cell) { display: none; }
  .directory-panel .file-table td:first-child { flex: 1; min-width: 0; white-space: normal; padding-right: 0; }
  .directory-panel .file-table td.file-actions-cell { width: auto; display: flex; align-items: center; }
  .directory-panel .directory-entry { max-width: 100%; }
  .directory-meta { display: block; margin-top: 5px; color: var(--muted); font-size: 12px; line-height: 1.65; }
}
</style>
