import assert from 'node:assert/strict'
import { spawn, execFileSync } from 'node:child_process'
import { mkdtemp, rename, rm } from 'node:fs/promises'
import { once } from 'node:events'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { fileURLToPath } from 'node:url'
import { setTimeout as delay } from 'node:timers/promises'
import { chromium } from 'playwright-core'

const dir = await mkdtemp(join(tmpdir(), 'sac-browser-'))
const exe = join(dir, process.platform === 'win32' ? 'SacManager.exe' : 'SacManager')
const root = fileURLToPath(new URL('../../', import.meta.url))
const origin = 'http://127.0.0.1:8080'
let browser, server, exited
let output = ''
try {
  execFileSync('go', ['build', '-o', exe, './service/cmd/SacManager'], { cwd: root })
  async function startService() {
    output = ''
    server = spawn(exe, [], { cwd: dir, windowsHide: true, env: { ...process.env, GIN_MODE: 'release', SAC_DOCKER: '0' } })
    exited = once(server, 'exit')
    server.stderr.on('data', chunk => { output += chunk })
    for (let i = 0; i < 150 && server.exitCode === null && !output.includes('Web listening'); i++) await delay(100)
    if (!output.includes('Web listening')) throw Error('Temporary service failed to start. Check that port 8080 is available.')
  }
  await startService()
  const initial = output.match(/first login\): (\S+)/)[1]
  browser = await chromium.launch({ channel: 'chrome', headless: true })
  const page = await browser.newPage()
  const errors = []
  page.on('pageerror', e => errors.push(e.message))
  page.on('dialog', dialog => dialog.accept())
  page.setDefaultTimeout(12000)
  const click = label => page.getByRole('button', { name: label, exact: true }).first().click()
  await page.goto(origin + '/#storage')
  await page.fill('#admin-username', 'admin')
  await page.fill('#admin-password', initial)
  await page.click('.login-submit')
  await page.fill('#new-password', 'browser-test-pass')
  await page.fill('#confirm-password', 'browser-test-pass')
  await page.click('.login-submit')
  await click('运行总览')
  const jopensStatus = page.getByRole('heading', { name: /JOPENS 运行状态/ })
  await jopensStatus.waitFor()
  await click('系统设置')
  await click('运行状态')
  await page.getByRole('heading', { name: '归档位置运行状态' }).waitFor()
  assert.equal(await jopensStatus.count(), 0)
  assert.equal(await page.getByRole('button', { name: '备份与恢复' }).count(), 0)
  const headers = { Authorization: 'Basic ' + Buffer.from('admin:browser-test-pass').toString('base64') }
  const settingsURL = origin + '/api/settings'
  await click('存储设置')
  await page.waitForFunction(input => input.value !== '', await page.getByLabel('归档等待期', { exact: true }).elementHandle())
  assert.equal(await page.getByLabel('归档等待期', { exact: true }).inputValue(), '24h')
  assert.equal(await page.getByLabel('MQTT 迟到接收时限', { exact: true }).inputValue(), '720h')
  const mqttQueue = page.getByLabel('MQTT 接收队列（MiB）')
  const streamQueue = page.getByLabel('JOPENS 接收队列（包）')
  assert.equal(await mqttQueue.inputValue(), '128')
  assert.equal(await streamQueue.inputValue(), '4096')
  await mqttQueue.fill('512')
  await streamQueue.fill('8192')
  const savedQueues = page.waitForResponse(r => r.url() === settingsURL && r.request().method() === 'PUT')
  await click('保存存储设置')
  assert.equal((await savedQueues).status(), 200)
  const queues = await (await fetch(settingsURL, { headers })).json()
  assert.equal(queues.mqtt_queue_mib, 512)
  assert.equal(queues.jopens_queue_packets, 8192)
  await click('服务与账号')
  await page.waitForFunction(input => input.value !== '', await page.getByLabel('服务 ID').elementHandle())
  assert.equal(await page.getByLabel('允许超前时长').inputValue(), '5m')
  assert.equal(await page.getByLabel('在线判定时长').inputValue(), '1m')
  assert.equal(await page.getByText(/通道映射|采集器映射|协议映射/).count(), 0)
  assert.equal(await page.getByText(/RAW 排列/).count(), 0)
  await page.getByLabel('服务 ID').fill('Changed')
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
  await click('台站状态')
  await click('JOPENS 台站')
  const table = page.getByRole('table', { name: 'JOPENS 实时通道' })
  await table.getByText('SAC 文件数', { exact: true }).waitFor({ state: 'attached' })
  assert.equal(await table.locator('th').count(), 10)
  assert.equal(await table.getByText('冲突点次').count(), 0)
  assert.equal(await page.getByText('仅看本小时有冲突的通道').count(), 0)
  await click('系统设置')
  await click('JOPENS')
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
  assert.deepEqual(errors, [])
  await fetch(origin + '/api/admin/shutdown', { method: 'POST', headers })
  await Promise.race([exited, delay(10000).then(() => { throw Error('shutdown timeout') })])
  const storage = join(dir, 'storage')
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
  assert.deepEqual(errors, [])
  await fetch(origin + '/api/admin/shutdown', { method: 'POST', headers })
  console.log('Settings and buffer recovery browser checks passed')
} finally {
  await browser?.close()
  if (server && server.exitCode === null) {
    await Promise.race([exited, delay(1500)])
    if (server.exitCode === null) server.kill()
    await exited
  }
  await rm(dir, { recursive: true, force: true, maxRetries: 3 })
}
