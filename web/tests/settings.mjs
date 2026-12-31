import assert from 'node:assert/strict'
import { spawn, execFileSync } from 'node:child_process'
import { mkdir, mkdtemp, rename, rm, writeFile } from 'node:fs/promises'
import { once } from 'node:events'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { fileURLToPath } from 'node:url'
import { setTimeout as delay } from 'node:timers/promises'
import { chromium } from 'playwright-core'
import { test } from 'node:test'
import { createServer } from 'node:net'

async function localPort() {
  const socket = createServer()
  socket.listen(0, '127.0.0.1')
  await once(socket, 'listening')
  const { port } = socket.address()
  await new Promise(resolve => socket.close(resolve))
  return port
}

test('SacManager browser workflow', { timeout: 120000 }, async t => {
  const port = await localPort()
  const origin = 'http://127.0.0.1:' + port
  const dir = await mkdtemp(join(tmpdir(), 'sac-browser-'))
  const exe = join(dir, process.platform === 'win32' ? 'SacManager.exe' : 'SacManager')
  const root = fileURLToPath(new URL('../../', import.meta.url))
  const storage = join(dir, 'storage')
  const config = join(dir, 'server.yaml')
  let server, exited, browser
  t.after(async () => {
    await browser?.close()
    if (server?.exitCode === null) {
      server.kill()
      await exited
    }
    await rm(dir, { recursive: true, force: true, maxRetries: 5 })
  })
  await writeFile(config, `listen: 127.0.0.1:${port}
database: data/manager.db
storage: storage
direct:
  project: Default
  archivetime: 24h
`)
  execFileSync('go', ['build', '-o', exe, './service/cmd/SacManager'], { cwd: root })
  async function startService() {
    let output = ''
    server = spawn(exe, ['-config', config], {
      cwd: dir, windowsHide: true, env: { ...process.env, GIN_MODE: 'release', SAC_DOCKER: '0' },
    })
    exited = once(server, 'exit')
    server.stderr.on('data', chunk => { output += chunk })
    for (let i = 0; i < 150 && server.exitCode === null; i++) {
      if (output.includes('Web listening')) return output
      await delay(100)
    }
    throw Error('Service did not start: ' + output.replace(/first login\): .*/g, 'first login)'))
  }
  const headers = { Authorization: 'Basic ' + Buffer.from('admin:browser-test-pass').toString('base64') }
  const settingsURL = origin + '/api/settings'
  async function shutdown() {
    const res = await fetch(origin + '/api/admin/shutdown', { method: 'POST', headers })
    assert.ok(res.ok)
    await Promise.race([exited, delay(10000, null, { ref: false }).then(() => { throw Error('shutdown timeout') })])
    assert.equal(server.exitCode, 0)
  }
  const output = await startService()
  const initial = output.match(/first login\): (\S+)/)[1]
  browser = await chromium.launch({ channel: 'chrome', headless: true })
  const page = await browser.newPage()
  const errors = []
  page.on('pageerror', e => errors.push(e.message))
  page.on('dialog', dialog => dialog.accept())
  page.setDefaultTimeout(12000)
  const click = label => page.getByRole('button', { name: label, exact: true }).first().click()
  async function checkSave(label, enabled) {
    const button = page.getByRole('button', { name: label, exact: true })
    await button.waitFor()
    assert.equal(await button.isEnabled(), enabled, label)
    await button.evaluate(el => Promise.all(el.getAnimations().map(animation => animation.finished)))
    assert.equal(await button.evaluate(el => getComputedStyle(el).backgroundColor),
      enabled ? 'rgb(24, 144, 255)' : 'rgb(128, 189, 237)', label)
  }
  const jopensStatus = page.getByRole('heading', { name: /JOPENS 运行状态/ })
  await t.test('首次登录并修改密码', async () => {
    await page.goto(origin + '/#storage')
    await page.fill('#admin-username', 'admin')
    await page.fill('#admin-password', initial)
    await page.click('.login-submit')
    await page.fill('#new-password', 'browser-test-pass')
    await page.fill('#confirm-password', 'browser-test-pass')
    await page.click('.login-submit')
  })

  await t.test('运行总览及响应式布局', async () => {
    await click('运行总览')
    await jopensStatus.waitFor()
    await page.locator('.jo-status .queue-charts').waitFor()
    assert.equal(await page.locator('.jo-status .queue-charts .mini-metric').count(), 4)
    assert.equal(await page.locator('.jo-status .feed').count(), 2)
    assert.equal(await page.locator('.jo-status .feed-info:visible').count(), 2)
    assert.equal(await page.locator('.jo-status .feed header').filter({ hasText: /本分钟|上一轮/ }).count(), 0)
    const metrics = page.locator('.ingest-details .metric-grid')
    await metrics.getByText('繁忙时写入周期 5 秒', { exact: true }).waitFor()
    assert.equal(await metrics.locator('.metric-trend').count(), 8)
    assert.equal(await metrics.locator('select').count(), 0)
    assert.equal(await page.locator('.ingest-details .metric-trend').count(), 8)
    assert.equal(await metrics.getByText(/^近 1 分钟 [\d,]+ 次$/).count(), 1)
    for (const [width, columns] of [[1920, 4], [1280, 4], [390, 2]]) {
      await page.setViewportSize({ width, height: 800 })
      if (columns === 4) {
        const cards = await page.locator('.jo-status .modes > *').evaluateAll(nodes => nodes.map(el => [el.offsetTop, el.offsetWidth, el.offsetHeight]))
        assert.equal(cards.length, 6)
        for (let i = 0; i < cards.length; i += 2) assert.deepEqual(cards[i], cards[i + 1])
      }
      assert.ok(await page.locator('.jo-status').evaluate(el => el.scrollWidth <= el.clientWidth))
      assert.equal(await metrics.evaluate(el => getComputedStyle(el).gridTemplateColumns.split(' ').length), columns)
      if (columns === 4) assert.ok((await page.locator('.ingest-details').boundingBox()).height < 260)
      assert.equal(await page.evaluate(() => document.body.scrollWidth), width)
    }
    await page.setViewportSize({ width: 1280, height: 720 })
  })

  await t.test('在线台站实时波形可以暂停、恢复和关闭', async () => {
    const list = /\/api\/stations\/live(\?preview=1)?$/
    const wave = '**/api/stations/live/waveform?*'
    const station = { network: 'AA', station_group: '01', station: 'ABCD' }
    const items = [station, { ...station, station: 'FFFF' },
      ...Array.from({ length: 7 }, (_, i) => ({ ...station, station: 'STA' + i }))]
    let online = items
    const seen = new Set()
    let requests = 0
    await page.route(list, route => route.fulfill({ json: { online: online.length, items: online, window_seconds: 90 } }))
    await page.route(wave, route => {
      const params = Object.fromEntries(new URL(route.request().url()).searchParams)
      assert.deepEqual(params, items.find(item => item.station === params.station))
      seen.add(params.station)
      requests++
      return route.fulfill({ json: [{
        header: { start: new Date().toISOString(), channel: 'EHZ', points: 60, delta: 1 },
        trace: { values: [1, -1], indices: [0, 1], gaps: [], peak: 1, mean: 0, missing_samples: 58 },
      }] })
    })
    try {
      await page.reload()
      const table = page.locator('.live-table')
      const actions = table.locator('thead th').last()
      await actions.getByText('操作', { exact: true }).waitFor()
      await table.getByRole('button', { name: '实时波形' }).first().click()
      await page.locator('.wave-chart canvas').first().waitFor()
      await click('暂停刷新')
      const paused = requests
      await delay(2200)
      assert.equal(requests, paused)
      const resumed = page.waitForResponse(r => r.url().includes('/stations/live/waveform?'))
      await click('继续刷新')
      await resumed
      await page.keyboard.press('Escape')
      await page.locator('.wave-chart').waitFor({ state: 'hidden' })
      await delay(2200)
      assert.equal(requests, paused + 1)
      seen.clear()
      for (const item of items) await table.getByLabel('选择台站 ' + item.station).check()
      await actions.getByRole('button', { name: '实时波形（9）' }).click()
      const pages = page.getByRole('group', { name: '波形分页' })
      await pages.getByText('第 1 / 2 页 · 9 个台站').waitFor()
      await page.locator('.wave-chart canvas').first().waitFor()
      assert.deepEqual(seen, new Set(items.slice(0, 8).map(item => item.station)))
      seen.clear()
      await pages.getByRole('button', { name: '下一页' }).click()
      await pages.getByText('第 2 / 2 页 · 9 个台站').waitFor()
      await page.locator('.wave-chart canvas').first().waitFor()
      assert.deepEqual([...seen], [items[8].station])
      await page.keyboard.press('Escape')
      await page.locator('.wave-chart').waitFor({ state: 'hidden' })
      await actions.getByRole('button', { name: '清空选择' }).click()
      seen.clear()
      await table.getByLabel('选择台站 FFFF').check()
      await page.waitForResponse(r => r.url().endsWith('/stations/live'))
      assert.match(await table.locator('tbody tr').first().innerText(), /FFFF/)
      await table.getByLabel('选择台站 ABCD').check()
      await actions.getByRole('button', { name: '清空选择' }).click()
      assert.equal(await actions.innerText(), '操作')
      await table.getByLabel('选择台站 FFFF').check()
      await table.getByLabel('选择台站 ABCD').check()
      await actions.getByRole('button', { name: '实时波形（2）' }).click()
      await page.locator('.wave-chart canvas').first().waitFor()
      assert.deepEqual([...seen].sort(), ['ABCD', 'FFFF'])
      online = [station]
      await page.getByText('实时波形 · ABCD（北京时间）').waitFor()
      seen.clear()
      await delay(2300)
      assert.deepEqual([...seen], ['ABCD'])
      online = []
      await page.locator('.wave-chart').waitFor({ state: 'hidden' })
      const stopped = requests
      await delay(2200)
      assert.equal(requests, stopped)
      assert.equal(await actions.innerText(), '操作')
      assert.equal(await table.locator('input:checked').count(), 0)
    } finally {
      await page.unroute(list)
      await page.unroute(wave)
    }
  })

  await t.test('采集量按北京时间切换 7、15、30 天并补齐空日期', async () => {
    const chart = page.locator('.archive-volume')
    await chart.getByText('所选时段暂无归档数据').waitFor()
    const url = '**/api/overview'
    await page.route(url, async route => {
      const response = await route.fetch()
      const json = await response.json()
      json.archive_updated = '2026-03-01T16:00:00Z'
      json.trend = [
        { day: '2026-02-01', bytes: 4096 },
        { day: '2026-02-16', bytes: 2048 },
        { day: '2026-03-02', bytes: 1024 },
      ]
      await route.fulfill({ response, json })
    })
    try {
      await page.reload()
      await chart.getByText('累计 1.0 KiB').waitFor()
      for (const [days, first, total] of [[7, '02-24', 1], [15, '02-16', 3], [30, '02-01', 7], [7, '02-24', 1]]) {
        await page.setViewportSize({ width: days === 30 ? 390 : 1280, height: 800 })
        await chart.getByRole('button', { name: days + ' 天', exact: true }).click()
        const bars = chart.locator('.archive-bars button')
        assert.equal(await bars.count(), days)
        assert.equal(await bars.first().locator('time').innerText(), first)
        assert.equal(await bars.last().getAttribute('aria-label'), '2026-03-02 1.0 KiB')
        assert.equal(await bars.nth(days - 2).getAttribute('aria-label'), '2026-03-01 0 B')
        assert.equal(await chart.locator('.archive-summary b').first().innerText(), total + '.0 KiB')
        assert.equal(await chart.evaluate(el => el.scrollWidth <= el.clientWidth), true)
        await bars.last().focus()
        await bars.last().locator('.archive-tip').waitFor()
      }
    } finally {
      await page.unroute(url)
    }
  })

  await t.test('空间不足提示与归档错误摘要', async () => {
    const health = '**/api/ingest/health'
    const storage = '**/api/storage'
    await page.route(health, async route => {
      const response = await route.fetch()
      const json = await response.json()
      json.ingest_pause = '本地缓冲磁盘可用空间 1.00 GiB，恢复采集需超过 2.50 GiB'
      json.storage_alerts = [{ name: '归档位置 nas-1', available: 10 * 1024 ** 3 }]
      await route.fulfill({ response, json })
    })
    await page.route(storage, async route => {
      const response = await route.fetch()
      const json = await response.json()
      json.archive_targets = [{ id: 'nas-1', path: '/nas-1', phase: 'retry', low_space: true,
        counts_ready: true, first_hour: '2026-01-01 08:00', last_hour: '2026-01-01 13:00',
        error: ['a.sac', 'b.sac'].map(f => '暂时无法归档 SAC 文件 ' + f + ': 归档位置可写空间不足').join('\n') }]
      await route.fulfill({ response, json })
    })
    try {
      await page.reload()
      await page.getByText('采集已暂停', { exact: true }).waitFor()
      await page.getByText(/归档位置 nas-1可用 10.0 GiB/).waitFor()
      await click('系统设置')
      await click('运行状态')
      const card = page.locator('.settings-archive-card').first()
      await card.getByText('归档空间不足，待转存文件保留在本地。').waitFor()
      assert.match(await card.innerText(), /2026-01-01 08:00 至 2026-01-01 13:00/)
      assert.doesNotMatch(await card.innerText(), /a\.sac/)
      await card.locator('summary').click()
      assert.match(await card.innerText(), /a\.sac[\s\S]*b\.sac/)
    } finally {
      await page.unroute(health)
      await page.unroute(storage)
      await click('运行总览')
    }
  })

  await t.test('存储状态与队列参数持久化', async () => {
    await click('系统设置')
    await click('运行状态')
    await page.getByRole('heading', { name: '归档位置运行状态' }).waitFor()
    assert.equal(await jopensStatus.count(), 0)
    assert.equal(await page.getByRole('button', { name: '备份与恢复' }).count(), 0)
    await click('存储设置')
    await page.waitForFunction(input => input.value !== '', await page.getByLabel('归档等待期', { exact: true }).elementHandle())
    assert.equal(await page.getByLabel('归档等待期', { exact: true }).inputValue(), '24h')
    assert.equal(await page.getByLabel('MQTT 迟到接收时限', { exact: true }).inputValue(), '720h')
    const mqttQueue = page.getByLabel('MQTT 接收队列（MiB）')
    const streamQueue = page.getByLabel('JOPENS 接收队列（包）')
    assert.equal(await mqttQueue.inputValue(), '128')
    assert.equal(await streamQueue.inputValue(), '4096')
    assert.deepEqual(await page.getByLabel('磁盘写入模式').locator('option').allTextContents(),
      ['实时优先 · 5 秒 / 32 MiB', '均衡模式 · 10 秒 / 128 MiB', '低频写入 · 30 秒 / 256 MiB'])
    const archiveRate = page.getByLabel('归档总限速（MiB/s）')
    const profile = page.getByLabel('磁盘写入模式')
    const cache = page.getByLabel('波形缓存容量（MiB）')
    const bufferPath = page.getByLabel('本地缓冲路径', { exact: true })
    const originalPath = await bufferPath.inputValue()
    await checkSave('保存采集设置', false)
    await checkSave('保存归档设置', false)
    await archiveRate.fill('20')
    await mqttQueue.fill('256')
    await profile.selectOption('maximum')
    await cache.fill('2048')
    await checkSave('保存采集设置', true)
    await click('默认参数')
    assert.equal(await profile.inputValue(), 'standard')
    assert.equal(await archiveRate.inputValue(), '20')
    assert.equal(await bufferPath.inputValue(), originalPath)
    assert.equal(await mqttQueue.inputValue(), '128')
    assert.equal(await cache.inputValue(), '1024')
    await checkSave('保存采集设置', false)
    await checkSave('保存归档设置', true)
    await profile.selectOption('maximum')
    await cache.fill('2048')
    await mqttQueue.fill('512')
    await streamQueue.fill('8192')
    const savedQueues = page.waitForResponse(r => r.url() === settingsURL && r.request().method() === 'PUT')
    await click('保存采集设置')
    const localResponse = await savedQueues
    assert.equal(localResponse.status(), 200)
    const localValues = localResponse.request().postDataJSON()
    for (const key of ['archive_targets', 'archive_mib_s', 'archivetime']) assert.ok(!(key in localValues))
    await page.getByRole('button', { name: '保存归档设置' }).click({ trial: true })
    assert.equal(await archiveRate.inputValue(), '20')
    await mqttQueue.fill('768')
    const savedArchive = page.waitForResponse(r => r.url() === settingsURL && r.request().method() === 'PUT')
    await click('保存归档设置')
    const archiveResponse = await savedArchive
    assert.equal(archiveResponse.status(), 200)
    assert.deepEqual(Object.keys(archiveResponse.request().postDataJSON()).sort(), ['archive_mib_s', 'archive_targets', 'archivetime', 'revision'])
    await page.getByRole('button', { name: '保存采集设置' }).click({ trial: true })
    assert.equal(await mqttQueue.inputValue(), '768')
    await mqttQueue.fill('512')
    await checkSave('保存采集设置', false)
    const queues = await (await fetch(settingsURL, { headers })).json()
    assert.equal(queues.MemoryCache, 2048)
    assert.equal(queues.io_profile, 'maximum')
    const stats = await (await fetch(origin + '/api/ingest/health', { headers })).json()
    assert.equal(stats.disk_io.delay_seconds, 30)
    assert.equal(stats.buffer_limit, 256 * 1024 * 1024)
    assert.equal(queues.archive_mib_s, 20)
    assert.equal(queues.mqtt_queue_mib, 512)
    assert.equal(queues.jopens_queue_packets, 8192)
  })

  await t.test('单独暂停和恢复归档位置', async () => {
    const path = join(dir, 'archive-test')
    const save = async () => {
      const response = page.waitForResponse(r => r.url() === settingsURL && r.request().method() === 'PUT')
      await click('保存归档设置')
      assert.equal((await response).status(), 200)
      await page.getByRole('button', { name: '保存归档设置', exact: true }).waitFor()
    }
    await mkdir(path)
    await click('添加归档位置')
    await page.getByLabel('位置 1 路径', { exact: true }).fill(path)
    await save()
    await click('运行状态')
    const card = page.locator('.settings-archive-card').filter({ hasText: path })
    await card.getByRole('button', { name: '暂停归档' }).click()
    await card.getByText('已暂停', { exact: true }).waitFor()
    const settings = async () => (await (await fetch(settingsURL, { headers })).json()).archive_targets
    assert.equal((await settings())[0].paused, true)
    await page.reload()
    await click('系统设置')
    await click('运行状态')
    await card.getByRole('button', { name: '恢复归档' }).click()
    await card.getByRole('button', { name: '暂停归档' }).waitFor()
    assert.equal((await settings())[0].paused, false)
    await click('存储设置')
    await page.locator('.archive-target-fields').getByRole('button', { name: '移除' }).click()
    await save()
  })

  await t.test('MQTT 地址、会话参数和只读连接状态', async () => {
    await click('MQTT 设置')
    const form = page.locator('.mqtt-layout form')
    const keepAlive = form.getByLabel('Keep Alive（秒）')
    const retry = form.getByLabel('重连间隔（秒）')
    const port = form.getByLabel('端口')
    const host = form.getByLabel('服务器主机')
    const status = page.locator('.mqtt-status-panel')
    await status.getByText('未配置').waitFor()
    assert.equal(await status.locator('button, input, select, textarea').count(), 0)
    const savedParams = await status.locator('dl').innerText()
    assert.equal(await form.getByLabel('客户端 ID').getAttribute('placeholder'), 'SacManager')
    await status.locator('dd').getByText('SacManager', { exact: true }).waitFor()
    assert.equal(await keepAlive.inputValue(), '30')
    assert.equal(await retry.inputValue(), '3')
    assert.equal(await port.inputValue(), '1883')
    await checkSave('保存 MQTT 设置', false)
    await host.fill('broker.example.local')
    await form.getByLabel('TLS 加密').selectOption('true')
    assert.equal(await port.inputValue(), '8883')
    assert.equal(await status.locator('dl').innerText(), savedParams)
    assert.equal((await (await fetch(origin + '/api/mqtt/status', { headers })).json()).enabled, false)
    await click('完整地址')
    const address = form.getByLabel('MQTT Broker 完整地址')
    assert.equal(await address.inputValue(), 'tls://broker.example.local:8883')
    await address.fill('wss://broker.example.local:443/mqtt')
    assert.doesNotMatch(await status.innerText(), /broker\.example\.local/)
    await address.fill('tcp://[::1]:1885')
    await click('分项填写')
    assert.equal(await host.inputValue(), '[::1]')
    assert.equal(await port.inputValue(), '1885')
    await host.fill('')
    await form.getByLabel('客户端 ID').fill('seis-collector-01')
    await form.getByLabel('QoS').selectOption('0')
    await keepAlive.fill('45')
    await retry.fill('5')
    await form.getByLabel('订阅主题').fill('AA/+/+/U\nBB/+/+/U')
    assert.equal(await status.locator('dl').innerText(), savedParams)
    const saved = page.waitForResponse(r => r.url() === settingsURL && r.request().method() === 'PUT')
    await click('保存 MQTT 设置')
    assert.equal((await saved).status(), 200)
    await page.locator('.mqtt-status-panel dd').getByText('seis-collector-01').waitFor()
    await page.reload()
    await click('MQTT 设置')
    await page.locator('.mqtt-status-panel dd').getByText('seis-collector-01').waitFor()
    assert.equal(await keepAlive.inputValue(), '45')
    assert.equal(await retry.inputValue(), '5')
    assert.equal(await form.getByLabel('QoS').inputValue(), '0')
    assert.equal(await form.getByLabel('订阅主题').inputValue(), 'AA/+/+/U\nBB/+/+/U')
    await page.setViewportSize({ width: 390, height: 844 })
    assert.equal(await page.evaluate(() => document.body.scrollWidth), 390)
    await page.setViewportSize({ width: 1280, height: 720 })
  })

  await t.test('更新服务配置并重新加载', async () => {
    await click('服务与账号')
    await page.waitForFunction(input => input.value !== '', await page.getByLabel('服务 ID').elementHandle())
    assert.equal(await page.getByLabel('允许超前时长').inputValue(), '5m')
    assert.equal(await page.getByLabel('在线判定时长').inputValue(), '1m')
    assert.equal(await page.getByText(/通道映射|采集器映射|协议映射/).count(), 0)
    assert.equal(await page.getByText(/RAW 排列/).count(), 0)
    await checkSave('保存并重新登录', false)
    const password = page.getByLabel('新密码（至少 8 位）')
    const confirm = page.getByLabel('确认新密码')
    await password.fill('example123')
    await confirm.fill('example')
    await checkSave('保存并重新登录', false)
    await confirm.fill('example123')
    await checkSave('保存并重新登录', true)
    await password.fill('')
    await confirm.fill('')
    await checkSave('保存并重新登录', false)
    await checkSave('保存服务设置', false)
    await page.getByLabel('服务 ID').fill('Changed')
    await checkSave('保存服务设置', true)
    const save = page.waitForRequest(req => req.url() === settingsURL && req.method() === 'PUT')
    await click('保存服务设置')
    assert.ok(!Object.hasOwn((await save).postDataJSON(), 'channel_mapping'))
    await page.getByText('已保存。', { exact: true }).waitFor()
    const settings = await (await fetch(settingsURL, { headers })).json()
    assert.ok(!Object.hasOwn(settings, 'channel_mapping'))
    await page.reload()
    await click('服务与账号')
    await page.waitForFunction(input => input.value !== '', await page.getByLabel('服务 ID').elementHandle())
    assert.equal(await page.getByLabel('服务 ID').inputValue(), 'Changed')
  })

  await t.test('离线台站勾选、批量删除、取消和重新上线', async () => {
    const station = { network: 'AA', station_group: '01', station: 'ABCD', id: 'AA/01:ABCD', seen_ns: '1234567890123456789' }
    const other = { ...station, station: 'FFFF', id: 'AA/01:FFFF' }
    const active = { ...station, station: 'AAAA', id: 'AA/01:AAAA' }
    const path = /\/api\/stations(\?.*)?$/
    const live = '**/api/stations/live'
    const deleted = new Set()
    let online = false
    await page.route(path, route => {
      if (route.request().method() === 'DELETE') {
        const params = new URL(route.request().url()).searchParams
        assert.ok([station.id, other.id].includes(params.get('id')))
        assert.equal(params.get('seen_ns'), station.seen_ns)
        deleted.add(params.get('id'))
        return route.fulfill({ status: 204 })
      }
      return route.fulfill({ json: [station, other].filter(row => !deleted.has(row.id)) })
    })
    await page.route(live, route => route.fulfill({ json: { online: 1 + Number(online), items: online ? [active, station] : [active] } }))
    try {
      await click('台站状态')
      const table = page.locator('.mqtt-stations table')
      const row = table.locator('tbody tr').filter({ hasText: 'ABCD' })
      const header = table.locator('thead th').last()
      await table.getByLabel('选择台站 AAAA').check()
      await table.getByLabel('选择台站 ABCD').check()
      assert.ok(await row.getByRole('button', { name: '实时波形' }).isDisabled())
      assert.equal(await table.getByLabel('选择台站 AAAA').isChecked(), false)
      await header.getByText('删除（1）').waitFor()
      await table.getByLabel('选择台站 FFFF').check()
      await page.waitForResponse(r => r.url().endsWith('/stations/live'))
      await click('删除（2）')
      await click('取消')
      assert.equal(deleted.size, 0)
      await click('删除（2）')
      await click('确认删除')
      await table.getByText('ABCD').waitFor({ state: 'hidden' })
      assert.equal(deleted.size, 2)
      online = true
      await row.getByRole('button', { name: '实时波形' }).waitFor()
      assert.ok(await table.getByLabel('选择台站 ABCD').isEnabled())
      assert.ok(await row.getByRole('button', { name: '实时波形' }).isEnabled())
      assert.equal(await header.innerText(), '操作')
    } finally {
      await page.unroute(path)
      await page.unroute(live)
      await click('系统设置')
    }
  })

  await t.test('JOPENS 按位置码和分量查看实时波形', async () => {
    const settings = '**/api/jopens'
    const list = '**/api/jopens/stations'
    const waveform = '**/api/stations/live/waveform?*'
    const ids = ['GU.B0061..EHN', 'GU.B0061.01.EHZ', 'GU.B0061.02.EHZ']
    const seen = new Set()
    let disconnected = false
    let removed = false
    const removeURL = '**/api/jopens/stations/remove'
    await page.route(removeURL, route => {
      assert.equal(route.request().method(), 'PUT')
      assert.deepEqual(route.request().postDataJSON(), { address: 'http://localhost/jopens-sss/', channels: [ids[1]] })
      removed = true
      return route.fulfill({ status: 204 })
    })
    const menu = '**/api/jopens/menu'
    let menuCalls = 0
    await page.route(menu, route => route.fulfill({ json: ++menuCalls === 1 ? [...ids, 'GU.OLD.00.EHN'] : ids }))
    await page.route(settings, route => route.fulfill({ json: { config: { address: 'http://localhost/jopens-sss/', realtime: true, timeout: 90 } } }))
    await page.route(list, route => route.fulfill({ json: Object.fromEntries(ids.map((id, i) =>
      [id, { online: !disconnected && i !== 1, removed: removed && i === 1, live: { rate: 100 } }])) }))
    await page.route(waveform, route => {
      const id = new URL(route.request().url()).searchParams.get('jopens')
      seen.add(id)
      return route.fulfill({ json: [{
        header: { start: new Date().toISOString(), channel: id.split('.')[3], points: 60, delta: 1 },
        trace: { values: [1, -1], indices: [0, 1], gaps: [], peak: 1, mean: 0, missing_samples: 58 },
      }] })
    })
    try {
      await click('台站状态')
      await click('JOPENS 台站')
      const table = page.locator('.jo-stations table')
      await table.getByText('GU.OLD').waitFor()
      await page.evaluate(() => {
        window.realNow = Date.now
        Date.now = () => window.realNow() + 61000
      })
      await table.getByText('GU.OLD').waitFor({ state: 'detached' })
      assert.equal(menuCalls, 2)
      await table.getByLabel('选择通道 ' + ids[2]).check()
      assert.equal(await table.locator('tbody tr').first().locator('input').isChecked(), true)
      assert.equal(await table.locator('input:enabled').count(), 3)
      assert.ok(await table.getByLabel('选择通道 ' + ids[1]).isEnabled())
      assert.equal(await table.locator('tbody button:disabled').count(), 1)
      await table.locator('tbody tr').first().getByRole('button', { name: '实时波形' }).click()
      await page.getByText('实时波形 · ' + ids[2] + '（北京时间）').waitFor()
      await page.locator('.wave-chart canvas').first().waitFor()
      assert.deepEqual([...seen], [ids[2]])
      await page.keyboard.press('Escape')
      await page.locator('.wave-chart').waitFor({ state: 'hidden' })
      await page.setViewportSize({ width: 390, height: 800 })
      await table.getByLabel('选择通道 ' + ids[0]).check()
      await table.getByRole('button', { name: '实时波形（2）' }).click()
      await page.locator('.wave-chart canvas').first().waitFor()
      assert.deepEqual([...seen].sort(), [ids[0], ids[2]])
      await click('暂停刷新')
      disconnected = true
      await page.locator('.wave-chart').waitFor({ state: 'hidden' })
      seen.clear()
      await delay(2200)
      assert.equal(seen.size, 0)
      assert.equal(await table.locator('input:checked').count(), 0)
      assert.equal(await table.locator('input:enabled').count(), 3)
      assert.equal(await table.locator('tbody button:disabled').count(), 3)
      await table.getByLabel('选择通道 ' + ids[1]).check()
      await click('删除（1）')
      await click('确认删除')
      await table.getByLabel('选择通道 ' + ids[1]).waitFor({ state: 'detached' })
      assert.ok(removed)
      await page.waitForResponse(r => r.url().endsWith('/jopens/stations'))
      assert.equal(await table.locator('input').count(), 2)
    } finally {
      await page.evaluate(() => { if (window.realNow) Date.now = window.realNow })
      await page.setViewportSize({ width: 1280, height: 720 })
      await page.unroute(menu)
      await page.unroute(removeURL)
      await page.unroute(settings)
      await page.unroute(list)
      await page.unroute(waveform)
      await click('系统设置')
    }
  })

  await t.test('JOPENS 台站和手动补采布局', async () => {
    await click('台站状态')
    await click('JOPENS 台站')
    const table = page.getByRole('table', { name: 'JOPENS 实时通道' })
    await table.getByText('SAC 文件数', { exact: true }).waitFor({ state: 'attached' })
    assert.equal(await table.locator('th').count(), 11)
    assert.equal(await table.getByText('冲突点次').count(), 0)
    assert.equal(await page.getByText('仅看本小时有冲突的通道').count(), 0)
    await click('系统设置')
    await click('JOPENS')
    await checkSave('保存设置', false)
    const address = page.locator('#jo-address')
    const original = await address.inputValue()
    await address.fill('http://localhost:8080/jopens-sss/')
    await checkSave('保存设置', true)
    await address.fill(original)
    await checkSave('保存设置', false)
    await page.locator('.mode-panel nav button').filter({ hasText: '手动补采' }).click()
    const cutoff = page.getByLabel('快捷范围截止时间')
    await cutoff.waitFor()
    for (const width of [1366, 390]) {
      await page.setViewportSize({ width, height: 850 })
      const title = await page.locator('.range-box h2').boundingBox()
      const box = await cutoff.boundingBox()
      assert.ok(title.height < 28 && box.width < 180 && box.x >= title.x + title.width)
      assert.ok(Math.abs(title.y + title.height / 2 - box.y - box.height / 2) < 2)
    }
    await cutoff.selectOption({ label: '截至现在' })
  })

  await t.test('文件检索切换表头排序并仅排序置顶的勾选项', async () => {
    const pattern = /\/api\/files(?:\/query)?\?/
    await page.route(pattern, async route => {
      const req = route.request()
      const params = new URL(req.url()).searchParams
      const { ids = [], order } = req.postDataJSON() || {}
      const base = params.get('sort') === 'name' && params.get('order') === 'asc' ? ['A', 'B', 'C', 'D'] : ['D', 'C', 'B', 'A']
      const pinned = base.filter(id => ids.includes(id))
      if (order?.descending) pinned.reverse()
      const items = [...pinned, ...base.filter(id => !ids.includes(id))].map(id => ({ id, name: id + '.sac', size: 1 }))
      await route.fulfill({ json: { total: items.length, items } })
    })
    const expectRows = names => page.waitForFunction(expected =>
      Array.from(document.querySelectorAll('.file-table tbody tr td:first-child'), td => td.textContent.trim()).join() === expected,
      [...names].map(n => n + '.sac').join())
    try {
      await click('SAC 文件')
      await expectRows('DCBA')
      await click('文件名')
      await expectRows('ABCD')
      await page.getByLabel('选择 D.sac').check()
      await expectRows('DABC')
      await page.getByLabel('选择 B.sac').check()
      await expectRows('BDAC')
      await click('文件名')
      await expectRows('DBAC')
      assert.equal(await page.locator('.file-table tr.file-selected').count(), 2)
      await click('清空选择')
      await expectRows('ABCD')
    } finally {
      await page.unroute(pattern)
      await click('系统设置')
    }
  })

  await t.test('目录索引页内浏览、排序、筛选、下载及波形对比', async () => {
    const folder = join(storage, '测试 A', '09')
    await mkdir(folder, { recursive: true })
    const names = Array.from({ length: 101 }, (_, i) => 'STA' + String(i).padStart(3, '0') + '.SAC')
    await Promise.all([...names, 'ignored.sac.tmp'].map(name => writeFile(join(folder, name), '')))
    // Minimal little-endian SAC time series, deliberately outside the catalog.
    const sac = Buffer.alloc(632 + 400)
    sac.writeFloatLE(0.01, 0)
    for (const [index, value] of [[0, 2026], [1, 1], [6, 6], [9, 100], [15, 1], [35, 1]]) {
      sac.writeInt32LE(value, 280 + index * 4)
    }
    sac.write('STA     ', 440)
    sac.write('EHZ     ', 600)
    for (let i = 0; i < 100; i++) sac.writeFloatLE(Math.sin(i / 6), 632 + 4 * i)
    sac.writeFloatLE(NaN, 632)
    for (const name of names.slice(7, 9)) await writeFile(join(folder, name), sac)
    await page.setViewportSize({ width: 1280, height: 800 })
    await click('SAC 文件')
    await click('目录索引')
    const panel = page.getByRole('article', { name: 'SAC 文件目录索引' })
    const files = panel.locator('.directory-entry')
    assert.equal(await page.getByRole('dialog').count(), 0)
    await click('测试 A/')
    await click('09/')
    await panel.getByText(/101 个 SAC 文件/).waitFor()
    assert.deepEqual(await files.allTextContents(), names.slice(0, 100))
    await panel.getByRole('button', { name: '下一页' }).click()
    assert.deepEqual(await files.allTextContents(), names.slice(100))
    await click('文件名')
    assert.equal(await files.first().innerText(), names[100])
    assert.equal(await panel.getByLabel('排序字段').count(), 0)
    await click('大小')
    assert.deepEqual((await files.allTextContents()).slice(0, 2), names.slice(7, 9))
    const cells = panel.locator('tbody tr').first().locator('td')
    assert.deepEqual((await cells.allTextContents()).slice(1, 4), ['STA', 'EHZ', '100 Hz'])
    assert.match(await cells.nth(4).innerText(), /2026.*08:00:00/)
    assert.deepEqual((await cells.allTextContents()).slice(5, 9), ['100', '99', '1', '1.0 KiB'])
    await click('缺失点数')
    assert.equal(await files.first().innerText(), names[7])
    await page.setViewportSize({ width: 390, height: 850 })
    assert.ok(await panel.locator('.file-table').evaluate(el => el.scrollWidth <= el.clientWidth))
    assert.ok(await panel.locator('.directory-meta').first().isVisible())
    await click('文件名')
    assert.deepEqual(await files.allTextContents(), names.slice(0, 100))
    await page.setViewportSize({ width: 1280, height: 800 })
    for (const name of [names[1], names[7]]) await page.getByLabel('选择 ' + name).check()
    const others = names.slice(0, 100).filter(name => name !== names[1] && name !== names[7])
    assert.deepEqual(await files.allTextContents(), [names[1], names[7], ...others])
    await click('文件名')
    assert.deepEqual(await files.allTextContents(), [names[7], names[1], ...others])
    await click('文件名')
    assert.deepEqual(await files.allTextContents(), [names[1], names[7], ...others])
    await click('大小')
    assert.deepEqual(await files.allTextContents(), [names[7], names[1], ...others])
    await page.getByLabel('选择 ' + names[7]).uncheck()
    assert.deepEqual(await files.allTextContents(), [names[1], names[0], ...names.slice(2, 100)])
    await click('清空选择')
    assert.deepEqual(await files.allTextContents(), names.slice(0, 100))
    const search = panel.getByLabel('筛选当前目录')
    await search.fill('sta007.sac')
    assert.deepEqual(await files.allTextContents(), ['STA007.SAC'])
    const single = page.waitForEvent('download')
    await click('数据下载')
    assert.equal((await single).suggestedFilename(), names[7])
    await click('查看波形')
    await page.locator('.wave-chart canvas').first().waitFor()
    assert.equal(await page.getByRole('dialog').getByText(/标定系数|换算为 mV|共用该系数/).count(), 0)
    await page.keyboard.press('Escape')
    await page.getByRole('dialog').waitFor({ state: 'hidden' })
    await search.fill('sta00')
    for (const name of names.slice(7, 9)) await page.getByLabel('选择 ' + name).check()
    const batch = page.waitForEvent('download')
    await click('批量下载')
    assert.match((await batch).suggestedFilename(), /\.zip$/)
    await panel.getByRole('button', { name: /对比波形/ }).click()
    await page.locator('.wave-chart canvas').first().waitFor()
    assert.equal(await page.getByRole('dialog').getByText(/标定系数|换算为 mV|共用该系数/).count(), 0)
    assert.equal(await page.locator('.wave-file-errors').count(), 0)
    await page.keyboard.press('Escape')
    await page.getByRole('dialog').waitFor({ state: 'hidden' })
    await search.fill('late')
    await panel.getByText('没有匹配项').waitFor()
    await writeFile(join(folder, 'late.sac'), '')
    await panel.getByRole('button', { name: '刷新' }).click()
    await panel.getByText('late.sac', { exact: true }).waitFor()
    await click('根目录')
    await panel.getByText('测试 A/').waitFor()
    assert.equal(await search.inputValue(), '')
    await click('文件检索')
    await panel.waitFor({ state: 'hidden' })
    await click('目录索引')
    await panel.getByText('测试 A/').waitFor()
    await click('系统设置')
  })

  await t.test('缓冲目录离线后恢复', async () => {
    await shutdown()
    const detached = join(dir, 'detached')
    await rename(storage, detached)
    await startService()
    assert.equal((await fetch(origin + '/healthz')).status, 503)
    await page.reload()
    await page.getByRole('heading', { name: '采集和归档已暂停' }).waitFor()
    const resume = page.getByRole('button', { name: '保存存储设置' })
    assert.ok(await resume.isEnabled())
    assert.equal(await page.getByLabel('原缓冲目录').count(), 0)
    await resume.click()
    await page.getByText(/请检查当前缓冲目录/).waitFor()
    await rename(detached, storage)
    const resumed = page.waitForResponse(r => r.url() === settingsURL && r.request().method() === 'PUT')
    await resume.click()
    assert.equal((await resumed).status(), 200)
    await page.getByRole('button', { name: '系统设置', exact: true }).first().waitFor()
    assert.equal((await fetch(origin + '/healthz')).status, 200)
    await shutdown()
  })
  assert.deepEqual(errors, [])
})
