import assert from 'node:assert/strict'
import {createHash} from 'node:crypto'
import {readFileSync} from 'node:fs'
import {p,report,frame,wait,ids} from './hub-browser.mjs'
const click=s=>p.locator(s).first().click()
const attr=(s,k)=>p.locator(s).first().getAttribute(k)
const pause=t=>p.waitForTimeout(t)
const locale=async()=>{
  await click('#locale')
  await frame()
}
async function checkLocale(sel,key,expected){
  const at=await p.evaluate(()=>performance.timeOrigin)
  for(const lang of ['en','zh-CN']){
    await locale()
    assert.equal(await p.evaluate(()=>performance.timeOrigin),at)
    assert.equal(await attr('html','lang'),lang)
    assert.equal(await attr(sel,key),expected)
  }
}
const settle=async id=>{await p.waitForSelector('#garden[data-screen=detail] #drawer[data-section='+id+']');await pause(180)}
async function cinema(photo){
  const value=await p.evaluate(()=>{const a=testAudio[0];window.oldDeck=document.querySelector('.sleeve');return a.currentTime})
  await checkLocale('.music','data-track','nsy')
  await click('#mini-player')
  assert.ok(await p.evaluate(()=>testAudio[0].muted&&!testAudio[0].paused))
  await click('#mini-player')
  assert.ok(await p.evaluate(v=>!testAudio[0].muted&&testAudio[0].currentTime>v&&window.oldDeck===document.querySelector('.sleeve'),value))
  const trace=await p.evaluate(async()=>{
    const query=()=>document.querySelector('.sleeve').getAnimations()[0].currentTime
    const ink=document.querySelector('.turntable canvas')
    const ctx=new OffscreenCanvas(ink.width,ink.height).getContext('2d',{willReadFrequently:true})
    const sample=()=>{
      ctx.clearRect(0,0,ink.width,ink.height)
      ctx.drawImage(ink,0,0)
      return ctx.getImageData(0,0,ink.width,ink.height).data
    }
    const a=sample(),t=query()
    await new Promise(r=>setTimeout(r,320))
    const b=sample()
    let pixels=0
    for(let i=3;i<a.length;i+=4)if(a[i]!==b[i])pixels++
    return {pixels,spin:query()-t,frequencies:window.spectrumPeak}
  })
  assert.ok(trace.pixels>250&&trace.spin>80&&trace.frequencies>0)
  report.features.music=trace
  await click('[data-play]');await pause(400)
  const elapsed=await p.evaluate(()=>document.querySelector('.sleeve').getAnimations()[0].currentTime)
  await checkLocale('[data-play]','aria-pressed','false')
  assert.ok(Math.abs(await p.evaluate(()=>document.querySelector('.sleeve').getAnimations()[0].currentTime)-elapsed)<2)
  await click('[data-play]');await pause(310)
  await photo('disc')
}
async function album(photo){
  const shot=k=>p.locator('[data-photo="'+k+'"]')
  const pos=await p.locator('#panel-scroll').evaluate(s=>s.scrollTop)
  await shot(0).click()
  const active='.gallery-frame img'
  await p.waitForSelector('#gallery-viewer[open]')
  const backButton=p.locator('#gallery-viewer .back-wall')
  assert.ok(await backButton.isVisible())
  assert.match(await backButton.innerText(),/^←\s*返回照片墙$/)
  await p.locator(active).evaluate(i=>i.decode())
  await photo('photo')
  await p.keyboard.press('ArrowLeft')
  assert.equal(await attr(active,'src'),'/img/tatum-4.jpg')
  await click('.wall-locale')
  assert.equal(await attr(active,'src'),'/img/tatum-4.jpg')
  assert.match(await backButton.innerText(),/^←\s*Back to gallery$/)
  await click('[data-jump="1"]')
  await click('[data-to="2"]')
  await p.locator(active).evaluate(i=>i.decode())
  await photo('photo-en')
  await click('.back-wall')
  await settle('basketball')
  assert.equal(await p.locator('#gallery-viewer:visible').count(),0)
  assert.equal(await p.evaluate(()=>document.activeElement?.dataset.photo),'2')
  await locale()
  for(let i=0;i<4;i++){
    await shot(i).click()
    await p.locator(active).evaluate(i=>i.decode())
    assert.equal(await attr(active,'src'),'/img/tatum-'+(i+1)+'.jpg')
    if(i%2)await p.keyboard.press('Escape')
    else await click('.back-wall')
    await settle('basketball')
  }
  assert.equal(await p.locator('#panel-scroll').evaluate(s=>s.scrollTop),pos)
  await shot(3).click()
  await p.keyboard.press('ArrowRight')
  assert.equal(await attr(active,'src'),'/img/tatum-1.jpg')
  await p.mouse.click(18,483)
  await p.waitForSelector('#gallery-viewer[open]',{state:'hidden'})
  await settle('basketball')
  assert.equal(await p.evaluate(()=>document.activeElement?.dataset.photo),'0')
  await click('[data-celebrate]')
  await pause(1290)
  assert.ok(await p.isVisible('#streamers'))
  await photo('banner18')
  report.features.gallery={photos:4,escape:true,back:true,backdrop:true,locale:true,focus:true}
}
function position(part){
  return p.evaluate(part=>{
    const {camera,locker}=A,obj=locker[part]
    const v=obj.getWorldPosition(camera.position.clone()).project(camera)
    return [(v.x+1)*innerWidth/2,(1-v.y)*innerHeight/2]
  },part)
}
async function locker(photo){
  const front=await position('front')
  await p.mouse.click(...front)
  await p.waitForFunction(()=>A.locker.amount===1)
  await checkLocale('[data-door]','aria-expanded','true')
  await photo('locker')
  const board=await position('board')
  assert.ok(board[0]>front[0]&&board[0]<1920*.58)
  const bounds=await p.evaluate(()=>{
    const {camera,locker}=A,mesh=locker.board
    const vertices=mesh.geometry.attributes.position
    let min=Infinity,max=0
    for(let i=0;i<vertices.count;i++){
      const pt=camera.position.clone().fromBufferAttribute(vertices,i).applyMatrix4(mesh.matrixWorld).project(camera)
      min=Math.min(min,pt.x);max=Math.max(max,pt.x)
    }
    return [min,max]
  })
  assert.ok(bounds[0]>-1&&bounds[1]<.16,JSON.stringify(bounds))
  const req=p.waitForEvent('popup',{timeout:12000})
  await p.mouse.click(...board)
  const pdf=await req
  await pdf.waitForURL(/resume\.pdf/,{waitUntil:'commit',timeout:12000})
  await pdf.close()
  await p.bringToFront()
  const actualPromise=p.waitForEvent('download')
  await click('#drawer [download]')
  const actual=await actualPromise
  assert.equal(actual.suggestedFilename(),'简历-张瑞泽.pdf')
  const hash=path=>createHash('sha256').update(readFileSync(path)).digest('hex')
  assert.equal(hash(await actual.path()),hash('public/resume.pdf'))
  await click('[data-copy]')
  assert.equal(await p.evaluate(()=>window.copied),'ruizezhang@hust.edu.cn')
  assert.equal(await attr('#drawer [href^="mailto"]','href'),'mailto:ruizezhang@hust.edu.cn')
  assert.equal(await attr('#drawer [href*="github.com"]','href'),'https://github.com/ZRZ-2006')
  await click('[data-door]');await p.waitForFunction(()=>A.locker.amount===0)
  await click('[data-door]');await p.waitForFunction(()=>A.locker.amount===1)
  report.features.locker={front,board,bounds,downloadSha:hash('public/resume.pdf'),preview:true,copyHandler:true}
}
export async function sectionCheck(id,photo){
  const record=report.features
  if(id==='about'){
    await checkLocale('[data-flip]','aria-pressed','true')
    await click('.card-bio')
    await pause(750)
    assert.equal(await attr('[data-flip]','aria-pressed'),'false')
    record.about=true
  }
  if(id==='research'){
    await click('button[data-lane="0"]')
    await checkLocale('.route-board','data-lane','0')
    await photo('reference')
    await click('[data-topic-id="dllm"]')
    assert.equal(await attr('[data-topic-id=dllm]','aria-expanded'),'true')
    await click('[data-topic-id=baai]')
    await photo('baai')
    record.research=true
  }
  if(id==='projects'){
    for(const k of ['jianlan','ntt']){
      await click('[data-project="'+k+'"]')
      await pause(420);await photo(k)
      await checkLocale('[data-project]','data-project','')
      if(k==='jianlan')await p.keyboard.press('Escape')
      else await click('[data-project=""]')
      await settle('projects')
      assert.equal(await p.locator('.play').count(),2)
    }
    record.projects=true
  }
  if(id==='honors'){
    const awards=JSON.parse(readFileSync('src/content/honors.json','utf8'))
    for(const a of awards){
      await click('[data-award="'+a.id+'"]')
      assert.equal(await p.locator('.citation h4').innerText(),a.title.zh)
    }
    await checkLocale('.pennant[aria-pressed=true]','data-award','crypto25')
    await photo('honor-selected')
    record.honors=awards.length
  }
  if(id==='experience'){
    await click('[data-intern=shanghai]')
    await click('[data-milestone="1"]')
    assert.equal(await p.locator('.milestones .jump').count(),3)
    await checkLocale('.milestones .selected button','data-milestone','1')
    await photo('timeline')
    record.experience=true
  }
  if(id==='music')await cinema(photo)
  if(id==='basketball')await album(photo)
  if(id==='resume')await locker(photo)
  console.log('Interactions',id,JSON.stringify(record[id==='basketball'?'gallery':id==='resume'?'locker':id]))
}
export async function linksAndEggs(photo){
  await click('#locale')
  await click('[data-zone=experience]')
  await settle('experience')
  await click('[data-intern=shanghai]')
  await click('.extra .jump')
  await settle('research')
  assert.equal(await attr('.paper.spot','data-paper'),'rmsi')
  await click('#timeout');await wait('map')
  await click('[data-zone=projects]');await settle('projects')
  await click('[data-project=ntt]');await click('.play-detail .jump[data-destination]')
  await settle('honors')
  assert.equal(await attr('.pennant[aria-pressed=true]','data-award'),'crypto25')
  await click('.citation .jump');await settle('projects')
  assert.ok((await p.locator('.play-detail h3').innerText()).includes('NTT'))
  await click('#timeout');await wait('map')
  report.features.links=['shanghai → rmsi','ntt → crypto25 → ntt']
  await p.mouse.move(18,18)
  await p.waitForFunction(()=>A.mascot.group.visible,null,{timeout:21000})
  await pause(1010)
  assert.ok(await p.evaluate(()=>A.mascot.group.getObjectByName('Head').rotation.z!==0))
  await photo('lucky')
  await p.waitForFunction(()=>!A.mascot.group.visible)
  await p.keyboard.type('beaatla',{delay:62})
  assert.equal(await p.isVisible('#streamers'),false)
  await p.keyboard.type('beatla',{delay:54})
  await pause(945)
  assert.ok(await p.isVisible('#streamers')&&await p.locator('#garden.rally').count()===1)
  const cheer=await p.evaluate(()=>({
    glow:A.fx.rally.value,peak:window.cheer?.peak,state:window.cheer?.context.state,
    seconds:window.cheer?.context.currentTime-window.cheer?.at
  }))
  assert.ok(cheer.glow>.1&&cheer.peak>.04&&cheer.state==='running'&&cheer.seconds>.1,JSON.stringify(cheer))
  report.features.cheer=cheer
  await photo('beatla')
  await p.waitForSelector('#streamers',{state:'hidden'})
  assert.ok(await p.evaluate(()=>A.actors.hat.every(o=>!o.visible)))
  const point=await p.evaluate(()=>{
    const pos=A.guides.points.about.halo.clone().project(A.camera)
    return [(pos.x+1)*innerWidth/2,(1-pos.y)*innerHeight/2]
  })
  await p.mouse.click(...point,{clickCount:4,delay:42})
  assert.ok(await p.evaluate(()=>A.actors.hat.every(o=>!o.visible)))
  await p.mouse.click(...point)
  await settle('about')
  assert.ok(await p.evaluate(()=>A.actors.hat.every(o=>o.visible)))
  await photo('cowboy')
  await click('#timeout');await wait('map')
  await click('#replay');await p.waitForSelector('#skip')
  assert.ok(await p.evaluate(()=>A.actors.hat.every(o=>!o.visible)))
  await click('#skip');await wait('map')
  assert.ok(await p.evaluate(()=>A.actors.hat[0].visible))
  report.features.eggs={lucky:true,beatla:true,cowboy:true}
  assert.equal(ids.length,8)
}
export async function observeFeatures(){
  report.features={}
  await p.addInitScript(()=>{
    const begin=AudioBufferSourceNode.prototype.start
    AudioBufferSourceNode.prototype.start=function(...args){
      if(this.context instanceof AudioContext&&this.buffer){
        const channel=this.buffer.getChannelData(0)
        let peak=0
        for(let i=0;i<channel.length;i+=5)peak=Math.max(peak,Math.abs(channel[i]))
        window.cheer={context:this.context,at:this.context.currentTime,peak}
      }
      return begin.apply(this,args)
    }
    Object.defineProperty(navigator.clipboard,'writeText',{value:async s=>{window.copied=s}})
    const sample=AnalyserNode.prototype.getByteFrequencyData
    AnalyserNode.prototype.getByteFrequencyData=function(data){
      sample.call(this,data)
      window.spectrumPeak=Math.max(window.spectrumPeak??0,...data)
    }
  })
}
