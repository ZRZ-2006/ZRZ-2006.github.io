import { chromium } from 'playwright'
import { createServer } from 'vite'
import { mkdirSync, writeFileSync } from 'node:fs'
import assert from 'node:assert/strict'
import { sha256 } from './art-pack.mjs'

const [, , part='razer',mode='rig']=process.argv
const raw=mode==='raw'||mode==='shape'
assert.ok(['razer','tatum','uniform','frames','hat','george','white','hauser','queta','pritchard','lucky'].includes(part))
assert.ok(['raw','shape','study','rig','mascot'].includes(mode))
if(mode==='mascot')assert.equal(part,'lucky')
const input='.local/wp2/'+(mode==='shape'?'studio/'+part+'/shape.glb':raw?'masters/'+part+'.glb':mode==='study'?'studies/'+part+'.glb':'rig/'+part+'.meshopt.glb')
const out='artifacts/wp2/characters/'+part+'-'+mode
mkdirSync(out,{recursive:true})
const report={input,sha256:sha256(input),mode,part,shots:{},viewport:{width:1920,height:1080},dpr:2}
const server=await createServer({server:{host:'127.0.0.1',port:5183,watch:null,hmr:false},optimizeDeps:{
  include:['three','three/addons/loaders/GLTFLoader.js','three/addons/libs/meshopt_decoder.module.js']}})
let browser
try {
  await server.listen()
  browser=await chromium.launch({channel:process.env.CHROME_CHANNEL||'chrome',args:[
    '--enable-gpu','--use-angle=d3d11','--ignore-gpu-blocklist','--force-high-performance-gpu',
    '--force_high_performance_gpu','--disable-renderer-backgrounding']})
  const page=await browser.newPage({viewport:report.viewport,deviceScaleFactor:report.dpr})
  const errors=[]
  page.on('pageerror',e=>{errors.push(e.message);console.error(e.message)})
  page.on('console',m=>{
    if(m.type()==='error'||/No target node|context lost|shader error/i.test(m.text())) {
      errors.push(m.text())
      console.error(m.text().slice(0,350))
    }
  })
  await page.goto(server.resolvedUrls.local[0]+'scripts/character-preview.html?capture&part='+part+(mode==='shape'?'&shape':raw?'&raw':mode==='study'?'&study':''))
  await page.waitForFunction(()=>window.character!==undefined,null,{timeout:100000})
  report.details=await page.evaluate(async()=>{
    await document.fonts.ready
    const {renderer,center,extent,adapter,bones,actions,hat}=character
    return {width:renderer.domElement.width,height:renderer.domElement.height,adapter,
      center:center.toArray(),extent:extent.toArray(),bones:Object.keys(bones).length,
      clips:actions.map(a=>a.getClip().name),cowboy:!!hat}
  })
  console.log(report.details)
  if(mode==='mascot')assert.equal(report.details.bones,3)
  if(mode==='rig') {
    assert.equal(report.details.bones,65)
    assert.equal(report.details.clips.length,8)
    assert.equal(report.details.cowboy,part==='razer')
  }
  const shots={front:{},quarter:{yaw:42},profile:{yaw:90},rear:{yaw:180}}
  if(mode==='mascot'){
    shots.face={aim:[0,.862,.016],span:.32}
    shots.peek={aim:[.046,.8,.017],span:.47,view:'peek'}
  }else if(mode==='study'){
    for(const opts of Object.values(shots)) Object.assign(opts,{aim:[0,1.663,.01],span:.32})
    shots.sideKey={...shots.quarter,yaw:-46,lighting:-1}
  }else if(!raw) {
    Object.assign(shots,{portrait:{view:'face'},'face-key':{yaw:-31,lighting:1,view:'face'},
      'face-fill':{yaw:37,lighting:-1,view:'face'},ear:{yaw:88,view:'face'},
      jersey:{name:'swagger-walk',frame:46,yaw:-10,view:'chest'},
      'walk-rear':{name:'swagger-walk',frame:30,yaw:185,view:'chest'},
      'palm':{name:'high-five-right',frame:26,yaw:16,view:'chest',span:1.135},
      'dap':{name:'star-dap',frame:56,yaw:25,view:'chest',span:1.09},
      cheer:{name:'crowd-cheer',frame:50,span:2.48},jog:{name:'tunnel-jog',frame:12,yaw:35}})
    if(report.details.cowboy) Object.assign(shots,{hat:{view:'face',cowboy:true,yaw:30},
      'hat-back':{view:'face',cowboy:true,yaw:-150}})
  }
  if(process.env.STUDY_SHOTS)Object.assign(shots,JSON.parse(process.env.STUDY_SHOTS))
  for(const [key,options] of Object.entries(shots)) {
    if(process.env.STUDY_ONLY && !process.env.STUDY_ONLY.split(',').includes(key))continue
    const metrics=await page.evaluate(opts=>{
      character.render(opts)
      const {triangles,calls}=character.renderer.info.render
      return {triangles,calls}
    },options)
    assert.ok(metrics.triangles>3000)
    const dest=out+'/'+key+'.png'
    const data=await page.screenshot({path:dest,scale:'device'})
    assert.deepEqual([data.readUInt32BE(16),data.readUInt32BE(20)],[3840,2160])
    report.shots[key]={options,...metrics,sha256:sha256(dest)}
    console.log(key,metrics.triangles)
  }
  if(mode==='shape') {
    const url=await page.evaluate(()=>character.projectionGuide())
    writeFileSync(out+'/guide.png',Buffer.from(url.split(',')[1],'base64'))
    report.guideSha256=sha256(out+'/guide.png')
  }
  if(mode==='rig'&&!process.env.STUDY_ONLY) {
    report.performance=await page.evaluate(async()=>{
      const gaps=[]
      let prev
      for(let i=0;i<=420;++i) {
        const t=await new Promise(requestAnimationFrame)
        character.render({name:'star-dap',frame:((t*.06*.28)%84),view:'chest',yaw:31})
        if(i>60)gaps.push(t-prev)
        prev=t
      }
      gaps.sort((a,b)=>a-b)
      return {speed:.28,samples:gaps.length,fps:gaps.length*1000/gaps.reduce((a,b)=>a+b),
        p95ms:gaps[Math.ceil(.95*gaps.length)-1],over20:gaps.filter(g=>g>20).length}
    })
    console.log(report.performance)
  }
  assert.deepEqual(errors,[])
  writeFileSync(out+(process.env.STUDY_ONLY?'/partial.json':'/report.json'),JSON.stringify(report,null,2)+'\n')
  if(report.performance)assert.ok(report.performance.fps>=59.9&&report.performance.p95ms<=16.8,'60 FPS target missed')
} finally {
  await browser?.close()
  await server.close()
}
