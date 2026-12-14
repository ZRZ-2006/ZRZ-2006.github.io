import assert from 'node:assert/strict'
import { mkdirSync, writeFileSync, readFileSync } from 'node:fs'
import { createHash } from 'node:crypto'
import { chromium } from 'playwright'
import { createServer } from 'vite'

const partner=process.env.WP2_PARTNER
const headed=process.argv.includes('--headed')
if(partner)assert.ok(JSON.parse(readFileSync('src/content/roster.json')).some(p=>p.id===partner))
const output = partner?'artifacts/wp2/characters/razer-'+partner:'artifacts/wp1'
assert.ok(!process.env.MEASURE_ONLY || !process.argv.includes('--video'),'Video requires a complete screenshot run')
mkdirSync(output,{recursive:true})
const shots = [
  ['walk-rear','swagger-walk',30,'rear'],
  ['walk-front','swagger-walk',52],
  ['left','high-five-left',26,'pair'],
  ['right','high-five-right',26,'pair'],
  ['open-left','high-five-left',17,'palm'],
  ['open-right','high-five-right',17,'palm'],
  ['left-hand','high-five-left',26,'detail'],
  ['right-hand','high-five-right',26,'detail'],
  ['dap','star-dap',26,'pair'],
  ['dap-hand','star-dap',26,'detail'],
  ['tap','star-dap',56,'pair'],
  ['tap-hand','star-dap',56,'detail'],
  ['cheer','crowd-cheer',50],
  ['clap','clapping',34],
  ['clap-hand','clapping',34,'detail'],
  ['turn','turnaround-fist-pump',29],
  ['salute','turnaround-fist-pump',103],
  ['salute-hand','turnaround-fist-pump',103,'detail'],
  ['jog','tunnel-jog',12]
]
const audit = JSON.parse(readFileSync('.local/rig/audit.json','utf8'))
const digest = name => createHash('sha256').update(readFileSync('.local/rig/'+name+'.meshopt.glb')).digest('hex')
assert.equal(audit.packedSha256,digest('library'))
assert.equal(audit.motionSha256,digest('motions'))
const server = await createServer({server:{host:'127.0.0.1',port:5181,watch:null,hmr:false},
  optimizeDeps:{include:['three','three/addons/loaders/GLTFLoader.js','three/addons/utils/SkeletonUtils.js',
    'three/addons/libs/meshopt_decoder.module.js','three-mesh-bvh']}})
let browser
try {
  await server.listen()
  const url = server.resolvedUrls.local[0]+'scripts/rig-preview.html?capture'+(partner?'&partner='+partner:'')
  console.log(url)
  browser = await chromium.launch({headless:!headed,channel:process.env.CHROME_CHANNEL||'chrome',args:[
    '--enable-gpu','--use-angle=d3d11','--ignore-gpu-blocklist','--disable-renderer-backgrounding',
    ...(process.env.RIG_GPU==='default'?[]:['--force-high-performance-gpu','--force_high_performance_gpu']),
  ]})
  const page = await browser.newPage({viewport:{width:1920,height:1080},deviceScaleFactor:2})
  const failures = []
  page.on('pageerror',e=>{failures.push(e.message); console.error(e)})
  page.on('console',m=>{
    if (m.type()==='error'||m.type()==='warning') console.log(m.type(),m.text().slice(0,280))
    if (m.type()==='error'||/No target node|THREE.WebGLProgram/.test(m.text())) failures.push(m.text())
  })
  await page.goto(url)
  await page.waitForFunction(()=>!!window.studio,null,{timeout:90000})
  console.log(await page.evaluate(()=>[studio.adapter, ...studio.actors.map(a=>[Object.keys(a.bones).length,a.body.name])]))
  const report = {packedSha256:audit.packedSha256,motionSha256:audit.motionSha256,
    shots:process.env.MEASURE_ONLY?[]:shots,viewport:[1920,1080],dpr:2,
    browserMode:headed?'headed':'headless',images:{}}
  if(partner) {
    delete report.packedSha256
    report.cast=await page.evaluate(()=>studio.actors.map(a=>({height:a.height,factor:a.factor})))
    for(const [i,id] of ['razer',partner].entries()) {
      const hash=digest('../wp2/rig/'+id)
      assert.equal(hash,JSON.parse(readFileSync('.local/wp2/rig/'+id+'.json')).modelSha256)
      Object.assign(report.cast[i],{id,sha256:hash})
    }
  }
  assert.deepEqual(await page.evaluate(()=>[studio.renderer.domElement.width,studio.renderer.domElement.height]),[3840,2160])
  report.metrics = await page.evaluate(async () => {
    const {inspect} = await import('/scripts/rig-contact.mjs')
    return inspect(studio)
  })
  for (const [name,{maxDegrees,armPeak,rootErrorMm,contact}] of Object.entries(report.metrics)) {
    console.log(name,maxDegrees.toFixed(2),armPeak.toFixed(2),rootErrorMm.toFixed(3),contact??'')
  }
  for (const [id,name,frame,view] of report.shots) {
    await page.evaluate(([name,frame,view])=>{studio.select(name,view);studio.render(frame)},[name,frame,view])
    const png = await page.screenshot({path:output+'/'+id+'.png',scale:'device'})
    assert.deepEqual([png.readUInt32BE(16),png.readUInt32BE(20)],[3840,2160])
    report.images[id]=createHash('sha256').update(png).digest('hex')
    console.log(id, png.length)
  }
  report.performance = await page.evaluate(async()=>[
    await studio.benchmark('star-dap'),await studio.benchmark('star-dap','full'),
  ])
  console.log(report.performance)
  assert.deepEqual(failures,[])
  writeFileSync(output+(process.env.MEASURE_ONLY?'/measure.json':'/report.json'),JSON.stringify(report,null,2))
  for (const clip of audit.clips) {
    const m = report.metrics[clip.name]
    assert.ok(m.maxDegrees>1 && m.maxDegrees<20,'Check arm movement in '+clip.name)
    assert.ok(m.rootErrorMm<.1,'Unexpected root travel in '+clip.name)
    assert.ok(m.minSoleMm>=0 && m.minSoleMm<1,'Check ground contact in '+clip.name)
    if (clip.name!=='tunnel-jog') assert.ok(m.maxSoleMm<1,'Floating shoes in '+clip.name)
    if(partner&&clip.partner)assert.ok(m.guestSoleMm[0]>=0&&m.guestSoleMm[1]<1,'Second actor ground contact')
    if (clip.partner || clip.markers.beats) {
      assert.ok(m.contact.samples===4*(clip.frames-1)+1)
      assert.deepEqual(m.contact.intersections,[],'Intersecting hands in '+clip.name)
      assert.deepEqual(m.contact.stray,[],'Unexpected contact in '+clip.name)
      assert.ok(m.contact.hits.every(hit=>hit.gapMm>0 && hit.gapMm<.5),'Hand gap in '+clip.name)
      assert.deepEqual(m.contact.hits.map(h=>h.frame),Object.values(clip.markers).flat())
    }
  }
  assert.ok(report.metrics['turnaround-fist-pump'].armPeak>1.7)
  for (const perf of report.performance) {
    assert.ok(perf.fps>=59.9 && perf.p95Ms<=16.8,'60 FPS gate failed for '+perf.mode)
  }
  if (process.argv.includes('--video')) {
    const {recordMotion} = await import('./rig-video.mjs')
    await recordMotion(page,output)
    assert.deepEqual(failures,[])
    if(!partner)await import('./rig-review.mjs')
  }
} finally {
  await browser?.close()
  await server.close()
}
