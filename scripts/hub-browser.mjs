import {chromium} from 'playwright'
import {createServer,preview} from 'vite'
import {mkdirSync} from 'node:fs'
import assert from 'node:assert/strict'
const dist=process.argv.includes('--dist')
const server=dist?await preview({preview:{host:'127.0.0.1',port:4291}}):await createServer({server:{host:'127.0.0.1',port:5194,watch:null,hmr:false}})
if(!dist)await server.listen()
const b=await chromium.launch({channel:'chrome',headless:process.argv.includes('--headless'),args:['--force-high-performance-gpu','--force_high_performance_gpu','--enable-gpu','--use-angle=d3d11','--disable-renderer-backgrounding','--disable-backgrounding-occluded-windows','--disable-background-timer-throttling','--disable-features=CalculateNativeWinOcclusion']})
const viewport={width:1920,height:1080},deviceScaleFactor=2
const p=await b.newPage({viewport,deviceScaleFactor})
const url=server.resolvedUrls.local[0]
const out=process.argv.includes('--sections')?'artifacts/wp6/':'artifacts/wp5/'
mkdirSync(out,{recursive:true})
const errors=[]
p.on('pageerror',e=>{errors.push(e.message);console.error(e.message)})
p.on('console',m=>{if(['error','warning'].includes(m.type())){errors.push(m.text().slice(0,380));console.log(m.text().slice(0,380))}})
p.on('response',r=>{if(r.status()>=400){errors.push(r.url());console.log(r.url())}})
const frame=()=>p.evaluate(()=>new Promise(r=>requestAnimationFrame(()=>requestAnimationFrame(()=>r()))))
const wait=state=>p.waitForSelector('#garden[data-screen='+state+']',{timeout:30000})
const start=async(full=false)=>{
 await p.bringToFront()
 await p.goto(url+(full?'':'?view=hub'))
 if(full){
   await p.waitForSelector('#enter:visible, #retry:visible',{timeout:120000})
   assert.deepEqual(errors,[])
   await p.click('#enter')
   await p.waitForSelector('#garden[data-mode=playing]')
 }
 await p.waitForFunction(()=>document.querySelector('#garden[data-screen=map]')||!document.getElementById('retry').hidden,null,{timeout:90000})
 assert.deepEqual(errors,[])
 if(!dist)await p.evaluate(async()=>{window.A=(await import('/src/arena-ui.ts')).stadium})
 await frame()
}
const ids=['about','research','projects','honors','experience','music','basketball','resume']
const report={viewport,deviceScaleFactor,kind:dist?'dist':'dev',headless:process.argv.includes('--headless')}
export {dist,p,server,b,url,out,ids,start,frame,wait,errors,report,viewport}
