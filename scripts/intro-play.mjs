import {createServer,preview} from 'vite'
import {chromium} from 'playwright'
import {mkdirSync,writeFileSync} from 'node:fs'
import assert from 'node:assert/strict'
const out='artifacts/wp4/'
mkdirSync(out,{recursive:true})
const built=process.argv.includes('--dist')
const server=built?await preview({preview:{port:4218,host:'127.0.0.1'}}):await createServer({server:{host:'127.0.0.1',port:5189,watch:null,hmr:false}})
if(!built)await server.listen()
const viewport={width:1920,height:1080},deviceScaleFactor=2
const headless=process.argv.includes('--headless')
const browser=await chromium.launch({channel:'chrome',headless,args:['--enable-gpu','--use-angle=d3d11','--ignore-gpu-blocklist','--disable-renderer-backgrounding','--force-high-performance-gpu','--force_high_performance_gpu']})
const report={viewport,deviceScaleFactor,built,headless}
try{
  const page=await browser.newPage({viewport,deviceScaleFactor})
  const url=server.resolvedUrls.local[0]
  const issues=[]
  page.on('console',msg=>{if(['error','warning'].includes(msg.type()))issues.push(msg.text().slice(0,400))})
  page.on('pageerror',e=>{issues.push(e.message);console.error(e.message)})
  page.on('response',r=>{if(r.status()>=400)issues.push(r.url())})
  page.on('request',r=>{
    if(r.resourceType()==='media'||(!r.url().startsWith(url)&&!r.url().startsWith('blob:'+url)))issues.push(r.url())
  })
  await page.addInitScript(()=>{
    window.progress=[24]
    new MutationObserver(records=>{for(const r of records){
      if(r.target.id==='clock'&&r.oldValue!==null)window.progress.push(+r.oldValue)
    }}).observe(document,{subtree:true,attributes:true,attributeOldValue:true,attributeFilter:['data-remaining']})
  })
  async function photo(name){
    const raw=await page.screenshot({path:out+name+'.png',scale:'device'})
    assert.equal(raw.readUInt32BE(16),3840);assert.equal(raw.readUInt32BE(20),2160)
  }
  async function ready(){
    await page.waitForFunction(()=>!document.getElementById('enter').hidden||!document.getElementById('retry').hidden,null,{timeout:120000})
    assert.deepEqual(issues,[])
    assert.equal(await page.locator('#clock').getAttribute('data-remaining'),'0')
    const data=await page.evaluate(()=>({
      elapsedMs:Math.round(performance.now()),steps:[...new Set(progress),0],
      gpu:(()=>{const gl=document.querySelector('#arena').getContext('webgl2');return gl.getParameter(gl.getExtension('WEBGL_debug_renderer_info')?.UNMASKED_RENDERER_WEBGL??gl.RENDERER)})(),
      width:document.querySelector('#arena').width,height:document.querySelector('#arena').height
    }))
    assert.deepEqual([data.width,data.height],[3840,2160])
    assert.deepEqual(data.steps,Array.from({length:25},(_,i)=>24-i))
    return data
  }
  async function play(selector){
    return page.evaluate(async selector=>{
      const root=document.querySelector('#garden'),btn=document.querySelector(selector)
      const at=performance.now()
      btn.click()
      if(root.dataset.mode!=='playing'||document.querySelector('#skip').hidden)throw Error('Missing cinema')
      if(document.querySelector('#subtitle').textContent)throw Error('Stale caption at entry')
      let n=0,prev,first,final
      const list=[],tags=new Set()
      let cue='',subtitle='',flash=0
      for(;;){
        const time=await new Promise(requestAnimationFrame)
        if(document.hidden)throw Error('Intro backgrounded')
        if(root.dataset.mode!=='playing'){
          final=time
          if(prev!==undefined)list.push([time-first,time-prev])
          break
        }
        first??=time
        if(prev!==undefined)list.push([time-first,time-prev])
        prev=time;n++
        const tag=document.querySelector('#roster-tag')
        if(!tag.hidden)tags.add(tag.textContent)
        const line=document.querySelector('#subtitle')
        if(!line.parentElement.hidden&&line.textContent.length>subtitle.length)subtitle=line.textContent
        const value=+document.querySelector('#movie').dataset.flash
        if(value>flash)flash=value
        if(time-at>32000)throw Error('Intro did not finish')
      }
      const sorted=list.map(x=>x[1]).sort((a,b)=>a-b)
      const stats=seq=>({frames:seq.length,fps:seq.length*1000/seq.reduce((a,b)=>a+b,0),p95:seq[Math.ceil(.95*seq.length)-1],max:seq.at(-1),long:seq.filter(d=>d>33.4).length})
      const parts=[]
      const boundaries=selector==='#replay'||(final-first)>15000?[0,6800,10000,12700,16940,20570,Infinity]:[0,2350,4600,Infinity]
      for(const [i,start] of boundaries.slice(0,-1).entries())parts.push(stats(list.filter(([t])=>t>=start&&t<boundaries[i+1]).map(p=>p[1]).sort((a,b)=>a-b)))
      return {...stats(sorted),duration:(final-first)*.001,tags:[...tags],subtitle,flash,over33:list.filter(a=>a[1]>33.4),parts,intervals:list.map(a=>a[1])}
    },selector)
  }
  await page.goto(url)
  await page.waitForSelector('#clock')
  report.cold=await ready()
  console.log('Ready',report.cold)
  // A screenshot or locale change can prime the browser's compositor.
  // Test the same first click a new visitor makes before doing either.
  report.full=await play('#enter')
  console.log('Full',{...report.full,intervals:report.full.intervals.length})
  await photo('hub')
  await page.click('#replay')
  await page.waitForSelector('#garden[data-mode="playing"]')
  await page.waitForTimeout(670)
  await page.click('#skip')
  await page.waitForSelector('#replay')
  await page.waitForTimeout(200)
  assert.equal(await page.locator('#camera span').innerText(),'全景')
  assert.equal(await page.locator('#movie').isVisible(),false)
  assert.equal(await page.evaluate(()=>localStorage.getItem('razer.entered.v1')),'1')
  await page.reload()
  report.warm=await ready()
  report.short=await play('#enter')
  console.log('Short',{...report.short,intervals:report.short.intervals.length})
  await page.click('#replay')
  await page.waitForFunction(()=>document.querySelector('#roster-tag span')?.textContent==='DERRICK WHITE')
  await page.keyboard.press('Escape')
  await page.waitForSelector('#replay')
  await page.reload()
  await ready()
  await photo('clock')
  await page.click('#locale')
  assert.equal(await page.locator('#enter span').textContent(),'Enter the Garden')
  await photo('clock-en')
  await page.click('#locale')
  assert.deepEqual(issues,[])
  report.interaction={skip:true,replayFull:true,escape:true,audioRequests:0,issues}
  writeFileSync(out+(built?'dist':'play')+'.json',JSON.stringify(report,null,2))
  for(const [mode,secs] of [['full',22.95],['short',6.2]]){
    const v=report[mode]
    assert.ok(Math.abs(v.duration-secs)<.14,mode+' timing')
    assert.ok(v.flash>.7&&v.tags.length===(mode==='full'?6:0),mode+' timing marks')
    assert.equal(v.subtitle,'AND NOW… STARTING AT POWER FORWARD… 6\'0½"… FROM HUAZHONG UNIVERSITY OF SCIENCE & TECHNOLOGY… NUMBER ZERO… RAZER ZHANG!')
    assert.ok(v.fps>=59.9&&v.p95<=16.8,mode+' frame budget')
    const window=mode==='full'?[16490,16940]:[1980,2350]
    assert.ok(v.over33.every(([t,interval])=>t<window[0]||t-interval>window[1]),mode+' caption stutter')
  }
}finally{await browser.close();await server.close()}
