import {writeFileSync} from 'node:fs'
import assert from 'node:assert/strict'
import {p,server,b,dist,out,ids,start,errors,report} from './hub-browser.mjs'
report.timing={}
async function benchmark(name,id=null,results=report.timing){
  const data=await p.evaluate(async id=>{
    const root=document.querySelector('#garden'),select=s=>document.querySelector(s)
    const now=()=>new Promise(requestAnimationFrame)
    if(document.hidden)throw Error('Browser in background')
    for(let i=0;i<60;i++)await now()
    const start=await now(),list=[],long=[]
    let prev=start,t=start,openedAt=0,closedAt=0,max=0
    if(id)select('[data-zone='+id+']').click()
    for(;;){
      t=await now()
      const d=t-prev
      if(d>33.4)long.push([t-start,d,root.dataset.screen])
      list.push(d);prev=t;max=Math.max(max,d)
      if(document.hidden||t-start>15000)throw Error('Playback interrupted')
      if(id){
        if(root.dataset.screen==='detail'&&!openedAt)openedAt=t-start
        if(openedAt&&!closedAt&&t-start>openedAt+640){
          closedAt=t-start
          select('#timeout').click()
        }
        if(closedAt&&root.dataset.screen==='map')break
      }else if(list.length>=420)break
    }
    const sorted=list.toSorted((a,b)=>a-b)
    return {samples:list.length,intervals:list,fps:1000*list.length/(t-start),p95:sorted[Math.ceil(list.length*.95)-1],
      max,long,openedAt,returnTime:id?t-start-closedAt:0}
  },id)
  console.log(name,JSON.stringify({...data,intervals:undefined}))
  results[name]=data
}
async function panelMotion(){
  report.interactions={}
  for(const id of ['about','research','honors','music','basketball','resume','beatla']){
    if(id!=='beatla'){
      await p.click('[data-zone='+id+']')
      await p.waitForSelector('#garden[data-screen=detail]')
    }
    const result=await p.evaluate(async id=>{
      const frame=()=>new Promise(requestAnimationFrame)
      for(let n=0;n<35;n++)await frame()
      const stamps=[],long=[]
      const start=await frame()
      let prev=start,elapsed=0,second=false
      function toggle(again){
        const click=q=>document.querySelector(q).click()
        switch(id){
          case 'about':click('[data-flip]');break
          case 'research':click('button[data-lane="'+Number(again)+'"]');break
          case 'honors':click('[data-award='+(again?'crypto25':'infosec26')+']');break
          case 'music':click('[data-play]');break
          case 'basketball':if(!again)click('[data-celebrate]');break
          case 'resume':click('[data-door]');break
          case 'beatla':if(!again)for(const key of 'beatla')window.dispatchEvent(new KeyboardEvent('keydown',{key}));break
        }
      }
      toggle(false)
      const celebration=['basketball','beatla'].includes(id)
      if(celebration&&document.getElementById('streamers').hidden)throw Error('No streamers')
      while(elapsed<(celebration?5200:2700)){
        const t=await frame()
        if(document.hidden)throw Error('Backgrounded during '+id)
        const d=t-prev
        elapsed=t-start
        if(d>33.4)long.push([elapsed,d])
        stamps.push(d);prev=t
        if(elapsed>1310&&!second){toggle(true);second=true}
      }
      const sorted=stamps.toSorted((a,b)=>a-b)
      return {samples:stamps.length,intervals:stamps,fps:stamps.length*1000/elapsed,p95:sorted[Math.ceil(stamps.length*.95)-1],max:sorted.at(-1),long}
    },id)
    report.interactions[id]=result
    console.log('Motion',id,JSON.stringify({...result,intervals:undefined}))
    await p.click(id==='beatla'?'#reset-angle':'#timeout')
    await p.waitForSelector('#garden[data-screen=map]')
  }
}
try{
 report.fullEntrance=!process.argv.includes('--direct')
 await start(report.fullEntrance)
 report.gpu=await p.evaluate(()=>{
  const gl=document.querySelector('canvas').getContext('webgl2')
  return {name:gl.getParameter(gl.getExtension('WEBGL_debug_renderer_info').UNMASKED_RENDERER_WEBGL),
   width:gl.drawingBufferWidth,height:gl.drawingBufferHeight,hubReady:performance.now()}
 })
 assert.deepEqual([report.gpu.width,report.gpu.height],[3840,2160])
 console.log(report.gpu)
 await benchmark('map')
 if(process.argv.includes('--final')){
   report.panels={}
   for(const id of ['about','music']){
     await p.click('[data-zone='+id+']')
     await p.waitForSelector('#garden[data-screen=detail] #drawer[data-section='+id+']')
     const progress=()=>p.locator('.music progress').evaluate(el=>el.value)
     const before=id==='music'?await progress():0
     await benchmark(id,null,report.panels)
     if(id==='music')assert.ok(await progress()>before,'Record stalled')
     else assert.equal(await p.locator('.card-front:visible').count(),1)
     await p.click('#timeout')
     await p.waitForSelector('#garden[data-screen=map]')
   }
 }
 for(const id of ids)await benchmark(id,id)
 if(process.argv.includes('--sections'))await panelMotion()
 assert.deepEqual(errors,[])
 report.headless=process.argv.includes('--headless')
 writeFileSync(out+(dist?'dist':'live')+'.json',JSON.stringify(report,null,2))
 for(const [id,m] of Object.entries(report.panels??{}))assert.ok(m.fps>=59.9&&m.p95<=16.8,id+' panel missed 60fps')
 for(const [id,m] of Object.entries(report.interactions??{}))assert.ok(m.fps>=59.9&&m.p95<=16.8,id+' motion missed 60fps')
 for(const [id,m] of Object.entries(report.timing)){
   assert.ok(m.fps>=59.9&&m.p95<=16.8,id+' missed 60fps')
   if(id!=='map')assert.ok(Math.abs(m.openedAt-1500)<125&&Math.abs(m.returnTime-1350)<125,id+' timing')
 }
}finally{await b.close();await server.close()}
