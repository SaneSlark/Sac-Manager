<script setup>
import { computed, defineAsyncComponent, nextTick, onBeforeUnmount, onMounted, reactive, ref, shallowRef, watch } from 'vue'
import { Box, CircleCheck, Connection, Document, FolderOpened, Grid, Link, Monitor, Plus, RefreshRight, Setting, SwitchButton } from '@element-plus/icons-vue'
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
const loginError = ref('')
const loginPending = ref(false)
const busy = ref(false)
const state = reactive({})
const filter = ref('')
const chinaDate = (daysAgo = 0) => new Date(Date.now() + 8 * 3600000 - daysAgo * 86400000).toISOString().slice(0, 10)
const fileFrom = ref(chinaDate(6))
const fileTo = ref(chinaDate())
const fileQuery = ref({ q: '', from: fileFrom.value, to: fileTo.value })
const fileCursors = ref([''])
const filePageSize = ref(200)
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
const refreshSeconds = 30
const waveChoiceIDs = computed(() => new Set(waveChoices.value.map(row => row.id)))
const effectiveIntervals = computed(() => [...new Set(waveTraces.value.map(({ trace }) =>
  Number(trace.interval_ms.toFixed(2))))].sort((a, b) => a - b))
const form = reactive({ id: '', name: '', editing: false })
const projectFormError = ref('')
const savingProject = ref(false)
const selectedProjectId = ref('')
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
const settingsForm = reactive({ storage: '', archive_targets: [], archive_late_window: '', mqtt_broker: '', mqtt_username: '', mqtt_password: '', topics: '' })
const settingsStatus = reactive({
  storage: { dirty: false, saving: false, message: '', error: '' },
  mqtt: { dirty: false, saving: false, message: '', error: '' },
})
const live = ref(null)
const liveError = ref('')
const liveLoading = ref(false)
const ingestHealth = shallowRef(null)
const mqtt = shallowRef(null)
const mqttUnavailable = ref(false)
const stationSearch = ref('')
const stationPage = ref(1)
const pageSizes = [100, 200, 500, 1000]
const stationPageSize = ref(200)
let waveChart, waveChartBox, chartModule, waveRequest, timer, fileTimer, liveRequest, pageRequest, mqttRequest, projectStationsRequest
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

