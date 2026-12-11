<script setup>
import { computed, defineAsyncComponent, nextTick, onBeforeUnmount, onMounted, reactive, ref, shallowRef, watch } from 'vue'
import { ArrowRight, Box, CircleCheck, Connection, Delete, Document, EditPen, FolderOpened, Grid, Link, Monitor, Plus, RefreshRight, Search, Setting, SwitchButton } from '@element-plus/icons-vue'
import ElButton from 'element-plus/es/components/button/index'
import ElInput from 'element-plus/es/components/input/index'
import ElSelect, { ElOption } from 'element-plus/es/components/select/index'
import 'element-plus/es/components/button/style/css'
import 'element-plus/es/components/dialog/style/css'
import 'element-plus/es/components/input/style/css'
import 'element-plus/es/components/select/style/css'
const ElDialog = defineAsyncComponent(() => import('element-plus/es/components/dialog/index'))

const nav = [
  ['overview', '运行总览', Grid], ['projects', '项目管理', FolderOpened], ['stations', '台站状态', Connection],
  ['files', 'SAC 文件', Document], ['storage', '系统设置', Setting],
]
const columns = {
  stations: [['station','台站编号'],['project_names','项目'],['status','状态'],['network','网络'],['station_group','台站组'],['channels','分量'],['sample_rates_hz','采样率'],['files','SAC 文件数'],['latest','最新已处理波形时间'],['seen','最后收包时间']],
  live: [['station','台站编号'],['network','网络'],['station_group','台站组'],['channels','分量'],['sample_rates_hz','采样率'],['files','SAC 文件数'],['latest','最新已处理波形时间'],['seen','最后收包时间']],
  files: [['name','文件名'],['project','项目'],['station','台站编号'],['channel','分量'],['sample_rate_hz','采样率'],['start','波形开始时间'],['points','归档总点数'],['recorded_points','有效点数'],['missing','缺失点数'],['size','大小']],
}
const initial = location.hash.slice(1)
const page = ref(nav.some(n => n[0] === initial) ? initial : 'overview')
const title = computed(() => nav.find(n => n[0] === page.value)[1])
const authorization = ref(sessionStorage.getItem('sac-auth') || '')
const usernameInput = ref('')
const passwordInput = ref('')
const error = ref('')
const refreshError = ref('')
const loginError = ref('')
const loginPending = ref(false)
const busy = ref(false)
const state = reactive({})
const filter = ref('')
const chinaDate = (daysAgo = 0) => new Date(Date.now() + 8 * 3600000 - daysAgo * 86400000).toISOString().slice(0, 10)
const fileFrom = ref(chinaDate(6))
const fileTo = ref(chinaDate())
const fileHour = ref('')
const fileHours = Array.from({ length: 24 }, (_, hour) => String(hour).padStart(2, '0'))
const fileQuery = ref({ q: '', from: fileFrom.value, to: fileTo.value, hour: fileHour.value })
const fileCursors = ref([''])
const filePageSize = ref(200)
const filePageCount = computed(() => state.files?.total == null ? null : Math.ceil(state.files.total / filePageSize.value))
let fileTotalUpdatedAt = 0
const dialog = ref('')
const dialogMounted = ref(false)
const waveRows = shallowRef([])
const waveChoices = shallowRef([])
const waveTraces = shallowRef([])
const waveBox = ref(null)
const waveNormalization = ref('station')
const waveGain = ref(1)
const waveInterval = ref(40)
const waveSampling = ref('decimate')
const waveError = ref('')
const waveLoading = ref(false)
const maxWaveRows = 4
const refreshSeconds = 20
const statusTimeoutMs = 8000
const waveChoiceIDs = computed(() => new Set(waveChoices.value.map(row => row.id)))
const effectiveIntervals = computed(() => [...new Set(waveTraces.value.map(({ trace }) =>
  Number(trace.interval_ms.toFixed(2))))].sort((a, b) => a - b))
const form = reactive({ id: '', originalId: '', name: '', numberEditable: false })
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
const projectStationPage = ref(1)
const projectStationPageSize = 25
const filteredProjectStations = computed(() => {
  const search = projectStationSearch.value.trim().toUpperCase()
  return (projectStations.value ?? []).filter(({ station, name }) =>
    station.toUpperCase().includes(search) || name.toUpperCase().includes(search))
})
const projectStationPageCount = computed(() => Math.max(1, Math.ceil(filteredProjectStations.value.length / projectStationPageSize)))
const shownProjectStations = computed(() => {
  const start = (projectStationPage.value - 1) * projectStationPageSize
  return filteredProjectStations.value.slice(start, start + projectStationPageSize)
})
const emptySettingsForm = () => ({ storage: '', archive_targets: [], archive_late_window: '', frame_cache_mib: '', mqtt_broker: '', mqtt_username: '', mqtt_password: '', topics: '' })
const settingsForm = reactive(emptySettingsForm())
const settingsStatus = reactive({
  storage: { dirty: false, saving: false, message: '', error: '' },
  mqtt: { dirty: false, saving: false, message: '', error: '' },
})
const live = ref(null)
const liveError = ref('')
const liveLoading = ref(false)
const ingestHealth = shallowRef(null)
const ingestHealthUnavailable = ref(false)
const mqtt = shallowRef(null)
const mqttUnavailable = ref(false)
const stationSearch = ref('')
const stationPage = ref(1)
const pageSizes = [100, 200, 500, 1000]
const stationPageSize = ref(200)
let waveChart, waveChartBox, chartModule, waveRequest, timer, fileTimer, liveRequest, pageRequest, mqttRequest, projectStationsRequest
let session = new AbortController()
let fileTracksToday = true

const cards = computed(() => {
  const data = state.overview || {}
  return [['接入台站', data.stations, '台', Monitor],
    ['今日归档', data.today_bytes == null ? null : size(data.today_bytes), '', Box], ['SAC 文件', data.files, '个', Document]]
})
const seenFormat = new Intl.DateTimeFormat('zh-CN', { timeZone: 'Asia/Shanghai', dateStyle: 'short', timeStyle: 'medium' })
const trend = computed(() => {
  const entries = new Map((state.overview?.trend || []).map(row => [row.day, row.bytes]))
  const days = Array.from({ length: 7 }, (_, i) => chinaDate(6 - i))
  const maximum = Math.max(1, ...entries.values())
  return days.map(day => {
    const bytes = entries.get(day) || 0
    return { day, bytes, percent: 100 * bytes / maximum }
  })
})
const stationLive = computed(() => live.value?.preview === false ? live.value : null)
const stationKey = ({ station, network, station_group }) => JSON.stringify([station, network, station_group])
const liveRows = computed(() => {
  const archived = new Map((state.stations || []).map(row => [stationKey(row), row]))
  return (live.value?.items || []).map(row => ({ ...archived.get(stationKey(row)), ...row }))
})
const stationProjectNames = computed(() => {
  const projects = new Map()
  for (const { station, project_name } of state.stationProjects?.assignments || []) {
    if (!projects.has(station)) projects.set(station, [])
    projects.get(station).push(project_name)
  }
  return projects
})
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
  const search = stationSearch.value.trim().toUpperCase()
  return [...byStation.entries()]
    .filter(([, row]) => row.station.toUpperCase().includes(search))
    .sort(([a], [b]) => a.localeCompare(b))
    .map(([, row]) => ({
      ...row,
      project_names: stationProjectNames.value.get(row.station)?.join('、') ?? state.stationProjects?.default_project_name,
    }))
})
const stationPageCount = computed(() => Math.max(1, Math.ceil(stationRows.value.length / stationPageSize.value)))
const shownStationRows = computed(() => {
  const start = (stationPage.value - 1) * stationPageSize.value
  return stationRows.value.slice(start, start + stationPageSize.value)
})
const rows = computed(() => {
  if (page.value === 'stations') return shownStationRows.value
  return state.files?.items || []
})
watch([stationSearch, stationPageSize], () => { stationPage.value = 1 })
watch(stationPageCount, count => { stationPage.value = Math.min(stationPage.value, count) })
watch(projectStationSearch, () => { projectStationPage.value = 1 })
watch(projectStationPageCount, count => { projectStationPage.value = Math.min(projectStationPage.value, count) })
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

