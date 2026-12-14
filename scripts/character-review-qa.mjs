import {chromium} from 'playwright'
import {pathToFileURL,fileURLToPath} from 'node:url'
import {resolve} from 'node:path'
import {statSync} from 'node:fs'
import assert from 'node:assert/strict'
const dir=resolve('artifacts/wp2/characters')
const browser=await chromium.launch({channel:process.env.CHROME_CHANNEL||'chrome'})
try {
  const page=await browser.newPage({viewport:{width:1920,height:1080},deviceScaleFactor:2})
  const errors=[]
  page.on('pageerror',e=>errors.push(e.message))
  page.on('requestfailed',r=>{if(!r.url().endsWith('.mp4'))errors.push(r.url())})
  await page.goto(pathToFileURL(dir+'/index.html').href)
  const links=await page.locator('a').evaluateAll(a=>a.map(e=>e.href))
  for(const link of links)assert.ok(statSync(fileURLToPath(link)).size>100,link)
  assert.equal(await page.locator('a[href$=".png"]').count(),232)
  const audit=await page.evaluate(async()=>{
    await document.fonts.ready
    const players=[...document.querySelectorAll('video')]
    const footage=[]
    for(const clip of players) {
      clip.muted=true
      clip.closest('.movie').querySelector('button').click()
      await new Promise((resolve,reject)=>{
        const timer=setTimeout(()=>reject(new Error('No frame in '+clip.src)),12000)
        clip.requestVideoFrameCallback(()=>{clearTimeout(timer);resolve()})
      })
      clip.pause()
      if(!clip.controls||!clip.closest('.movie').querySelector('button').hidden)throw Error('Playback controls unavailable')
      footage.push([clip.videoWidth,clip.videoHeight,clip.duration])
    }
    const images=[...document.images]
    for(const image of images)image.loading='eager'
    await Promise.all(images.map(i=>i.decode()))
    return {images:images.length,footage}
  })
  assert.equal(audit.footage.length,2)
  for(const [w,h,t] of audit.footage)assert.ok(w===1920&&h===1080&&Math.abs(t-998/60)<.02)
  assert.equal(audit.images,232)
  // Return to the page as opened from disk, with both original posters visible.
  await page.reload()
  await page.waitForFunction(()=>[...document.querySelectorAll('video')].every(v=>v.readyState>=1 && v.duration>16))
  await page.evaluate(async()=>{
    await document.fonts.ready
    await Promise.all([...document.querySelectorAll('video')].map(v=>{
      const image=new Image()
      image.src=v.poster
      return image.decode()
    }))
    await Promise.all([...document.querySelectorAll('.hero')].map(i=>{
      i.loading='eager'
      return i.decode()
    }))
  })
  for(const [width,height] of [[1920,1080],[390,844]]) {
    await page.setViewportSize({width,height})
    for(const state of [true,false]) {
      const size=await page.evaluate(open=>{
        document.querySelectorAll('details').forEach(d=>d.open=open)
        return document.documentElement.scrollWidth
      },state)
      assert.equal(size,width)
    }
    const bytes=await page.screenshot({path:dir+'/review-'+width+'.png',scale:'device'})
    assert.deepEqual([bytes.readUInt32BE(16),bytes.readUInt32BE(20)],[width*2,height*2])
    if(width===1920) {
      await page.locator('.players').screenshot({path:dir+'/lineup.png',scale:'device'})
      await page.evaluate(()=>window.scrollTo(0,0))
    }
  }
  assert.deepEqual(errors,[])
  console.log('Verified',links.length,'offline links',audit)
} finally {
  await browser.close()
}
