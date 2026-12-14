import {createServer} from 'vite'
import {chromium} from 'playwright'
import {mkdirSync,writeFileSync} from 'node:fs'
import {createHash} from 'node:crypto'
import assert from 'node:assert/strict'

const root='artifacts/wp4/'
mkdirSync(root,{recursive:true})
const viewport={width:1920,height:1080},deviceScaleFactor=2
const report={viewport,deviceScaleFactor,scope:'WP4',shots:{},pending:['WP5 labels','WP6 player card and turntable']}
const server=await createServer({server:{port:5190,host:'127.0.0.1',watch:null,hmr:false},
  optimizeDeps:{include:['three-mesh-bvh']}})
await server.listen()
const b=await chromium.launch({channel:'chrome',headless:process.argv.includes('--headless'),args:['--force-high-performance-gpu',
  '--force_high_performance_gpu','--enable-gpu','--use-angle=d3d11','--disable-renderer-backgrounding']})
try{
  const errors=[]
  const p=await b.newPage({viewport,deviceScaleFactor})
  p.on('pageerror',e=>{console.error(e.message);errors.push(e.message)})
  p.on('console',m=>{if(['error','warning'].includes(m.type()))errors.push(m.text().slice(0,400))})
  p.on('response',r=>{if(r.status()>=400)errors.push(r.url())})
  await p.goto(server.resolvedUrls.local[0]+'?proof=intro')
  await p.waitForFunction(()=>document.querySelector('#garden.live')||!document.getElementById('retry').hidden,null,{timeout:120000})
  assert.deepEqual(errors,[])
  report.stage=await p.evaluate(async()=>{
    const {stadium,seekPreview}=await import('/src/arena-ui.ts')
    window.draw=seekPreview;window.stage=stadium
    const {renderer,crowd,floor,roof,fx,gpu}=stadium
    const mirror=floor.mirror.getRenderTarget()
    return {gpu,render:[renderer.domElement.width,renderer.domElement.height],samples:fx.composer.multisampling,
      fans:crowd.seats,gold:roof.banners.filter(o=>o.userData.personal).length,green:roof.banners.filter(o=>!o.userData.personal).length,
      mirror:[mirror.width,mirror.height],passes:fx.composer.passes.flatMap(p=>p.effects?.map(e=>e.name)??p.name)}
  })
  const {stage}=report
  assert.deepEqual(stage.render,[3840,2160])
  assert.deepEqual(stage.mirror,stage.render)
  assert.deepEqual(stage.passes,['RenderPass','N8AO','DepthOfFieldEffect','BloomEffect','SMAAEffect','TunnelMatte'])
  assert.deepEqual([stage.samples,stage.fans,stage.gold,stage.green],[4,4897,1,18])
  if(process.argv.includes('--video')){
    const {record}=await import('./intro-video.mjs')
    await record(p,root)
  }else{
    const check=await p.evaluate(async()=> (await import('/scripts/intro-contact.mjs')).inspectIntro(stage))
    writeFileSync(root+'strikes.json',JSON.stringify(check,null,2))
    const {track,hands,taps}=check
    assert.equal(track.length,1378)
    assert.equal(hands.length,8);assert.equal(taps.length,14)
    for(const h of hands){
      assert.ok(h.gap<.6&&h.min>.01,h.name+' '+h.kind+' surfaces')
      assert.ok(h.heads.flat().every(x=>Math.abs(x)<.8)&&h.palms.every(x=>Math.abs(x)<.83),h.name+' framing')
      assert.ok(h.floor.every(y=>Math.abs(y-.003)<.001))
      assert.ok(Math.abs(h.frame-(h.kind==='knuckles'?56:26))<1e-5)
      if(h.kind==='palm'&&['tatum','george'].includes(h.name)){
        assert.ok(Math.abs(h.speed-.28)<1e-5&&Math.abs(h.back-1.45)<1e-5)
        assert.ok(Math.abs(h.mm-68)<.001&&Math.abs(Math.abs(h.roll)-4.5)<.001)
      }
    }
    const palms=hands.filter(h=>h.kind==='palm')
    assert.deepEqual(palms.map(h=>Math.sign(h.shoulder)),[-1,1,-1,1,1,-1])
    assert.ok(taps.every(a=>a.hit<1&&a.min>.01),'Front row clearance')
    const minTread=Math.min(...track.map(k=>k.low[1]))
    const head=Math.max(...track.flatMap(k=>k.head.slice(0,2).map(Math.abs)))
    console.log('Path',track.length,'poses, lowest tread',minTread,'head limit',head)
    assert.ok(minTread>=-.00015&&head<.82)
    assert.ok(track.every((s,i)=>!i||s.x>=track[i-1].x-1e-6),'Runner reversed')
    assert.ok(Math.abs(Math.min(...track.map(k=>k.mm))-22)<.05)
    const end=track.at(-1)
    assert.ok(Math.hypot(end.eye[0],end.eye[1]-21.5,end.eye[2]-33.5)<.0001,'Panorama seam')
    report.check={minTread,head,samples:track.length,hands:hands.map(h=>h.gap),fans:taps.map(t=>t.hit)}
    const shots={
      tunnel:0,walk:.94,white:2.17,pritchard:3.57,hauser:4.97,queta:6.37,
      'george-in':7.88,george:8.53,'george-spark':8.73,'george-fist':hands[5].time,
      'tatum-in':10.85,tatum:11.35,'tatum-spark':11.56,'tatum-fist':hands[7].time,
      light:12.95,exit:13.29,'fan-right':taps[5].t,'fan-left':taps[10].t,
      tilt:15.14,approach:16.1,center:16.94,pivot:17.49,front:18.2,salute:18.81,
      lineup:20.2,crane:21.08,spiral:21.68,high:22.26,panorama:22.95
    }
    for(const [id,t] of Object.entries(shots)){
      const data=await p.evaluate(async t=>{
        draw(t)
        await new Promise(requestAnimationFrame)
        const count=stage.floor.updates
        const {frame,beat,lens}=draw(t)
        const {eye,at,mm,roll}=frame
        const {sim,x,speed}=beat
        const gl=stage.renderer.getContext()
        return {t,x,sim,speed,mm,roll,eye:eye.toArray(),at:at.toArray(),lens,
          player:beat.cue?.id,mirror:stage.floor.updates-count,subtitle:beat.subtitle,error:gl.getError()}
      },t)
      const png=await p.screenshot({path:root+id+'.png',scale:'device'})
      assert.deepEqual([png.readUInt32BE(16),png.readUInt32BE(20)],[3840,2160])
      assert.ok(data.error===0&&data.lens.distance>0,id)
      if(t>13&&id!=='tilt')assert.equal(data.mirror,1,id+' reflection')
      report.shots[id]={...data,sha256:createHash('sha256').update(png).digest('hex')}
      console.log(id,t.toFixed(3),data.mm.toFixed(1),data.speed.toFixed(2))
    }
    assert.deepEqual(errors,[])
    writeFileSync(root+'report.json',JSON.stringify(report,null,2))
  }
  assert.deepEqual(errors,[])
}finally{await b.close();await server.close()}
