import {writeFileSync} from 'node:fs'
import {createHash} from 'node:crypto'
import assert from 'node:assert/strict'
import {p,server,b,url,out,ids,start,frame,wait,errors,report,viewport} from './hub-browser.mjs'
const suite=process.argv.includes('--sections')?await import('./sections-qa.mjs'):null
Object.assign(report,{shots:{},action:{},checks:[]})
const photo=async id=>{
 await frame()
 const png=await p.screenshot({path:out+id+'.png',scale:'device'})
 assert.deepEqual([png.readUInt32BE(16),png.readUInt32BE(20)],[3840,2160])
 report.shots[id]={
  sha:createHash('sha256').update(png).digest('hex'),
  ...await p.evaluate(()=>({mode:document.querySelector('#garden').dataset.screen,locale:document.documentElement.lang,
    target:document.querySelector('#drawer').dataset.section,eye:window.A?.camera.position.toArray()}))
 }
 console.log('Captured',id)
}
const en=['ABOUT ME','RESEARCH','PROJECTS','HONORS','EXPERIENCE','MUSIC','BASKETBALL','RESUME']
const zh=['关于我','科研','竞赛项目','获奖情况','实习经历','关于音乐','关于篮球','简历']
const pin=k=>p.locator('[data-zone='+k+']')
async function inspectGrid(lang,width=1920,height=1080){
  await p.setViewportSize({width,height})
  await frame()
  const info=await p.evaluate(async()=>{
    const pins=[...document.querySelectorAll('.pin')],labels=pins.map(n=>n.dataset.zone)
    let minGap=Infinity,closest='',frames=0,checks=0
    const next=()=>new Promise(requestAnimationFrame)
    const issues=new Map()
    function check(ok,detail){if(!ok&&!issues.has(detail))issues.set(detail,[i,zoom,pitch])}
    const w=innerWidth,h=innerHeight,k=Math.min(w/1920,h/1080),ox=.5*w-960*k,oy=.5*h-540*k
    let i,zoom,pitch
    for(zoom of [1,.9])for(pitch of [-.028,.018])for(i=-10;i<=10;i++){
      A.select('hub');A.adjust(i*.049,pitch,zoom)
      A.flight.pointer.set(Math.cos(i*.7),Math.sin(i*.65))
      await next()
      frames++
      const rects=pins.map(n=>n.getBoundingClientRect())
      for(const [j,r] of rects.entries()){
        const id=labels[j],x=r.x+r.width*.5,y=r.y+r.height*.5
        const {hit,tip,pin,halo}=A.guides.points[id]
        check(Math.abs(x-pin.x*k-ox)<.55&&Math.abs(y-pin.y*k-oy)<.55,id+' projection drift')
        check(r.left>3&&r.right<w-3&&r.top>h*.083&&r.bottom<h*.91,id+' bounds')
        check(pins[j].contains(document.elementFromPoint(x,y)),id+' obstructed')
        check(pins[j].scrollWidth<=pins[j].clientWidth+1,id+' width')
        for(let l=0;l<j;l++){
          const a=rects[l]
          const d=Math.max(r.left-a.right,a.left-r.right,r.top-a.bottom,a.top-r.bottom)
          if(d<minGap){minGap=d;closest=id+' / '+labels[l]}
          check(d>7*k,'collision '+id+' / '+labels[l])
        }
        const hx=hit.x*k+ox,hy=hit.y*k+oy
        const other=A.guides.pick(A.camera,hx/w,hy/h)
        check(other===id,id+' intercepted by '+other)
        const center=halo.clone().project(A.camera)
        const pulse=A.guides.pick(A.camera,(center.x+1)/2,(1-center.y)/2)
        check(pulse===id,id+' halo intercepted by '+pulse)
        for(const dest of [hit,tip]){
          const el=document.elementFromPoint(dest.x*k+ox,dest.y*k+oy)
          check(el===A.renderer.domElement,id+' overlay '+(el?.id||el?.tagName))
        }
        checks++
      }
    }
    A.select('hub');A.flight.pointer.set(0,0)
    return {frames,checks,minGap,closest,issues:[...issues]}
  })
  console.log('Projection',lang,width,height,JSON.stringify(info))
  report.checks.push({lang,width,height,...info})
  return info
}
async function mirrorMatch(){
  const values=await p.evaluate(()=>{
    const {renderer,scene,camera}=A
    const gl=renderer.getContext()
    const size=gl.drawingBufferWidth*gl.drawingBufferHeight*4
    const a=new Uint8Array(size),b=new Uint8Array(size)
    const data=[]
    for(const yaw of [-.49,0,.49]){
      A.select('hub');A.adjust(yaw,0,1)
      // Let the previous camera's temporal buffers settle. First compare
      // two identical draws, then change only the submitted instance counts.
      for(let i=0;i<5;i++)A.draw(3.71,0)
      gl.readPixels(0,0,gl.drawingBufferWidth,gl.drawingBufferHeight,gl.RGBA,gl.UNSIGNED_BYTE,a)
      A.draw(3.71,0)
      gl.readPixels(0,0,gl.drawingBufferWidth,gl.drawingBufferHeight,gl.RGBA,gl.UNSIGNED_BYTE,b)
      if(a.some((v,i)=>v!==b[i]))throw Error('Unstable reference camera '+yaw)
      const list=scene.children.filter(o=>o.isInstancedMesh&&o.visible).map(o=>[o,o.userData.reflected,o.userData.direct])
      const direct=A.crowd.visible,needed=list.reduce((s,[,n])=>s+n,0)
      // Reference draw includes all candidates in BOTH passes. This also
      // catches errors when excluding rows beneath the aerial camera.
      const total=list.reduce((s,[o])=>s+o.count,0)
      try{
        for(const [o] of list)o.userData.direct=o.userData.reflected=o.count
        A.draw(3.71,0)
        gl.readPixels(0,0,gl.drawingBufferWidth,gl.drawingBufferHeight,gl.RGBA,gl.UNSIGNED_BYTE,b)
      }finally{for(const [o,n,d] of list){o.userData.reflected=n;o.userData.direct=d}}
      let max=0,sum=0
      for(let j=0;j<size;j++)if(a[j]!==b[j]){
        const delta=Math.abs(a[j]-b[j]);sum+=delta;max=Math.max(delta,max)
      }
      data.push({yaw,mean:sum/size,max,total,direct,needed})
    }
    A.select('hub')
    return data
  })
  console.log('Mirror check',JSON.stringify(values))
  report.reflection=values
  for(const entry of values)assert.ok(entry.max===0&&entry.total>entry.direct&&entry.direct>entry.needed)
}
async function snapLaunch(){
  await p.goto(url+'?proof=intro')
  await p.waitForSelector('#garden.live',{timeout:100000})
  const shots={tunnel:0,george:8.53,tatum:11.35,exit:13.29}
  for(const [id,t] of Object.entries(shots)){
    await p.evaluate(async t=>{
      const ui=await import('/src/arena-ui.ts')
      window.A=ui.stadium
      ui.seekPreview(t)
      await new Promise(requestAnimationFrame)
      ui.seekPreview(t)
    },t)
    await photo(id)
  }
}
async function getMap(){
  await p.mouse.move(20,21)
  await p.evaluate(()=>{A.select('hub');A.flight.pointer.set(0,0)})
  await p.waitForTimeout(940)
  await frame()
}
async function hit(id){
  return p.evaluate(k=>{
    const {hit}=A.guides.points[k]
    return [hit.x,hit.y]
  },id)
}
async function action(id,mesh){
  const tip=await hit(id)
  if(mesh)await p.mouse.move(...tip)
  else await pin(id).hover()
  await frame()
  assert.equal(await p.evaluate(()=>A.guides.active),id)
  assert.equal(await p.locator('#guides .pin.hot').getAttribute('data-zone'),id)
  assert.ok(await p.evaluate(k=>A.guides.group.children.find(c=>c.name==='Beacon / '+k).material.uniforms.over.value>0,id))
  if(mesh){
    const tag=await p.evaluate(([x,y])=>document.elementFromPoint(x,y).id,tip)
    assert.equal(tag,'arena')
    await p.mouse.click(...tip)
  }else await pin(id).click()
  await wait('detail')
  await p.waitForTimeout(170)
  assert.equal(await p.locator('.pin:visible').count(),0)
  assert.equal(await p.locator('#drawer').getAttribute('data-section'),id)
  assert.equal(await p.locator('#panel-name').textContent(),(mesh?en:zh)[ids.indexOf(id)])
  assert.equal(await p.locator('#drawer').evaluate(e=>e.inert||e.scrollWidth>e.clientWidth+2),false)
  assert.equal(await p.evaluate(()=>A.guides.group.visible),false)
  const m=await p.evaluate(()=>({
    x:document.querySelector('#drawer').getBoundingClientRect().x,head:A.actors.cast[0].bones.Head.getWorldDirection(A.camera.position.clone()).z,
    position:A.camera.position.toArray(),phase:A.flight.amount
  }))
  assert.ok(Math.abs(m.x-1920*.58)<1&&m.phase===1)
  if(id==='about')assert.ok(m.head>.73)
  console.log('Landed',id,mesh?'region':'pin')
  ;(report.action[id]??={})[mesh?'region':'pin']=m
}
async function back(keyboard=false){
  if(keyboard)await p.keyboard.press('Escape')
  else await p.click('#timeout')
  await wait('map')
  await frame()
  assert.equal(await p.locator('.pin:visible').count(),8)
  assert.equal(await p.locator('#drawer').isHidden(),true)
  assert.ok(await p.evaluate(()=>A.guides.group.visible&&!A.flight.id))
}
async function lifecycle(){
  await p.mouse.move(1485,960);await p.mouse.down()
  await p.mouse.move(930,983,{steps:14});await p.mouse.up()
  await p.mouse.wheel(0,-280)
  await p.waitForTimeout(450)
  assert.ok(await p.evaluate(()=>A.camera.position.x>9))
  await photo('right')
  await p.mouse.move(715,898);await p.mouse.down();await p.mouse.move(1584,838,{steps:15});await p.mouse.up()
  await p.waitForTimeout(390)
  assert.ok(await p.evaluate(()=>A.camera.position.x< -9))
  await photo('left')
  await p.click('#reset-angle')
  await getMap()
  await pin('research').focus()
  await p.keyboard.press('Enter')
  await wait('in')
  await p.waitForTimeout(660)
  await back(true)
  assert.equal(await p.evaluate(()=>document.activeElement?.dataset.zone),'research')
  await p.mouse.move(33,33)
  await pin('projects').click()
  await wait('detail')
  await p.locator('[data-destination]').first().click()
  await p.waitForSelector('#garden[data-screen=detail] #drawer[data-section=honors]')
  await back()
  await p.click('#replay')
  await p.waitForSelector('#skip')
  assert.equal(await p.locator('.pin:visible').count(),0)
  await p.waitForTimeout(2080)
  await p.click('#skip');await wait('map')
  await getMap()
  report.lifecycle={drag:true,zoom:true,reset:true,keyboard:true,interruption:true,projectToHonors:true,replay:true,skip:true}
}
async function musicCheck(){
  const state=()=>p.evaluate(()=>({
    playing:!!document.querySelector('.turntable.spinning'),
    progress:document.querySelector('.music progress').value,
    arm:getComputedStyle(document.querySelector('.tonearm')).transform,
    audio:testAudio.map(a=>({paused:a.paused,loop:a.loop,time:a.currentTime,src:a.getAttribute('src')}))
  }))
  await p.waitForFunction(()=>document.querySelector('.music progress').value>0)
  const first=await state()
  assert.equal(first.audio.length,1)
  assert.ok(first.playing&&first.audio[0].loop&&!first.audio[0].paused&&first.audio[0].time>.1)
  await p.click('[data-play]');await p.waitForTimeout(740)
  const paused=await state()
  assert.ok(!paused.playing&&paused.audio[0].paused&&first.arm!==paused.arm)
  await photo('paused')
  await p.click('[data-play]');await p.waitForTimeout(230)
  const again=await state()
  assert.ok(again.playing&&again.audio[0].time>paused.audio[0].time)
  const res=await p.evaluate(async()=>fetch('/audio/available.json').then(a=>a.json()))
  const swaps=[]
  for(const k of ['sd','rgds','sszj','nsy']){
    await p.click('[data-song='+k+']')
    await p.waitForTimeout(160)
    const s=await state()
    assert.equal(s.playing,!!res[k])
    assert.equal(await p.locator('[data-play]').isDisabled(),!res[k])
    swaps.push([k,s.playing])
    if(k==='sd')await photo('pending')
  }
  report.audio={first,paused,again,swaps}
}
async function run(){
  if(suite)await suite.observeFeatures()
  const media=[]
  p.on('request',req=>{
    if(req.resourceType()==='media'||/\.(mp3|m4a|ogg|wav)(\?|$)/i.test(req.url()))media.push(new URL(req.url()).pathname)
  })
  await p.addInitScript(()=>{
    window.testAudio=[]
    window.Audio=class extends Audio{constructor(...args){super(...args);window.testAudio.push(this)}}
  })
  if(!process.argv.includes('--quick'))await snapLaunch()
  await start()
  report.stage=await p.evaluate(()=>{
    const {renderer,roof,crowd,fx,guides,floor,gpu}=A
    const mirror=floor.mirror.getRenderTarget()
    return {gpu,fans:crowd.seats,gold:roof.banners.filter(o=>o.userData.personal).length,
      green:roof.banners.filter(o=>!o.userData.personal).length,halo:guides.group.children.length,
      buffers:[renderer.domElement.width,renderer.domElement.height,mirror.width,mirror.height],
      passes:fx.composer.passes.flatMap(p=>p.effects?.map(e=>e.name)??p.name),samples:fx.composer.multisampling}
  })
  const {halo,buffers,passes,samples,fans,gold,green}=report.stage
  assert.deepEqual([halo,samples,fans,gold,green],[8,4,4897,1,18])
  assert.deepEqual(buffers,[3840,2160,3840,2160])
  assert.doesNotMatch(report.stage.gpu,/swiftshader|llvmpipe|software rasterizer/i)
  assert.deepEqual(passes,['RenderPass','N8AO','DepthOfFieldEffect','BloomEffect','SMAAEffect','TunnelMatte'])
  assert.deepEqual(await p.locator('.pin').allTextContents(),zh)
  assert.equal(await p.evaluate(()=>testAudio.length),0)
  await photo('hub')
  await mirrorMatch()
  await inspectGrid('zh')
  await p.click('#locale')
  assert.deepEqual(await p.locator('.pin').allTextContents(),en)
  await getMap()
  await photo('hub-en')
  await inspectGrid('en')
  await inspectGrid('en',1440,900)
  await inspectGrid('en',2560,1080)
  await p.setViewportSize(viewport);await frame()
  for(const s of report.checks)assert.deepEqual(s.issues,[])
  await p.click('#locale');await getMap()
  await lifecycle()
  await pin('honors').hover()
  await p.waitForTimeout(180)
  await photo('hover-banner')
  const testNonTargets=await p.evaluate(()=>{
    const pick=p=>{
      const q=p.clone().project(A.camera)
      return A.guides.pick(A.camera,.5+.5*q.x,.5-.5*q.y)
    }
    return {table:pick(A.camera.position.clone().set(2.2,1,8.92)),
      teams:A.roof.banners.filter(f=>!f.userData.personal).map(f=>pick(f.position))}
  })
  report.decorations=testNonTargets
  assert.equal(testNonTargets.table,null)
  assert.ok(!testNonTargets.teams.includes('honors'))
  for(const mesh of [false,true]){
    if(mesh){await p.click('#locale');await getMap()}
    for(const id of ids){
      if(!mesh&&id==='music'){
        assert.deepEqual(media,[])
        report.silentBeforeMusic=true
      }
      await action(id,mesh)
      if(!mesh||suite||['about','music','honors'].includes(id))await photo(id+(mesh?'-en':''))
      if(id==='about'){
        assert.deepEqual(await p.locator('.ratings b').allTextContents(),['94','91','96','92','97','93'])
        await p.click('[data-flip]');await p.waitForTimeout(940)
        assert.equal(await p.locator('.player-card.back .card-bio').count(),1)
        await photo(mesh?'story-en':'story')
      }
      if(id==='honors')assert.equal(await p.locator('[data-award]').count(),7)
      if(id==='research')assert.equal(await p.locator('#panel-body article').count(),5)
      if(id==='resume')assert.equal(await p.locator('#drawer [download]').getAttribute('href'),'/resume.pdf')
      if(id==='music'&&!mesh)await musicCheck()
      if(suite&&!mesh)await suite.sectionCheck(id,photo)
      await back(mesh)
      assert.ok(await p.evaluate(()=>testAudio.every(a=>a.paused)))
    }
  }
  if(suite)await suite.linksAndEggs(photo)
  assert.deepEqual(errors,[])
  assert.equal(media[0],'/audio/nsy-chorus.mp3')
  report.media=media
  report.gl=await p.evaluate(()=>A.renderer.getContext().getError())
  assert.equal(report.gl,0)
  writeFileSync(out+'report.json',JSON.stringify(report,null,2))
  console.log('Verified',Object.keys(report.shots).length,'originals')
}
try{await run()}finally{await b.close();await server.close()}
