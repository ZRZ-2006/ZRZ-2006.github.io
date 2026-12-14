import assert from 'node:assert/strict'
import { chromium } from 'playwright'
import { createServer } from 'vite'
import { copyFileSync, mkdirSync, writeFileSync } from 'node:fs'
import { makeReview } from './art-review.mjs'
import { review, sha256 } from './art-pack.mjs'
import { auditArt } from './art-audit.mjs'

const {metrics,portrait}=await auditArt()
const pages=makeReview()
mkdirSync(review+'/refs',{recursive:true})
for(const file of ['george.png','white.png','pritchard.png','hauser.png','queta.png','lucky-arena.jpg']) {
  copyFileSync('../角色参考核验/images/'+file,review+'/refs/'+file)
}
console.log('Material checks OK')
const server=await createServer({server:{watch:null,hmr:false,host:'127.0.0.1',port:5182},
  optimizeDeps:{include:['three']}})
let browser
try {
  await server.listen()
  const base=server.resolvedUrls.local[0]+review+'/'
  const headed=process.argv.includes('--headed')
  browser=await chromium.launch({headless:!headed,channel:process.env.CHROME_CHANNEL||'chrome',args:[
    '--enable-gpu','--use-angle=d3d11','--force-high-performance-gpu','--force_high_performance_gpu',
    '--ignore-gpu-blocklist','--disable-renderer-backgrounding']})
  const viewport={width:1920,height:1080}, deviceScaleFactor=2
  const page=await browser.newPage({viewport,deviceScaleFactor})
  const errors=[]
  page.on('console',msg=>{if(msg.type()==='error') errors.push(msg.location().url+' '+msg.text())})
  page.on('response',r=>{if(r.status()>=400) errors.push(r.status()+' '+r.url())})
  page.on('pageerror',e=>errors.push(e.message))
  const report={scope:'WP2 static art and isolated PBR sample only',viewport,deviceScaleFactor,
    browserMode:headed?'headed':'headless',characterGate:'pending',arenaGate:'pending',metrics,portrait,shots:{}}
  async function capture(id) {
    const path=review+'/'+id+'.png'
    const bytes=await page.screenshot({path,scale:'device',timeout:30000})
    assert.deepEqual([bytes.readUInt32BE(16),bytes.readUInt32BE(20)],[3840,2160])
    console.log(id,bytes.length)
    report.shots[id]=sha256(path)
  }
  for(const id of pages) {
    await page.goto(base+id+'.html')
    const bounds=await page.evaluate(async()=>{
      await Promise.all([...document.images].map(img=>img.decode()))
      await document.fonts.ready
      const section=document.querySelector('section')
      const [header,title,body]=section.children
      const rect=x=>x.getBoundingClientRect()
      const footer=rect(section.querySelector('footer'))
      const last=rect(section.lastElementChild.previousElementSibling)
      return {font:document.fonts.check('16px Anton'),gap:footer.top-last.bottom,
        titleGap:rect(body).top-rect(title).bottom,headerGap:rect(title).top-rect(header).bottom,
        overflow:section.scrollWidth-section.clientWidth,edge:footer.bottom}
    })
    assert.ok(bounds.font && bounds.gap>=-1 && bounds.titleGap>=0 && bounds.headerGap>=0 &&
      bounds.overflow===0 && bounds.edge<1080,id+' '+JSON.stringify(bounds))
    await capture(id)
  }
  await page.goto(base+'proof.html')
  const gpu=await page.evaluate(async()=>{
    window.proof=await window.proofReady
    return [proof.adapter,document.querySelector('canvas').width,document.querySelector('canvas').height]
  })
  assert.deepEqual(gpu.slice(1),[3840,2160])
  report.adapter=gpu[0]
  for(const id of ['oblique','repeat']) {
    await page.evaluate(top=>proof.render(0,top),id==='repeat')
    await capture(id)
  }
  report.performance=await page.evaluate(()=>proof.measure())
  console.log(report.adapter,report.performance)
  assert.deepEqual(errors,[])
  writeFileSync(review+'/report.json',JSON.stringify(report,null,2)+'\n')
  assert.ok(report.performance.samples===360 && report.performance.meanFps>=59.9 && report.performance.p95ms<=16.8,
    '60 FPS gate failed for parquet study')
} finally {
  await browser?.close()
  await server.close()
}