const ingestHistory = computed(() => ingestHealth.value?.history ?? [])
const ingestLatest = computed(() => {
  const latest = ingestHealth.value?.latest
  return latest && latest.minute === ingestHealth.value.window_end_minute ? latest : {}
})
const ingestMissing = computed(() => ingestHistory.value.length > 0 && ingestLatest.value.minute == null)
const ingestAlert = computed(() => !ingestMissing.value && Boolean(ingestHealth.value?.alert))
const ingestStall = computed(() => !ingestMissing.value && Boolean(ingestHealth.value?.stall))
const ingestStations = computed(() => ingestHealth.value?.stations ?? [])
const ingestPeak = computed(() => Math.max(1, ...ingestHistory.value.map(row => Number(row.submitted) || 0)))
const ingestBar = row => `${Math.max(3, Math.round(100 * (Number(row.submitted) || 0) / ingestPeak.value))}%`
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
  if (row.queue_bytes >= queueLimit) warnings.push('写入队列积压')
  if (row.push_max_ms >= waitLimit) warnings.push('入队等待偏高')
  if (row.invalid > 0) warnings.push('解码失败')
  if (submitted > 0 && row.stale >= submitted * 0.05) warnings.push('时间越界偏多')
  if (typical > 0 && submitted >= typical * 1.5) warnings.push('提交量偏高')
  if (warnings.length) return { color: 'warning', label: warnings.join('、') }
  const color = submitted > 0 ? 'good' : 'idle'
  return { color, label: ingestLabels[color] }
}
function minuteTimeline(history) {
  const end = ingestHealth.value?.window_end_minute
  if (!history.length || end == null) return []
  const byMinute = new Map(history.map(row => [row.minute, row]))
  const count = ingestHealth.value?.window_minutes ?? 60
  return Array.from({ length: count }, (_, i) => {
    const minute = end - (count - 1 - i) * 60
    return { minute, sample: byMinute.get(minute) }
  })
}
const ingestBars = computed(() => minuteTimeline(ingestHistory.value).map(({ minute, sample }) => (
  sample ? { ...sample, ...ingestStatus(sample) } : { minute, color: 'missing', label: ingestLabels.missing }
)))
const cacheCurrent = computed(() => ingestHealth.value?.frame_cache?.current)
const cacheHistory = computed(() => ingestHealth.value?.frame_cache?.history ?? [])
const cacheMinute = computed(() => {
  const row = cacheHistory.value[0]
  const minute = Math.floor((cacheCurrent.value?.updated_at ?? 0) / 60) * 60
  return row && row.minute >= minute - 60 ? row : undefined
})
const cacheUsage = computed(() => cacheCurrent.value?.capacity_bytes
  ? Math.min(100, 100 * cacheCurrent.value.bytes / cacheCurrent.value.capacity_bytes)
  : 0)
const cacheTimeline = computed(() => minuteTimeline(cacheHistory.value))
const cacheCharts = computed(() => [
  { key: 'bytes', title: '缓存占用', ceiling: Math.max(1, cacheCurrent.value?.capacity_bytes ?? 0, ...cacheHistory.value.map(row => Math.max(row.capacity_bytes, row.bytes))), format: size },
  { key: 'span_seconds', title: '留存时长', ceiling: Math.max(60, Math.ceil(Math.max(cacheCurrent.value?.span_seconds ?? 0, ...cacheHistory.value.map(row => row.span_seconds)) / 60) * 60), format: cacheDuration },
])

const mqttIndicator = computed(() => {
  if (mqttUnavailable.value) return { text: '不可用', tone: 'neutral' }
  if (!mqtt.value) return { text: '查询中…', tone: 'neutral' }
  if (mqtt.value.subscribed) return { text: '已连接', detail: '订阅就绪', tone: 'good' }
  if (mqtt.value.connected) return { text: '已连接', detail: '订阅未就绪', tone: 'warning' }
  return { text: '未连接', tone: 'offline' }
})

function size(n) {
  if (n == null) return '—'
  const index = n > 0 ? Math.min(4, Math.floor(Math.log(n) / Math.log(1024))) : 0
  return `${(n / 1024 ** index).toFixed(index ? 1 : 0)} ${['B', 'KiB', 'MiB', 'GiB', 'TiB'][index]}`
}
const minuteFormat = new Intl.DateTimeFormat('zh-CN', { timeZone: 'Asia/Shanghai', hour: '2-digit', minute: '2-digit' })
const minuteLabel = value => minuteFormat.format(new Date(Number(value) * 1000))
const cacheUpdateFormat = new Intl.DateTimeFormat('zh-CN', { timeZone: 'Asia/Shanghai', hour: '2-digit', minute: '2-digit', second: '2-digit' })
const cacheCount = value => value == null ? '—' : value.toLocaleString('zh-CN')
function cacheDuration(value) {
  if (value == null) return '—'
  const minutes = Math.floor(value / 60)
  const seconds = value % 60
  return minutes ? `${minutes} 分 ${seconds} 秒` : `${seconds} 秒`
}

function show(value, key) {
  if (key === 'missing') return value == null || value < 0 ? '—' : value
  if (['bytes','size'].includes(key)) return size(value)
  if (key === 'seen' && !value) return '—'
  if (!value && value !== 0) return '—'
  if (['seen','latest','start'].includes(key)) {
    return seenFormat.format(new Date(typeof value === 'number' ? value * 1000 : value))
  }
  return value
}

