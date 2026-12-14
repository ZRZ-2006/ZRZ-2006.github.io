import {createServer} from 'vite'
import {HalfFloatType} from 'three'
import {chromium} from 'playwright'
import {mkdirSync,writeFileSync} from 'node:fs'
import {createHash} from 'node:crypto'
import assert from 'node:assert/strict'
const out='artifacts/wp3'
mkdirSync(out,{recursive:true})
const viewport={width:1920,height:1080},deviceScaleFactor=2
const server=await createServer({server:{host:'127.0.0.1',port:5185,watch:null,hmr:false}})
const cameras='hub,tunnel,george,tatum,exit,floor,hero,face,crowd,parquet,basket,rafters'
const mode=process.env.VIEWS||'tunnel,george,tatum,exit,hub,hub-ui,hero,face,crowd,crowd-second,rafters,basket,floor,parquet,parquet-second,parquet-dry,parquet-sharp,george-hit,tatum-hit,hub-left,hub-right,hub-close,exit-close,tunnel-close,hero-left,face-right,tatum-left,george-right,crowd-right,rafters-right,parquet-close,floor-right,basket-left'
const report={viewport,deviceScaleFactor,scope:'WP3 arena',shots:{},timings:{},uiGate:'pending'}
let browser
try {
  await server.listen()
  const url=server.resolvedUrls.local[0]+'?proof'
  console.log(url)
  browser=await chromium.launch({channel:'chrome',headless:process.argv.includes('--headless')||process.env.HIDDEN==='1',args:[
    '--enable-gpu','--use-angle=d3d11','--ignore-gpu-blocklist','--disable-renderer-backgrounding',
    '--force-high-performance-gpu','--force_high_performance_gpu'
  ]})
  const page=await browser.newPage({viewport,deviceScaleFactor})
  const errors=[]
  page.on('pageerror',e=>{console.error(e.message);errors.push(e.message)})
  page.on('response',r=>{if(r.status()>=400)errors.push(r.url())})
  page.on('console',m=>{
    if(m.type()==='error'||m.type()==='warning')console.log(m.type(),m.text().slice(0,1550))
    if(m.type()==='error'||/GL_INVALID|WebGL: INVALID|context lost/i.test(m.text()))errors.push(m.text())
  })
  await page.goto(url)
  await page.waitForFunction(()=>document.querySelector('#garden.live')||!document.querySelector('#retry').hidden,null,{timeout:100000})
  assert.deepEqual(errors,[])
  report.stage=await page.evaluate(async HalfFloatType=>{
    window.A=(await import('/src/arena-ui.ts')).stadium
    const gl=A.renderer.getContext()
    const warnings=A.renderer.info.programs.filter(p=>gl.getProgramInfoLog(p.program)?.trim()).map(p=>({
      name:p.name|| (gl.getAttachedShaders(p.program)?.some(s=>gl.getShaderSource(s).includes('neuralAttend('))?'N8AO':'unknown'),
      log:gl.getProgramInfoLog(p.program).trim()
    }))
    return {gpu:A.gpu,warnings,render:[A.renderer.domElement.width,A.renderer.domElement.height],
      hdr:A.fx.composer.inputBuffer.texture.type===HalfFloatType&&A.floor.mirror.getRenderTarget().texture.type===HalfFloatType,
      effects:A.fx.composer.passes.slice(2).flatMap(p=>p.effects.map(e=>e.name)),
      players:A.actors.cast.map(a=>({id:a.group.name,bones:Object.keys(a.bones).length,outline:a.outlines.length})),
      fans:A.crowd.seats,flags:A.roof.banners.map(f=>f.userData),passes:A.fx.composer.passes.map(p=>p.name),msaa:A.fx.composer.multisampling,
      mirror:[A.floor.mirror.getRenderTarget().width,A.floor.mirror.getRenderTarget().height]}
  },HalfFloatType)
  console.log(report.stage.gpu,report.stage.fans,report.stage.passes,report.stage.msaa,report.stage.effects)
  assert.deepEqual(report.stage.render,[3840,2160])
  assert.deepEqual(report.stage.mirror,[3840,2160])
  assert.ok(report.stage.hdr)
  assert.equal(report.stage.msaa,4)
  assert.deepEqual(report.stage.passes,['RenderPass','N8AO','EffectPass','EffectPass'])
  assert.deepEqual(report.stage.effects,['DepthOfFieldEffect','BloomEffect','SMAAEffect','TunnelMatte'])
  assert.ok(report.stage.players.length===7 && report.stage.players.every(x=>x.bones>=65&&x.outline>=2))
  assert.ok(report.stage.fans>=4800)
  assert.equal(report.stage.flags.filter(x=>x.personal).length,1)
  assert.equal(report.stage.flags.filter(x=>x.year>0).length,18)
  // Measure uninterrupted rendering as soon as the app is ready. PNG capture
  // pauses submission for seconds per still and lets the GPU clock down.
  for(const id of (process.env.BENCH??cameras).split(',').filter(Boolean)){
    const metrics=await page.evaluate(async ({id,n})=>{
      document.documentElement.setAttribute('data-proof','')
      A.floor.controls.strength.value=1;A.floor.controls.blur.value=1
      A.select(id)
      const times=[],cpu=[]
      let epoch
      for(let i=-60;i<=n;i++){
        const t=await new Promise(requestAnimationFrame)
        epoch??=t
        const a=performance.now()
        A.draw((t-epoch)*.001)
        if(i>=0){times.push(t);cpu.push(performance.now()-a)}
      }
      const intervals=times.slice(1).map((t,i)=>t-times[i])
      const deltas=intervals.toSorted((a,b)=>a-b)
      cpu.sort((a,b)=>a-b)
      return {frames:n,fps:1000*n/(times.at(-1)-times[0]),p50:deltas[n/2],p95:deltas[Math.ceil(n*.95)-1],max:deltas.at(-1),over33:deltas.filter(v=>v>33.4).length,cpu:cpu[n/2],intervals}
    },{id,n:Number(process.env.FRAMES??360)})
    console.log(id,{...metrics,intervals:metrics.intervals.length})
    report.timings[id]=metrics
  }
  for(const id of mode.split(',').filter(Boolean)){
    const m=await page.evaluate(async id=>{
      const [view,variant]=id.split('-')
      document.documentElement.toggleAttribute('data-proof',variant!=='ui')
      A.floor.controls.strength.value=variant==='dry'?0:1
      A.floor.controls.blur.value=variant==='sharp'?0:1
      A.select(view)
      if(variant==='left')A.adjust(-1,-1,1.06)
      if(variant==='right')A.adjust(1,1,1.06)
      if(variant==='close')A.adjust(0,0,.72)
      const t=variant==='second'?1.35:variant==='hit'?.25:0
      A.draw(t)
      await new Promise(requestAnimationFrame)
      const count=A.floor.updates
      const lens=A.draw(t)
      const {calls,triangles}=A.renderer.info.render
      return {calls,triangles,lens,reflected:A.floor.updates-count,fans:A.crowd.visible}
    },id)
    const png=await page.screenshot({path:out+'/'+id+'.png',scale:'device'})
    assert.deepEqual([png.readUInt32BE(16),png.readUInt32BE(20)],[3840,2160])
    console.log(id,m.calls,m.triangles,m.fans,m.reflected,m.lens.distance.toFixed(2))
    assert.ok(m.lens.distance>0 && m.lens.range>0 && m.triangles>10000,id)
    report.shots[id]={...m,sha256:createHash('sha256').update(png).digest('hex')}
  }
  assert.deepEqual(errors,[])
  writeFileSync(out+'/'+(process.env.REPORT||'report')+'.json',JSON.stringify(report,null,2))
  for(const [id,t] of Object.entries(report.timings))assert.ok(t.fps>=59.9&&t.p95<=16.8,id+' missed 60 FPS or 16.8 ms P95')
}finally{await browser?.close();await server.close()}
