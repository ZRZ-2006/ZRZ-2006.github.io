import assert from 'node:assert/strict'
import { mkdirSync, readFileSync } from 'node:fs'
import { chromium } from 'playwright'
import { createServer } from 'vite'

const server = await createServer({ server: { host: '127.0.0.1', port: 5173 } })
let browser
try {
  await server.listen()
  const url = server.resolvedUrls.local[0]
  console.log('Vite', url)
  browser = await chromium.launch({ channel: process.env.CHROME_CHANNEL || 'chrome',
    headless: process.env.HIDDEN==='1', args:['--enable-gpu','--force-high-performance-gpu','--force_high_performance_gpu'] })
  const page = await browser.newPage({ viewport: { width:1920, height:1080 }, deviceScaleFactor:2 })
  const failures = []
  page.on('pageerror', e => failures.push(e.message))
  page.on('response', res => { if (res.status() >= 400) failures.push(res.url()) })
  page.on('request', req => {
    const local = req.url().startsWith(url) || req.url().startsWith('blob:'+url)
    if (req.resourceType() === 'media' || !local) failures.push(req.url())
  })
  mkdirSync('artifacts/wp3/controls', { recursive:true })
  await page.goto(url+'?inspect=1&view=hub')
  await page.waitForSelector('#garden.live', { timeout:100000 })
  const original = await page.evaluate(() => performance.timeOrigin)
  const locale = page.locator('#locale')
  const index = await page.evaluate(async () => {
    const { readAudioIndex } = await import('/src/content/index.ts')
    return readAudioIndex()
  })
  assert.deepEqual(index, JSON.parse(readFileSync('public/audio/available.json', 'utf8')))
  for (const lang of ['zh-CN','en']) {
    assert.equal(await page.locator('html').getAttribute('lang'), lang)
    assert.equal(await page.locator('#resume').getAttribute('href'), '/resume.pdf')
    assert.equal(await page.locator('#github').getAttribute('href'), 'https://github.com/ZRZ-2006')
    assert.equal(await page.locator('#email').getAttribute('href'), 'mailto:ruizezhang@hust.edu.cn')
    assert.match(await page.locator('#education').innerText(), lang === 'en' ? /Huazhong/ : /华中科技大学/)
    await page.evaluate(async () => {
      await document.fonts.ready
      await document.fonts.load('16px "Garden Serif SC"', '南山忆')
    })
    assert.equal(await page.evaluate(() => performance.timeOrigin), original)
    assert.ok(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth &&
      document.documentElement.scrollHeight <= innerHeight))
    assert.equal(await page.locator('#camera span').textContent(),lang==='en'?'Arena':'全景')
    await page.click('#camera')
    assert.equal(await page.locator('#angles button:visible').count(),12)
    assert.ok(await page.locator('#angles button').evaluateAll(els=>els.every(e=>e.scrollWidth<=e.clientWidth)))
    const png = await page.screenshot({ path:'artifacts/wp3/controls/' + lang + '.png', scale:'device' })
    assert.deepEqual([png.readUInt32BE(16),png.readUInt32BE(20)], [3840,2160])
    await page.keyboard.press('Escape')
    assert.equal(await page.locator('#camera').getAttribute('aria-expanded'),'false')
    console.log(lang, '3840 × 2160', await page.title())
    if (lang === 'zh-CN') await locale.click()
  }
  await page.click('#camera')
  await page.click('#angles button[data-angle=face]')
  assert.equal(await page.locator('#camera span').textContent(),'Portrait')
  const camera = () => page.evaluate(async ()=>(await import('/src/arena-ui.ts')).stadium.camera.position.toArray())
  await page.waitForFunction(()=>document.querySelector('#camera small').textContent.startsWith('06'))
  await page.waitForFunction(async ()=>(await import('/src/arena-ui.ts')).stadium.camera.fov===26)
  const before = await camera()
  await page.mouse.move(720,500)
  await page.mouse.down()
  await page.mouse.move(1040,560,{steps:5})
  await page.mouse.up()
  await page.mouse.wheel(0,-120)
  await page.waitForFunction(async ()=>(await import('/src/arena-ui.ts')).stadium.camera.position.z<1.1)
  assert.notDeepEqual(before,await camera())
  await page.mouse.dblclick(1040,560)
  await page.waitForFunction(async ()=>(await import('/src/arena-ui.ts')).stadium.camera.position.z>1.2)
  assert.deepEqual(before,await camera())
  await page.keyboard.press('ArrowRight')
  assert.equal(await page.locator('#camera span').textContent(),'Tunnel')
  await page.click('#prev')
  assert.equal(await page.locator('#camera span').textContent(),'Portrait')
  await page.keyboard.press('Escape')
  assert.equal(await page.locator('#camera span').textContent(),'Arena')
  await page.reload()
  await page.waitForSelector('#garden.live', { timeout:100000 })
  await page.locator('html[lang=en]').waitFor()
  await locale.click()
  await page.locator('html[lang=zh-CN]').waitFor()
  assert.deepEqual(failures, [])
  console.log('Arena cameras, orbit, zoom, reset, language persistence, contacts and silent startup OK')
} finally {
  await browser?.close()
  await server.close()
}