const ingestLatest = computed(() => ingestHealth.value?.latest ?? {})
const ingestAlert = computed(() => Boolean(ingestHealth.value?.alert))
const ingestStall = computed(() => Boolean(ingestHealth.value?.stall))
const ingestHistory = computed(() => (ingestHealth.value?.history ?? []).slice(0, 60).reverse())
const ingestStations = computed(() => ingestHealth.value?.stations ?? [])
const ingestPeak = computed(() => Math.max(1, ...ingestHistory.value.map(row => Number(row.submitted) || 0)))
const ingestBar = row => `${Math.max(3, Math.round(100 * (Number(row.submitted) || 0) / ingestPeak.value))}%`
const ingestDanger = row => (Number(row.dropped) || 0) > 0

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
const minuteLabel = value => new Date(Number(value) * 1000).toLocaleTimeString('zh-CN', { hour: '2-digit', minute: '2-digit' })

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
  const response = await fetch(`/api/${path}`, { ...options, headers: { Authorization: authorization.value, ...options.headers } })
  if (!response.ok) {
    const data = await response.json().catch(() => ({}))
    if (response.status === 401) { authorization.value = ''; sessionStorage.removeItem('sac-auth') }
    throw new Error(data.error || `请求失败 (${response.status})`)
  }
  return response
}
async function load(refreshLive = true, background = false) {
  if (!authorization.value) return
  const target = page.value
  if (refreshLive && (target === 'overview' || target === 'stations')) loadLive()
  pageRequest?.abort()
  const request = new AbortController()
  pageRequest = request
  const options = { signal: request.signal }
  if (!background) busy.value = true
  try {
    if (target === 'overview') {
      const [overview, stations, health] = await Promise.all([
        api('overview', options).then(response => response.json()),
        api('stations', options).then(response => response.json()).catch(() => null),
        api('ingest/health', options).then(response => response.json()).catch(() => null),
      ])
      if (!request.signal.aborted) {
        state.overview = overview
        if (stations) state.stations = stations
        if (health) ingestHealth.value = health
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
      const query = target === 'files' ? `?${new URLSearchParams({
        ...fileQuery.value, limit: filePageSize.value, cursor: fileCursors.value.at(-1),
      })}` : ''
      state[target] = await (await api(target + query, options)).json()
    }
    if (pageRequest === request) error.value = ''
  } catch (err) {
    if (request.signal.aborted) return
    error.value = target === 'overview' && authorization.value ? '归档统计暂时无法读取，请稍后刷新。' : err.message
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
    const data = await (await api(preview ? 'stations/live?preview=1' : 'stations/live', { signal: request.signal })).json()
    if (!request.signal.aborted) { live.value = { ...data, preview }; liveError.value = '' }
  } catch (err) {
    if (request.signal.aborted) return
    live.value = null
    liveError.value = err.message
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
  waveChoices.value = []
  fileQuery.value = { ...fileQuery.value, q: filter.value, from: fileFrom.value, to: fileTo.value }
  fileTracksToday = fileFrom.value === chinaDate(6) && fileTo.value === chinaDate()
  fileCursors.value = ['']
  load()
}

function nextFiles() {
  const cursor = state.files?.next_cursor
  if (cursor) { fileCursors.value.push(cursor); load() }
}

function previousFiles() {
  if (fileCursors.value.length > 1) { fileCursors.value.pop(); load() }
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
}
function logout() {
  cancelLoading()
  mqttRequest?.abort()
  mqttRequest = null
  mqtt.value = null
  mqttUnavailable.value = false
  live.value = null
  waveChoices.value = []
  for (const key of Object.keys(state)) delete state[key]
  authorization.value = ''
  sessionStorage.removeItem('sac-auth')
  dialog.value = ''
}
function navigate(name) { if (name !== page.value) page.value = name }
watch(page, name => {
  cancelLoading()
  history.replaceState(null, '', `#${name}`)
  fileCursors.value = ['']
  if (name === 'stations') stationPage.value = 1
  load()
})
async function save() {
  const id = form.id.trim()
  projectFormError.value = ''
  if (!form.editing && state.projects?.some(project => project.id === id)) {
    projectFormError.value = '项目编号已存在，请使用其他编号。'
    return
  }
  savingProject.value = true
  try {
    await api(`projects/${encodeURIComponent(id)}`, { method: 'PUT', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ name: form.name }) })
    selectedProjectId.value = id
    dialog.value = ''
    load()
  } catch (err) {
    projectFormError.value = err.message
  } finally {
    savingProject.value = false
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
  savingProjectStation.value = true
  stationForm.error = ''
  try {
    await api(`projects/${encodeURIComponent(id)}/stations/${encodeURIComponent(stationForm.station.trim())}`, {
      method: 'PUT',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ name: stationForm.name }),
    })
    if (id === activeProjectId.value) {
      stationForm.mode = ''
      await loadProjectStations()
    }
  } catch (err) {
    if (id === activeProjectId.value) stationForm.error = err.message
  } finally {
    savingProjectStation.value = false
  }
}
function markSettingsDirty(section) {
  Object.assign(settingsStatus[section], { dirty: true, message: '', error: '' })
}
async function saveSettings(section) {
  const status = settingsStatus[section]
  if (!status.dirty || status.saving) return
  Object.assign(status, { saving: true, message: '', error: '' })
  const values = section === 'storage' ? {
    storage: settingsForm.storage,
    archive_targets: settingsForm.archive_targets.map(target => ({ ...target, min_free_gib: Number(target.min_free_gib) || 0 })),
    archive_late_window: settingsForm.archive_late_window,
  } : {
    mqtt_broker: settingsForm.mqtt_broker,
    mqtt_username: settingsForm.mqtt_username,
    mqtt_password: settingsForm.mqtt_password,
    topics: settingsForm.topics.split(/\r?\n/).map(topic => topic.trim()).filter(Boolean),
  }
  try {
    await api('settings', {
      method: 'PUT',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(values),
    })
    if (section === 'mqtt') settingsForm.mqtt_password = ''
    Object.assign(status, { dirty: false, message: '已保存，服务重启后生效。' })
    if (page.value === 'storage') await load()
  } catch (err) {
    status.error = err.message
  } finally {
    status.saving = false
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
function openProject(row) {
  Object.assign(form, { id: row?.id ?? '', name: row?.name ?? '', editing: Boolean(row) })
  projectFormError.value = ''
  dialog.value = 'project'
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
    waveError.value = '波形图加载失败，请重试。'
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
  try {
    const url = URL.createObjectURL(await (await api(`files/${row.id}/download`)).blob())
    const link = document.createElement('a'); link.href=url; link.download=row.name; link.click(); setTimeout(() => URL.revokeObjectURL(url), 30_000)
  } catch (err) { error.value=err.message }
}
const resize = () => { if (waveChart) drawWave() }
onMounted(() => {
  if (authorization.value) refreshPage()
  timer = setInterval(() => {
    if (!authorization.value) return
    loadMQTT()
    if ((page.value === 'overview' || page.value === 'stations') && !liveLoading.value) loadLive()
    if (page.value !== 'files' && !busy.value) load(false)
  }, refreshSeconds * 1000)
  fileTimer = setInterval(() => {
    if (!authorization.value || page.value !== 'files' || busy.value || pageRequest) return
    if (fileTracksToday && fileCursors.value.length === 1 && fileQuery.value.to !== chinaDate()) {
      const { from, to } = fileQuery.value
      if (fileFrom.value === from) fileFrom.value = chinaDate(6)
      if (fileTo.value === to) fileTo.value = chinaDate()
      fileQuery.value = { ...fileQuery.value, from: chinaDate(6), to: chinaDate() }
    }
    load(false, true)
  }, 5000)
  window.addEventListener('resize', resize)
})
onBeforeUnmount(() => { cancelLoading(); projectStationsRequest?.abort(); mqttRequest?.abort(); waveRequest?.abort(); clearInterval(timer); clearInterval(fileTimer); window.removeEventListener('resize', resize); disposeWaveChart() })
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
        <div class="failure" role="alert" v-if="error">{{ error }}</div>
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
              <span class="badge" :class="ingestAlert ? 'offline' : ingestStall ? 'warning' : 'good'" role="status">
                {{ ingestAlert ? '告警：正在丢弃数据' : ingestStall ? '注意：归档落后' : ingestLatest.submitted ? '正常' : '等待统计' }}
              </span>
            </div>
            <div class="settings-runtime ingest-metrics">
              <div>
                <div class="metric-label">每分钟提交 / 写入</div>
                <p>{{ ingestLatest.submitted ?? '—' }} / {{ ingestLatest.written ?? '—' }}</p>
              </div>
              <div>
                <div class="metric-label">丢弃报文</div>
                <p :class="{ danger: ingestAlert }">{{ ingestLatest.dropped ?? 0 }}</p>
              </div>
              <div>
                <div class="metric-label">缓存积压</div>
                <p>{{ size(ingestLatest.queue_bytes) }}</p>
              </div>
              <div>
                <div class="metric-label">入队等待（最大）</div>
                <p :class="{ danger: ingestStall }">{{ ingestLatest.push_max_ms ?? 0 }} ms</p>
              </div>
              <div>
                <div class="metric-label">解码失败 / 时间越界</div>
                <p>{{ ingestLatest.invalid ?? 0 }} / {{ ingestLatest.stale ?? 0 }}</p>
              </div>
            </div>
            <div v-if="ingestHistory.length" class="ingest-chart" role="img" aria-label="每分钟提交量趋势">
              <span v-for="row in ingestHistory" :key="row.minute"
                :class="{ danger: ingestDanger(row) }"
                :style="{ height: ingestBar(row) }"
                :title="`${minuteLabel(row.minute)} 提交 ${row.submitted} · 写入 ${row.written} · 丢弃 ${row.dropped} · 入队 ${row.push_max_ms ?? 0}ms`"></span>
            </div>
            <p v-else class="panel-empty" role="status">等待采集统计写入…</p>
            <section v-if="ingestStations.length" class="table-panel ingest-stations" aria-labelledby="ingest-stations-title">
              <div class="panel-heading">
                <h3 id="ingest-stations-title">被丢弃帧的台站</h3>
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
          <p v-else class="panel-empty" role="status">{{ error ? '归档统计暂不可用' : '等待归档统计更新…' }}</p>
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
        <div v-else-if="page === 'projects'" class="project-layout">
          <section class="panel project-list" aria-labelledby="project-list-heading">
            <div class="panel-heading"><h2 id="project-list-heading">项目列表</h2></div>
            <ul v-if="state.projects?.length">
              <li v-for="project in state.projects" :key="project.id">
                <button type="button" class="project-picker" :aria-pressed="project.id === activeProjectId"
                  @click="selectedProjectId = project.id">
                  <strong>{{ project.name }}</strong>
                  <small v-if="project.name !== project.id">{{ project.id }}</small>
                </button>
              </li>
            </ul>
            <p v-else class="panel-empty">{{ busy ? '正在读取项目…' : error ? '项目列表暂不可用' : '暂无项目' }}</p>
          </section>

          <div v-if="activeProject" class="project-detail" :key="activeProject.id">
            <section class="panel project-summary" aria-labelledby="active-project-heading">
              <div class="project-summary-header">
                <div>
                  <h2 id="active-project-heading">{{ activeProject.name }}</h2>
                  <p>项目编号 {{ activeProject.id }}</p>
                </div>
                <div class="project-buttons">
                  <ElButton @click="openProject(activeProject)">编辑项目名称</ElButton>
                  <ElButton type="primary" @click="showProjectFiles(activeProject.id)">查看 SAC 文件</ElButton>
                </div>
              </div>
              <dl class="project-summary-metrics">
                <div><dt>台站</dt><dd>{{ projectStations?.length ?? '—' }}</dd></div>
                <div><dt>SAC 文件</dt><dd>{{ activeProject.files.toLocaleString('zh-CN') }}</dd></div>
                <div><dt>归档数据量</dt><dd>{{ size(activeProject.bytes) }}</dd></div>
              </dl>
            </section>

            <section class="panel table-panel" aria-labelledby="project-stations-heading">
              <div class="panel-heading project-station-tools">
                <h2 id="project-stations-heading">项目台站</h2>
                <div class="project-buttons">
                  <ElInput v-model="projectStationSearch" class="station-search" aria-label="搜索项目台站" placeholder="按编号或名称搜索" clearable />
                  <ElButton type="primary" plain :disabled="savingProjectStation" @click="editProjectStation()">登记台站</ElButton>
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
                      <td><button class="link" :disabled="savingProjectStation" @click="editProjectStation(station)">编辑名称</button></td>
                    </tr>
                    <tr v-if="!shownProjectStations.length">
                      <td colspan="3" class="empty">{{ projectStationsLoading ? '正在读取台站…' : projectStationError ? '台站列表暂不可用' : projectStationSearch.trim() ? '没有匹配的台站' : '暂无台站' }}</td>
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

            <details class="project-import">
              <summary>外部 SAC 导入</summary>
              <p>将外部 SAC 放入归档目录下的 <code>_import</code>，系统会按文件头中的台站编号归入登记的项目。</p>
            </details>
          </div>
        </div>
        <article v-else class="panel table-panel">
          <template v-if="page === 'stations'">
            <div class="panel-heading station-heading">
              <h2>台站列表 <span v-if="stationLive" class="badge good">在线 {{ stationLive.online }} 台</span></h2>
              <ElInput v-model="stationSearch" class="station-search" aria-label="搜索台站" placeholder="按台站编号搜索" clearable />
            </div>
            <p v-if="liveError" class="online-window" role="status">台站在线状态暂不可用</p>
            <p v-else-if="stationLive" class="online-window">最近 {{ stationLive.window_seconds }} 秒收到波形包为在线 · 每 {{ refreshSeconds }} 秒刷新</p>
          </template>
          <form v-if="page==='files'" class="panel-heading search archive-search" @submit.prevent="searchFiles"><label>起始日期 <input v-model="fileFrom" type="date" required /></label><label>结束日期 <input v-model="fileTo" type="date" required /></label><ElInput v-model="filter" aria-label="搜索文件" placeholder="按文件名或台站搜索" clearable /><ElButton type="primary" native-type="submit" :disabled="busy">搜索</ElButton><ElButton native-type="button" :disabled="waveChoices.length < 2" @click="preview(waveChoices)">对比波形<span v-if="waveChoices.length">（{{ waveChoices.length }}/{{ maxWaveRows }}）</span></ElButton></form>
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
              <span>第 {{ fileCursors.length }} 页</span>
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
    <ElDialog v-if="dialogMounted" class="console-dialog" :model-value="!!dialog" :title="dialog==='wave'?'SAC 波形（北京时间）':form.editing?'编辑项目名称':'新增项目'" :width="dialog==='wave'?'min(96vw, 1500px)':'min(480px, 94vw)'" :top="dialog==='wave'?'4vh':'15vh'" @update:model-value="dialog=''" @opened="drawWave">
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
      <form v-else class="interactive-form" @submit.prevent="save">
        <label>项目编号<ElInput v-model="form.id" :disabled="form.editing || savingProject" required /></label>
        <label>项目名称<ElInput v-model="form.name" :disabled="savingProject" required /></label>
        <p v-if="projectFormError" class="failure" role="alert">{{ projectFormError }}</p>
        <ElButton type="primary" native-type="submit" :loading="savingProject" :disabled="!form.id.trim() || !form.name.trim()">{{ form.editing ? '保存名称' : '创建项目' }}</ElButton>
      </form>
    </ElDialog>
  </div>
</template>
