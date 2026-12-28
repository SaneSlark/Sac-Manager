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
    await checkSave('保存存储设置', false)
    await mqttQueue.fill('256')
    await checkSave('保存存储设置', true)
    await mqttQueue.fill('128')
    await checkSave('保存存储设置', false)
    await click('填入低频写入配置')
    assert.equal(await page.getByLabel('磁盘写入模式').inputValue(), 'maximum')
    assert.equal(await page.getByLabel('归档总限速（MiB/s）').inputValue(), '20')
    assert.equal(await mqttQueue.inputValue(), '256')
    assert.equal(await page.getByLabel('波形缓存容量（MiB）').inputValue(), '2048')
    await mqttQueue.fill('512')
    await streamQueue.fill('8192')
    const savedQueues = page.waitForResponse(r => r.url() === settingsURL && r.request().method() === 'PUT')
    await click('保存存储设置')
    assert.equal((await savedQueues).status(), 200)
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

  await t.test('JOPENS 台站和手动补采布局', async () => {
    await click('台站状态')
    await click('JOPENS 台站')
    const table = page.getByRole('table', { name: 'JOPENS 实时通道' })
    await table.getByText('SAC 文件数', { exact: true }).waitFor({ state: 'attached' })
    assert.equal(await table.locator('th').count(), 10)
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

  await t.test('目录浏览、分页、筛选、刷新与关闭', async () => {
    const folder = join(storage, '测试 A', '09')
    await mkdir(folder, { recursive: true })
    const names = Array.from({ length: 101 }, (_, i) => 'STA' + String(i).padStart(3, '0') + '.SAC')
    await Promise.all([...names, 'ignored.sac.tmp'].map(name => writeFile(join(folder, name), '')))
    await page.setViewportSize({ width: 1280, height: 800 })
    await click('SAC 文件')
    await click('目录索引')
    const dialog = page.getByRole('dialog', { name: 'SAC 文件目录索引' })
    const files = dialog.locator('.directory-list > div')
    await click('测试 A/')
    await click('09/')
    await dialog.getByText(/101 个 SAC 文件/).waitFor()
    assert.deepEqual(await files.allTextContents(), names.slice(0, 100))
    await dialog.getByRole('button', { name: '下一页' }).click()
    assert.deepEqual(await files.allTextContents(), names.slice(100))
    const search = dialog.getByLabel('筛选当前目录')
    await search.fill('sta007.sac')
    assert.deepEqual(await files.allTextContents(), ['STA007.SAC'])
    await search.fill('late')
    await dialog.getByText('没有匹配项').waitFor()
    await writeFile(join(folder, 'late.sac'), '')
    await dialog.getByRole('button', { name: '刷新' }).click()
    await dialog.getByText('late.sac', { exact: true }).waitFor()
    await click('根目录')
    await dialog.getByText('测试 A/').waitFor()
    assert.equal(await search.inputValue(), '')
    await page.keyboard.press('Escape')
    await dialog.waitFor({ state: 'hidden' })
    await click('目录索引')
    await dialog.getByText('测试 A/').waitFor()
    await page.keyboard.press('Escape')
    await dialog.waitFor({ state: 'hidden' })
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