function showCell(row, key) {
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

async function api(path, options = {}) {
  const signal = options.signal ? AbortSignal.any([session.signal, options.signal]) : session.signal
  const response = await fetch(`/api/${path}`, { ...options, signal, headers: { Authorization: authorization.value, ...options.headers } })
  signal.throwIfAborted()
  if (!response.ok) {
    const data = await response.json().catch(() => ({}))
    signal.throwIfAborted()
    const message = data.error || `请求失败 (${response.status})`
    if (response.status === 401) {
      logout()
      loginError.value = message
    }
    throw new Error(message)
  }
  return response
}
async function load(refreshLive = true, background = false, cursors = fileCursors.value) {
  if (!authorization.value) return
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
      const [overview, stations, health] = await Promise.allSettled([
        api('overview', options).then(response => response.json()),
        api('stations', options).then(response => response.json()),
        api('ingest/health', { signal: AbortSignal.any([request.signal, AbortSignal.timeout(statusTimeoutMs)]) }).then(response => response.json()),
      ])
      if (!request.signal.aborted) {
        if (overview.status === 'fulfilled') state.overview = overview.value
        if (stations.status === 'fulfilled') state.stations = stations.value
        ingestHealthUnavailable.value = health.status === 'rejected'
        ingestHealth.value = health.status === 'fulfilled' ? health.value : null
        if (overview.status === 'rejected') throw overview.reason
      }
    } else if (target === 'stations') {
      const [stations, stationProjects] = await Promise.all([
        api('stations', options).then(response => response.json()),
        api('stations/projects', options).then(response => response.json()),
      ])
      if (!request.signal.aborted) Object.assign(state, { stations, stationProjects })
    } else if (target === 'storage') {
      const [storage, settings] = await Promise.all([
        api('storage', options).then(response => response.json()),
        api('settings', options).then(response => response.json()),
      ])
      if (request.signal.aborted) return
      state.storage = storage
      state.settings = settings
      if (!settingsStatus.storage.dirty) {
        Object.assign(settingsForm, {
          storage: settings.storage,
          archive_targets: settings.archive_targets ?? [],
          archive_late_window: settings.archive_late_window,
          frame_cache_mib: settings.frame_cache_mib,
        })
      }
      if (!settingsStatus.mqtt.dirty) {
        Object.assign(settingsForm, {
          mqtt_broker: settings.mqtt_broker,
          mqtt_username: settings.mqtt_username,
          mqtt_password: '',
          topics: (settings.topics || []).join('\n'),
        })
      }
    } else {
      const refreshFileTotal = target === 'files' && (state.files?.total == null || Date.now() - fileTotalUpdatedAt >= 60_000)
      const query = target === 'files' ? `?${new URLSearchParams({
        ...fileQuery.value, limit: filePageSize.value, cursor: cursors.at(-1),
        include_total: refreshFileTotal ? '1' : '0',
      })}` : ''
      const result = await (await api(target + query, options)).json()
      if (request.signal.aborted) return
      if (target === 'files') {
        if (result.total == null) result.total = state.files?.total
        else fileTotalUpdatedAt = Date.now()
        fileCursors.value = cursors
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
    if (!authorization.value) loginError.value = err.message
  } finally {
    if (pageRequest === request) {
      pageRequest = null
      busy.value = false
    }
  }
}

async function loadLive() {
  liveRequest?.abort()
  const request = new AbortController()
  liveRequest = request
  liveLoading.value = true
  const preview = page.value === 'overview'
  try {
    const signal = AbortSignal.any([request.signal, AbortSignal.timeout(statusTimeoutMs)])
    const data = await (await api(preview ? 'stations/live?preview=1' : 'stations/live', { signal })).json()
    if (!request.signal.aborted) { live.value = { ...data, preview }; liveError.value = '' }
  } catch (err) {
    if (request.signal.aborted) return
    live.value = null
    liveError.value = err.name === 'TimeoutError' ? '读取台站在线状态超时' : err.message
    if (!authorization.value) loginError.value = err.message
  } finally {
    if (liveRequest === request) liveLoading.value = false
  }
}

async function loadMQTT() {
  if (!authorization.value || mqttRequest) return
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
  load()
  if (activeProjectId.value && !savingProjectStation.value) loadProjectStations()
}

function searchFiles() {
  if (!fileFrom.value || !fileTo.value || fileFrom.value > fileTo.value ||
      Date.parse(fileTo.value) - Date.parse(fileFrom.value) > 30 * 86_400_000) {
    error.value = '请选择有效的日期范围，单次最多 31 天。'
    return
  }
  waveChoices.value = []
  fileQuery.value = { ...fileQuery.value, q: filter.value, from: fileFrom.value, to: fileTo.value, hour: fileHour.value }
  fileTracksToday = fileFrom.value === chinaDate(6) && fileTo.value === chinaDate()
  fileCursors.value = ['']
  state.files = null
  load()
}

function nextFiles() {
  const cursor = state.files?.next_cursor
  if (cursor && !busy.value) load(false, false, [...fileCursors.value, cursor])
}

function previousFiles() {
  if (fileCursors.value.length > 1 && !busy.value) load(false, false, fileCursors.value.slice(0, -1))
}

function setPageSize(count) {
  if (page.value !== 'files') {
    stationPageSize.value = count
    return
  }
  filePageSize.value = count
  fileCursors.value = ['']
  state.files = null
  load()
}

function showProjectFiles(project) {
  fileQuery.value = { ...fileQuery.value, project }
  state.files = null
  waveChoices.value = []
  if (page.value === 'files') {
    fileCursors.value = ['']
    load()
  } else {
    navigate('files')
  }
}

function basicAuthorization(username, password) {
  const bytes = new TextEncoder().encode(`${username}:${password}`)
  let binary = ''
  for (const byte of bytes) binary += String.fromCharCode(byte)
  return `Basic ${btoa(binary)}`
}
async function startSession() {
  if (loginPending.value) return
  loginError.value = ''
  loginPending.value = true
  const candidate = basicAuthorization(usernameInput.value.trim(), passwordInput.value)
  try {
    const response = await fetch('/api/session', { headers: { Authorization: candidate } })
    if (!response.ok) {
      const data = await response.json().catch(() => ({}))
      throw new Error(data.error || `登录失败 (${response.status})`)
    }
    authorization.value = candidate
    sessionStorage.setItem('sac-auth', candidate)
    passwordInput.value = ''
    await Promise.all([load(), loadMQTT()])
  } catch (err) {
    loginError.value = err.message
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
function logout() {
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
  ingestHealthUnavailable.value = false
  for (const status of Object.values(settingsStatus)) Object.assign(status, { dirty: false, saving: false, message: '', error: '' })
  Object.assign(settingsForm, emptySettingsForm())
  savingProject.value = false
  savingProjectStation.value = false
  waveChoices.value = []
  waveRows.value = []
  fileCursors.value = ['']
  for (const key of Object.keys(state)) delete state[key]
  authorization.value = ''
  selectedProjectId.value = ''
  projectSearch.value = ''
  projectNotice.value = ''
  sessionStorage.removeItem('sac-auth')
  dialog.value = ''
}
function navigate(name) { if (name !== page.value) page.value = name }
watch(page, name => {
  cancelLoading()
  history.replaceState(null, '', `#${name}`)
  if (name === 'files') {
    fileCursors.value = ['']
    state.files = null
  }
  if (name === 'stations') stationPage.value = 1
  load()
})
async function save() {
  if (savingProject.value) return
  const requestSession = session
  const id = form.id.trim()
  projectFormError.value = ''
  if (id !== form.originalId && state.projects?.some(project => project.id === id)) {
    projectFormError.value = '项目编号已存在，请使用其他编号。'
    return
  }
  savingProject.value = true
  try {
    const body = form.originalId
      ? { name: form.name, new_id: id }
      : { name: form.name, create_only: true }
    await api(`projects/${encodeURIComponent(form.originalId || id)}`, { method: 'PUT', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body) })
    if (requestSession.signal.aborted) return
    projectNotice.value = form.originalId ? '项目已更新' : '项目已创建'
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
async function editProjectStation(station) {
  Object.assign(stationForm, { mode: station ? 'edit' : 'add', station: station?.station ?? '', name: station?.name ?? '', error: '' })
  await nextTick()
  stationEditor.value?.querySelector('input:not(:disabled)')?.focus()
}
async function saveStation() {
  const id = activeProjectId.value
  if (!id || savingProjectStation.value) return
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
function markSettingsDirty(section) {
  Object.assign(settingsStatus[section], { dirty: true, message: '', error: '' })
}
async function saveSettings(section) {
  const status = settingsStatus[section]
  if (!status.dirty || status.saving) return
  const requestSession = session
  Object.assign(status, { saving: true, message: '', error: '' })
  const values = section === 'storage' ? {
    storage: settingsForm.storage,
    archive_targets: settingsForm.archive_targets.map(target => ({ ...target, min_free_gib: Number(target.min_free_gib) || 0 })),
    archive_late_window: settingsForm.archive_late_window,
    frame_cache_mib: Number(settingsForm.frame_cache_mib),
  } : {
    mqtt_broker: settingsForm.mqtt_broker,
    mqtt_username: settingsForm.mqtt_username,
    mqtt_password: settingsForm.mqtt_password,
    topics: settingsForm.topics.split(/\r?\n/).map(topic => topic.trim()).filter(Boolean),
  }
  try {
    const result = await (await api('settings', {
      method: 'PUT',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(values),
    })).json()
    if (requestSession.signal.aborted) return
    if (section === 'mqtt') settingsForm.mqtt_password = ''
    const cacheMessage = result.frame_cache_pending ? '波形缓存容量正在更新。' : result.frame_cache_applied ? '波形缓存容量已生效。' : ''
    const restartMessage = result.restart_required ? `${cacheMessage ? '其他设置' : '设置'}在服务重启后生效。` : ''
    Object.assign(status, { dirty: false, message: `已保存。${cacheMessage}${restartMessage}` })
    if (page.value === 'storage') await load()
  } catch (err) {
    if (!requestSession.signal.aborted) status.error = err.message
  } finally {
    if (!requestSession.signal.aborted) status.saving = false
  }
}
function addArchiveTarget() {
  settingsForm.archive_targets.push({ id: '', path: '', min_free_gib: 0 })
  markSettingsDirty('storage')
}
function removeArchiveTarget(index) {
  settingsForm.archive_targets.splice(index, 1)
  markSettingsDirty('storage')
}
function openProject(row, mode = 'project') {
  Object.assign(form, { id: row?.id ?? '', originalId: row?.id ?? '', name: row?.name ?? '', numberEditable: !!row?.number_editable })
  projectFormError.value = ''
  projectNotice.value = ''
  dialog.value = mode
}
function toggleWaveChoice(row) {
  if (waveChoiceIDs.value.has(row.id)) {
    waveChoices.value = waveChoices.value.filter(choice => choice.id !== row.id)
  } else if (waveChoices.value.length < maxWaveRows) {
    waveChoices.value = [...waveChoices.value, row]
  }
}

function preview(rows) {
  waveRows.value = rows
  dialog.value = 'wave'
  loadWave()
}

async function loadWave() {
  waveRequest?.abort()
  const request = new AbortController()
  waveRequest = request
  waveLoading.value = true
  waveError.value = ''
  waveTraces.value = []
  const query = new URLSearchParams({ interval_ms: waveInterval.value, sampling: waveSampling.value })
  try {
    const traces = []
    for (const row of waveRows.value) {
      const data = await (await api(`files/${row.id}/waveform?${query}`, { signal: request.signal })).json()
      traces.push({ ...data, row })
    }
    if (!request.signal.aborted) waveTraces.value = traces
  } catch (err) {
    if (!request.signal.aborted) waveError.value = err.message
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
    waveChart.draw(waveTraces.value, waveNormalization.value, waveGain.value)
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
  waveRequest?.abort()
  waveTraces.value = []
  disposeWaveChart()
})
watch([waveInterval, waveSampling], () => {
  if (dialog.value === 'wave') loadWave()
})
watch([waveTraces, waveNormalization, waveGain], drawWave, { flush: 'post' })
async function download(row) {
  const requestSession = session
  try {
    const file = await (await api(`files/${row.id}/download`)).blob()
    if (requestSession.signal.aborted) return
    const url = URL.createObjectURL(file)
    const link = document.createElement('a'); link.href=url; link.download=row.name; link.click(); setTimeout(() => URL.revokeObjectURL(url), 30_000)
  } catch (err) { if (!requestSession.signal.aborted && page.value === 'files') error.value = err.message }
}
const resize = () => { if (waveChart) drawWave() }
onMounted(() => {
  if (authorization.value) refreshPage()
  timer = setInterval(() => {
    if (!authorization.value) return
    loadMQTT()
    if ((page.value === 'overview' || page.value === 'stations') && !liveLoading.value) loadLive()
    if (page.value !== 'files' && !busy.value && !pageRequest) load(false, true)
  }, refreshSeconds * 1000)
  fileTimer = setInterval(() => {
    if (!authorization.value || page.value !== 'files' || busy.value || pageRequest) return
    if (fileTracksToday && fileCursors.value.length === 1 && fileQuery.value.to !== chinaDate()) {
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
    <form class="login-box" aria-labelledby="login-heading" @submit.prevent="startSession">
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
      </div>
      <p v-if="loginError" class="failure" role="alert">{{ loginError }}</p>
      <ElButton class="login-submit" type="primary" native-type="submit" :loading="loginPending">登录</ElButton>
    </form>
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
        <button class="refresh" @click="refreshPage" :disabled="busy || liveLoading"><RefreshRight aria-hidden="true" />{{ busy || liveLoading ? '刷新中…' : '刷新' }}</button>
      </header>
      <section class="page">
        <div class="page-title"><h1>{{ title }}</h1><ElButton v-if="page==='projects'" :icon="Plus" type="primary" @click="openProject(null)">新增项目</ElButton></div>
        <div class="failure" role="alert" v-if="error || refreshError">{{ error || refreshError }}</div>
        <template v-if="page === 'overview'">
          <p v-if="ingestAlert" class="failure ingest-banner" role="alert">
            采集告警：上一分钟丢弃 {{ ingestLatest.dropped ?? 0 }} 条报文（队列满/写入失败），请查看下方「采集健康」。
          </p>
          <div class="cards overview-cards">
            <article class="online-card">
              <button class="online-metric" @click="navigate('stations')">
                <span class="metric-label"><CircleCheck class="metric-icon" aria-hidden="true" />在线台站</span>
                <span class="metric-value">{{ live?.online ?? '—' }} <small>台</small></span>
              </button>
            </article>
            <article>
              <div class="metric-label"><Link class="metric-icon" aria-hidden="true" />MQTT 运行状态</div>
              <div class="metric-value mqtt-metric" role="status">
                {{ mqttIndicator.text }} <small v-if="mqttIndicator.detail">{{ mqttIndicator.detail }}</small>
              </div>
            </article>
            <article v-for="[label,value,unit,icon] in cards" :key="label">
              <div class="metric-label"><component :is="icon" class="metric-icon" aria-hidden="true" />{{ label }}</div>
              <div class="metric-value">{{ value ?? '—' }} <small>{{ unit }}</small></div>
            </article>
          </div>
          <article class="panel ingest-panel" :class="{ 'ingest-alert': ingestAlert }" aria-labelledby="ingest-health-title">
            <div class="panel-heading">
              <h2 id="ingest-health-title">采集健康 <span class="config-path">每分钟统计 · 最近 {{ ingestHealth?.window_minutes ?? 60 }} 分钟</span></h2>
              <span class="badge" :class="ingestAlert ? 'offline' : ingestStall || ingestMissing || ingestHealthUnavailable ? 'warning' : ingestLatest.submitted ? 'good' : 'neutral'" role="status">
                {{ ingestHealthUnavailable ? '统计暂不可用' : ingestAlert ? '告警：正在丢弃数据' : ingestStall ? '注意：归档落后' : ingestMissing ? '统计缺失' : ingestLatest.submitted ? '正常' : ingestLatest.minute != null ? '无提交' : '等待统计' }}
              </span>
            </div>
            <div class="settings-runtime ingest-metrics">
              <div>
                <div class="metric-label">每分钟提交 / 写入</div>
                <p>{{ ingestLatest.submitted ?? '—' }} / {{ ingestLatest.written ?? '—' }}</p>
              </div>
              <div>
                <div class="metric-label">丢弃报文</div>
                <p :class="{ danger: ingestAlert }">{{ ingestLatest.dropped ?? '—' }}</p>
              </div>
              <div>
                <div class="metric-label">写入队列积压</div>
                <p>{{ size(ingestLatest.queue_bytes) }}</p>
              </div>
              <div>
                <div class="metric-label">入队等待（最大）</div>
                <p :class="{ danger: ingestStall }">{{ ingestLatest.push_max_ms == null ? '—' : `${ingestLatest.push_max_ms} ms` }}</p>
              </div>
              <div>
                <div class="metric-label">解码失败 / 时间越界</div>
                <p>{{ ingestLatest.invalid ?? '—' }} / {{ ingestLatest.stale ?? '—' }}</p>
              </div>
            </div>
            <template v-if="ingestBars.length">
              <div class="ingest-chart" role="img" aria-label="每分钟提交量趋势，颜色对应采集状态">
                <span v-for="row in ingestBars" :key="row.minute"
                  :class="row.color"
                  :style="{ height: row.color === 'missing' ? '100%' : ingestBar(row) }"
                  :title="`${minuteLabel(row.minute)} · ${row.label}${row.color === 'missing' ? '' : ` · 提交 ${row.submitted} · 写入 ${row.written} · 丢弃 ${row.dropped} · 入队 ${row.push_max_ms ?? 0} ms`}`"></span>
              </div>
              <ul class="ingest-legend" aria-label="采集状态图例">
                <li v-for="(label, color) in ingestLabels" :key="color"><i :class="color" aria-hidden="true"></i>{{ label }}</li>
              </ul>
            </template>
            <p v-else class="panel-empty" role="status">{{ ingestHealthUnavailable ? '暂时无法读取采集统计' : '等待采集统计写入…' }}</p>
            <section class="cache-health" aria-labelledby="cache-health-title">
              <div class="cache-health-heading">
                <h3 id="cache-health-title">波形缓存</h3>
                <span v-if="cacheCurrent" class="config-path">北京时间 {{ cacheUpdateFormat.format(cacheCurrent.updated_at * 1000) }} 更新</span>
              </div>
              <template v-if="cacheCurrent">
                <dl class="cache-metrics">
                  <div>
                    <dt class="cache-usage-label">当前占用 <span>{{ cacheUsage.toFixed(1) }}%</span></dt>
                    <dd>{{ size(cacheCurrent.bytes) }} <small>/ {{ size(cacheCurrent.capacity_bytes) }}</small></dd>
                    <progress :value="cacheUsage" max="100" :aria-label="`波形缓存占用 ${cacheUsage.toFixed(1)}%`"></progress>
                    <small v-if="cacheCurrent.bytes > cacheCurrent.capacity_bytes">正在清除最早的缓存</small>
                  </div>
                  <div>
                    <dt>实际留存</dt>
                    <dd>{{ cacheDuration(cacheCurrent.span_seconds) }}</dd>
                  </div>
                  <div>
                    <dt>缓存报文</dt>
                    <dd>{{ cacheCount(cacheCurrent.packets) }} <small>条</small></dd>
                    <small v-if="cacheMinute">最近一分钟清理 {{ cacheCount(cacheMinute.evicted) }} 条</small>
                  </div>
                  <div>
                    <dt>数据回补</dt>
                    <dd>{{ cacheCount(cacheMinute?.replayed_windows) }} <small>个区间</small></dd>
                    <small v-if="cacheMinute">已巡检 {{ cacheCount(cacheMinute.checked_windows) }} 个区间</small>
                  </div>
                </dl>
              </template>
              <p v-else class="cache-empty" role="status">{{ ingestHealthUnavailable ? '暂时无法读取波形缓存状态' : '等待波形缓存数据…' }}</p>
              <div v-if="cacheTimeline.length" class="cache-trends">
                <figure v-for="chart in cacheCharts" :key="chart.key" class="cache-trend" :class="`cache-trend-${chart.key}`">
                  <figcaption>{{ chart.title }}趋势 <span>刻度 {{ chart.format(chart.ceiling) }}</span></figcaption>
                  <div class="cache-bars" role="img" :aria-label="`最近 ${cacheTimeline.length} 分钟${chart.title}趋势，当前 ${chart.format(cacheCurrent?.[chart.key] ?? cacheMinute?.[chart.key])}`">
                    <span v-for="{ minute, sample } in cacheTimeline" :key="minute"
                      :class="{ 'missing': !sample }"
                      :style="{ '--cache-bar-height': sample ? `${100 * sample[chart.key] / chart.ceiling}%` : '0%' }"
                      :title="`${minuteLabel(minute)} · ${sample ? chart.format(sample[chart.key]) : '统计缺失'}`"></span>
                  </div>
                  <div class="cache-trend-axis">
                    <span>{{ minuteLabel(cacheTimeline[0].minute) }}</span>
                    <span>{{ minuteLabel(cacheTimeline.at(-1).minute) }}</span>
                  </div>
                </figure>
              </div>
              <p v-else-if="cacheCurrent" class="cache-empty" role="status">等待首分钟趋势数据…</p>
            </section>
            <section v-if="ingestStations.length" class="table-panel ingest-stations" aria-labelledby="ingest-stations-title">
              <div class="panel-heading">
                <h3 id="ingest-stations-title">丢帧台站</h3>
                <span class="config-path">最近 10 分钟 · 详情为最近一次丢弃原因</span>
              </div>
              <div class="table-scroll"><table>
                <thead><tr><th scope="col">台站</th><th scope="col">时间越界</th><th scope="col">格式错误</th><th scope="col">详情</th></tr></thead>
                <tbody><tr v-for="row in ingestStations" :key="row.station">
                  <td>{{ row.station }}</td><td>{{ row.stale }}</td><td>{{ row.invalid }}</td>
                  <td class="detail-cell" :title="row.detail">{{ row.detail || '—' }}</td>
                </tr></tbody>
              </table></div>
            </section>
          </article>
        </template>
        <template v-if="page === 'overview'">
          <article class="panel table-panel">
            <div class="panel-heading station-heading">
              <h2>在线台站 <span class="badge good" v-if="live">{{ live.online }} 台</span></h2>
            </div>
            <p v-if="live" class="online-window">最近 {{ live.window_seconds }} 秒收到波形包 · 每 {{ refreshSeconds }} 秒刷新</p>
            <div class="table-scroll live-table">
              <table>
                <thead><tr><th v-for="[key,label] in columns.live" :key="key" scope="col">{{ label }}</th></tr></thead>
                <tbody>
                  <tr v-for="row in liveRows" :key="stationKey(row)">
                    <td v-for="[key] in columns.live" :key="key">{{ showCell(row, key) }}</td>
                  </tr>
                  <tr v-if="!liveRows.length">
                    <td :colspan="columns.live.length" class="empty" role="status">{{ liveError || (liveLoading ? '正在读取在线台站…' : '当前没有在线台站') }}</td>
                  </tr>
                </tbody>
              </table>
            </div>
          </article>
        </template>
        <article v-if="page === 'overview'" class="panel">
          <div class="panel-heading"><h2>最近 7 天数据采集量</h2></div>
          <p v-if="state.overview?.deferred_raw" role="status">有 {{ state.overview.deferred_raw }} 个 RAW 波形包待配置排列方式，已保存到 SQLite。</p>
          <ul v-if="state.overview?.archive_updated" class="archive-trend" aria-label="最近七天归档数据量">
            <li v-for="{ day, bytes, percent } in trend" :key="day">
              <time :datetime="day">{{ day.slice(5) }}</time>
              <span class="trend-track"><span :style="{ width: percent + '%' }"></span></span>
              <span>{{ size(bytes) }}</span>
            </li>
          </ul>
          <p v-else class="panel-empty" role="status">{{ refreshError ? '归档统计暂不可用' : '等待归档统计更新…' }}</p>
          <p v-if="state.overview?.archive_updated" class="online-window">统计更新于 {{ show(state.overview.archive_updated, 'latest') }}</p>
        </article>
        <template v-else-if="page === 'storage'">
          <div class="settings-grid">
            <article class="panel settings-storage" aria-labelledby="settings-storage-title">
              <div class="panel-heading"><h2 id="settings-storage-title">存储</h2></div>
              <div class="settings-runtime">
                <div>
                  <div class="metric-label">运行中本地缓冲</div>
                  <p>{{ state.storage?.path || '—' }}</p>
                  <span v-if="state.storage" class="badge" :class="state.storage.accessible ? 'good' : 'offline'">{{ state.storage.accessible ? '可访问' : '不可访问' }}</span>
                  <p v-if="state.storage?.capacity">可用 {{ size(state.storage.available) }} / {{ size(state.storage.capacity) }}</p>
                  <span v-if="state.storage?.capacity && state.storage.available < state.storage.capacity / 10" class="badge warning" role="status">本地缓冲空间低于 10%</span>
                </div>
                <div>
                  <div class="metric-label">SAC 归档</div>
                  <p>{{ state.storage?.files ?? '—' }} 个文件</p>
                  <p>{{ size(state.storage?.indexed_bytes) }} 已索引</p>
                </div>
              </div>
              <section v-if="state.storage?.archive_targets?.length" class="table-panel settings-target-status" aria-labelledby="settings-target-status-title">
                <div class="panel-heading settings-heading">
                  <h3 id="settings-target-status-title">归档位置运行状态</h3>
                  <span class="config-path">迟到补写窗口 {{ state.storage.archive_late_window }}</span>
                </div>
                <div class="table-scroll"><table>
                  <thead><tr><th scope="col">位置</th><th scope="col">状态</th><th scope="col">可用空间</th><th scope="col">待转存</th><th scope="col">已转存</th></tr></thead>
                  <tbody><tr v-for="target in state.storage.archive_targets" :key="target.id">
                    <td><strong>{{ target.id }}</strong><div class="config-path">{{ target.path }}</div></td>
                    <td><span class="badge" :class="target.error ? 'offline' : target.checked ? 'good' : ''">{{ target.error ? '转存暂停' : target.checked ? '可用' : '检测中' }}</span>
                      <div v-if="target.error" class="config-path archive-target-error">{{ target.error }}</div></td>
                    <td>{{ size(target.checked && target.capacity ? target.available : null) }}</td>
                    <td>{{ target.counts_ready ? `${target.pending_files} 个 · ${size(target.pending_bytes)}` : '—' }}</td>
                    <td>{{ target.counts_ready ? `${target.archived_files} 个` : '—' }}</td>
                  </tr></tbody>
                </table></div>
              </section>
              <form class="interactive-form settings-form" @submit.prevent="saveSettings('storage')">
                <fieldset class="settings-edit-fields" :disabled="settingsStatus.storage.saving">
                  <label>本地缓冲路径<ElInput v-model="settingsForm.storage" aria-label="本地缓冲路径" @input="markSettingsDirty('storage')" /></label>
                  <label>波形缓存容量（MiB）<ElInput v-model="settingsForm.frame_cache_mib" aria-label="波形缓存容量（MiB）" type="number" min="1" step="1" required @input="markSettingsDirty('storage')" /></label>
                  <fieldset class="archive-target-settings">
                    <legend>归档位置</legend>
                    <p class="settings-note">添加服务器可访问的本地目录或 NAS 路径。超过迟到补写窗口后，封存的 MQTT SAC 才会转存。移除位置会停止向该路径转存，已有记录仍从原路径读取。</p>
                    <label>迟到补写窗口<ElInput v-model="settingsForm.archive_late_window" aria-label="迟到补写窗口" placeholder="例如 24h" @input="markSettingsDirty('storage')" /></label>
                    <p class="settings-note">超过窗口的迟到报文将不再补写。请按允许的补传时长设置。</p>
                    <div v-for="(target, index) in settingsForm.archive_targets" :key="index" class="archive-target-fields">
                      <label>位置编号<ElInput v-model="target.id" :aria-label="`位置 ${index + 1} 编号`" placeholder="nas-1" @input="markSettingsDirty('storage')" /></label>
                      <label>路径<ElInput v-model="target.path" :aria-label="`位置 ${index + 1} 路径`" placeholder="服务器上的绝对路径" @input="markSettingsDirty('storage')" /></label>
                      <label>最低剩余 GiB<ElInput v-model.number="target.min_free_gib" :aria-label="`位置 ${index + 1} 最低剩余空间`" type="number" min="0" step="1" @input="markSettingsDirty('storage')" /></label>
                      <ElButton native-type="button" @click="removeArchiveTarget(index)">移除</ElButton>
                    </div>
                    <ElButton native-type="button" :disabled="!state.settings || settingsForm.archive_targets.length >= 32" @click="addArchiveTarget">添加归档位置</ElButton>
                  </fieldset>
                </fieldset>
                <div class="settings-actions">
                  <p v-if="settingsStatus.storage.error" class="failure" role="alert">{{ settingsStatus.storage.error }}</p>
                  <p v-else-if="settingsStatus.storage.message" class="success-note" role="status">{{ settingsStatus.storage.message }}</p>
                  <ElButton type="primary" native-type="submit" :loading="settingsStatus.storage.saving" :disabled="!state.settings || !settingsStatus.storage.dirty">保存存储设置</ElButton>
                </div>
              </form>
            </article>

            <article class="panel" aria-labelledby="settings-mqtt-title">
              <div class="panel-heading"><h2 id="settings-mqtt-title">MQTT</h2></div>
              <div class="settings-runtime">
                <div>
                  <div class="metric-label">运行中 Broker</div>
                  <p>{{ state.storage?.mqtt_broker || '—' }}</p>
                  <span class="badge" :class="mqttIndicator.tone" role="status">
                    {{ mqttIndicator.detail ? `${mqttIndicator.text} · ${mqttIndicator.detail}` : mqttIndicator.text }}
                  </span>
                </div>
              </div>
              <form class="interactive-form settings-form" @submit.prevent="saveSettings('mqtt')">
                <fieldset class="settings-edit-fields" :disabled="settingsStatus.mqtt.saving">
                  <label>MQTT Broker<ElInput v-model="settingsForm.mqtt_broker" aria-label="MQTT Broker" placeholder="tcp://192.168.1.119:1885" @input="markSettingsDirty('mqtt')" /></label>
                  <label>MQTT 用户名<ElInput v-model="settingsForm.mqtt_username" aria-label="MQTT 用户名" autocomplete="username" @input="markSettingsDirty('mqtt')" /></label>
                  <label>MQTT 密码<ElInput v-model="settingsForm.mqtt_password" aria-label="MQTT 密码" type="password" show-password autocomplete="new-password" placeholder="留空使用已保存的密码" @input="markSettingsDirty('mqtt')" /></label>
                  <label>MQTT 主题过滤器（每行一个）<textarea v-model="settingsForm.topics" rows="4" aria-label="MQTT 主题过滤器" @input="markSettingsDirty('mqtt')"></textarea></label>
                </fieldset>
                <div class="settings-actions">
                  <p v-if="settingsStatus.mqtt.error" class="failure" role="alert">{{ settingsStatus.mqtt.error }}</p>
                  <p v-else-if="settingsStatus.mqtt.message" class="success-note" role="status">{{ settingsStatus.mqtt.message }}</p>
                  <ElButton type="primary" native-type="submit" :loading="settingsStatus.mqtt.saving" :disabled="!state.settings || !settingsStatus.mqtt.dirty">保存 MQTT 设置</ElButton>
                </div>
              </form>
            </article>

            <article class="panel" aria-labelledby="settings-db-title">
              <div class="panel-heading"><h2 id="settings-db-title">数据库与封存</h2></div>
              <div class="settings-runtime">
                <div>
                  <div class="metric-label">SQLite 占用</div>
                  <p>{{ size(state.storage?.database_bytes) }}</p>
                  <p v-if="state.storage?.database_capacity">可用 {{ size(state.storage.database_available) }} / {{ size(state.storage.database_capacity) }}</p>
                  <span v-if="state.storage?.database_low_space" class="badge warning" role="alert">本地磁盘可用空间低于 10%</span>
                </div>
                <div>
                  <div class="metric-label">到期待封存</div>
                  <p>{{ state.storage?.pending_archives ?? '—' }} 路小时波形</p>
                  <p v-if="state.storage?.oldest_pending_hour">最早 {{ show(state.storage.oldest_pending_hour, 'seen') }}</p>
                </div>
              </div>
            </article>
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
                  <div><dt><Connection aria-hidden="true" />台站</dt><dd>{{ projectStations?.length.toLocaleString('zh-CN') ?? '—' }}</dd></div>
                  <div><dt><Document aria-hidden="true" />SAC 文件</dt><dd>{{ activeProject.files.toLocaleString('zh-CN') }}</dd></div>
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
                    <ElButton type="primary" native-type="submit" :loading="savingProjectStation" :disabled="!stationForm.station.trim() || !stationForm.name.trim()">保存台站</ElButton>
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

              <footer class="project-detail-footer">
                <details class="project-import">
                  <summary>外部 SAC 导入</summary>
                  <p>将外部 SAC 放入归档目录下的 <code>_import</code>，系统会按文件头中的台站编号归入登记的项目。</p>
                </details>
                <button v-if="activeProject.number_editable" class="link project-delete" @click="openProject(activeProject, 'project-delete')"><Delete aria-hidden="true" />删除项目</button>
              </footer>
            </div>
            <div v-else class="project-detail-empty">
              <FolderOpened aria-hidden="true" />
              <p>{{ busy ? '正在读取项目…' : refreshError ? '项目详情暂不可用' : '新建项目后可登记台站并查看 SAC 文件' }}</p>
            </div>
          </div>
        </template>
        <article v-else class="panel table-panel">
          <template v-if="page === 'stations'">
            <div class="panel-heading station-heading">
              <h2>台站列表 <span v-if="stationLive" class="badge good">在线 {{ stationLive.online }} 台</span></h2>
              <ElInput v-model="stationSearch" class="station-search" aria-label="搜索台站" placeholder="按台站编号搜索" clearable />
            </div>
            <p v-if="liveError" class="online-window" role="status">台站在线状态暂不可用</p>
            <p v-else-if="stationLive" class="online-window">最近 {{ stationLive.window_seconds }} 秒收到波形包为在线 · 每 {{ refreshSeconds }} 秒刷新</p>
          </template>
          <form v-if="page==='files'" class="panel-heading search archive-search" @submit.prevent="searchFiles">
            <label>起始日期 <input v-model="fileFrom" type="date" required /></label>
            <label>结束日期 <input v-model="fileTo" type="date" required /></label>
            <label>小时（北京时间）
              <select v-model="fileHour">
                <option value="">全部小时</option>
                <option v-for="hour in fileHours" :key="hour" :value="hour">{{ hour }}:00–{{ hour }}:59</option>
              </select>
            </label>
            <ElInput v-model="filter" aria-label="搜索文件" placeholder="按文件名或台站搜索" clearable />
            <ElButton type="primary" native-type="submit" :disabled="busy">搜索</ElButton>
            <ElButton native-type="button" :disabled="waveChoices.length < 2" @click="preview(waveChoices)">对比波形<span v-if="waveChoices.length">（{{ waveChoices.length }}/{{ maxWaveRows }}）</span></ElButton>
          </form>
          <div v-if="page === 'files' && fileQuery.project" class="project-file-filter">
            <span class="badge">项目 {{ fileQuery.project }}</span>
            <button class="link" @click="showProjectFiles('')">查看全部项目</button>
          </div>
          <div class="table-scroll"><table><thead><tr><th v-for="[key,label] in columns[page]" :key="key" scope="col">{{ label }}</th><th v-if="page === 'files'" scope="col">操作</th></tr></thead>
          <tbody><tr v-for="(row,i) in rows" :key="page === 'stations' ? stationKey(row) : row.id ?? i">
          <td v-for="[key] in columns[page]" :key="key">
            <span v-if="key === 'status' && row.status" class="badge" :class="{ good: row.status === 'online' }">{{ row.status === 'online' ? '在线' : '离线' }}</span>
            <template v-else>{{ showCell(row,key) }}</template>
          </td>
          <td v-if="page==='files'"><div class="actions"><input class="wave-choice" type="checkbox" :aria-label="`选择 ${row.name} 对比波形`" :checked="waveChoiceIDs.has(row.id)" :disabled="!waveChoiceIDs.has(row.id) && waveChoices.length >= maxWaveRows" @change="toggleWaveChoice(row)" /><button class="link" @click="preview([row])">波形</button><button class="link" @click="download(row)">下载</button></div></td>
          </tr><tr v-if="!rows.length"><td :colspan="columns[page].length + (page === 'stations' ? 0 : 1)" class="empty">{{ busy ? '加载中…' : '暂无记录' }}</td></tr></tbody></table></div>
          <footer v-if="page === 'files' || page === 'stations'" class="pagination">
            <div class="page-size">
              <span>每页显示</span>
              <ElSelect :model-value="page === 'files' ? filePageSize : stationPageSize" class="page-size-select" size="small"
                :aria-label="page === 'files' ? '每页显示文件数' : '每页显示台站数'"
                placement="top-start" :fallback-placements="['top-end']" @update:model-value="setPageSize">
                <ElOption v-for="count in pageSizes" :key="count" :value="count" :label="`${count} ${page === 'files' ? '个' : '台'}`" />
              </ElSelect>
            </div>
            <template v-if="page === 'files'">
              <span v-if="filePageCount === 0">共 0 页</span>
              <span v-else>第 {{ fileCursors.length }} / {{ filePageCount ?? '—' }} 页</span>
              <ElButton :disabled="busy || fileCursors.length === 1" @click="previousFiles">上一页</ElButton>
              <ElButton :disabled="busy || !state.files?.next_cursor" @click="nextFiles">下一页</ElButton>
            </template>
            <template v-else>
              <span>第 {{ stationPage }} / {{ stationPageCount }} 页</span>
              <ElButton :disabled="stationPage === 1" @click="stationPage--">上一页</ElButton>
              <ElButton :disabled="stationPage === stationPageCount" @click="stationPage++">下一页</ElButton>
            </template>
          </footer>
        </article>
      </section>
    </main>
    <ElDialog v-if="dialogMounted" class="console-dialog" :class="{ 'wave-dialog': dialog === 'wave' }"
      :model-value="!!dialog" :title="dialog==='wave'?'SAC 波形（北京时间）':dialog==='project-delete'?'删除项目':form.originalId?'编辑项目':'新增项目'"
      :width="dialog==='wave'?'min(96vw, 1500px)':'min(480px, 94vw)'" :align-center="dialog === 'wave'" append-to-body
      :show-close="!savingProject" :close-on-click-modal="!savingProject" :close-on-press-escape="!savingProject"
      @update:model-value="value => { if (!value && !savingProject) dialog = '' }" @opened="drawWave">
      <template v-if="dialog==='wave'">
        <div class="wave-controls">
          <div class="wave-control-group" role="group" aria-label="归一化">
            <button type="button" :aria-pressed="waveNormalization==='station'" @click="waveNormalization='station'">单台归一化</button>
            <button type="button" :aria-pressed="waveNormalization==='global'" @click="waveNormalization='global'">全局归一化</button>
          </div>
          <div class="wave-control-group" role="group" aria-label="幅值倍数">
            <span>幅值倍数</span><button type="button" aria-label="减小幅值倍数" :disabled="waveGain<=0.25" @click="waveGain-=0.25">−</button><output aria-live="polite">{{ waveGain }}</output><button type="button" aria-label="增大幅值倍数" :disabled="waveGain>=8" @click="waveGain+=0.25">+</button>
          </div>
          <label>降采样间隔（毫秒） <select v-model.number="waveInterval"><option v-for="interval in [40, 80, 160, 320, 640, 1000]" :key="interval" :value="interval">{{ interval }}</option></select></label>
          <label>降采样方式 <select v-model="waveSampling"><option value="decimate">抽取法降采样</option><option value="extrema">峰值保留</option></select></label>
          <span v-if="effectiveIntervals.some(interval => Math.abs(interval - waveInterval) > 0.05)" class="wave-interval">实际间隔 {{ effectiveIntervals.join(' / ') }} ms</span>
        </div>
        <div class="wave-panel" :aria-busy="waveLoading">
          <div ref="waveBox" class="wave-chart" role="img" aria-label="SAC 波形图，北京时间横轴" :style="{ visibility: waveLoading || waveError ? 'hidden' : 'visible' }"></div>
          <p v-if="waveLoading" class="wave-status" role="status">正在读取 SAC 波形…</p>
          <div v-else-if="waveError" class="wave-status" role="alert"><p>{{ waveError }}</p><button class="link" @click="loadWave">重试</button></div>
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
        <ElButton type="primary" native-type="submit" :loading="savingProject" :disabled="!form.id.trim() || !form.name.trim()">{{ form.originalId ? '保存' : '创建项目' }}</ElButton>
      </form>
    </ElDialog>
  </div>
</template>
