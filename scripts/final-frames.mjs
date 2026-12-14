import assert from 'node:assert/strict'
import {mkdirSync,writeFileSync} from 'node:fs'
import {createHash} from 'node:crypto'
import sharp from 'sharp'
import {b,p,dist,errors,frame,server,url,wait,report} from './hub-browser.mjs'

const out='artifacts/wp7/'
mkdirSync(out,{recursive:true})
const shots={}
const media=[]
const size=[3840,2160]
const labels=['关于我','科研','竞赛项目','获奖情况','实习经历','关于音乐','关于篮球','简历']

async function capture(id,page=p,info={}){
  assert.deepEqual(errors,[])
  const png=await page.screenshot({path:out+id+'.png',scale:'device',timeout:30000})
  assert.deepEqual([png.readUInt32BE(16),png.readUInt32BE(20)],size)
  const sha256=createHash('sha256').update(png).digest('hex')
  assert.ok(!Object.values(shots).some(s=>s.sha256===sha256),'Duplicate '+id)
  shots[id]={...info,sha256}
  console.log('4K',id,sha256.slice(0,12))
  return png
}

// Only this screenshot page uses the Playwright clock. Production has no
// debug exports. Enter through the homepage and land on exact camera marks.
async function walk(){
  await p.clock.install()
  await p.goto(url)
  await p.waitForSelector('#enter:visible,#retry:visible',{timeout:120000})
  assert.deepEqual(errors,[])
  assert.equal(await p.locator('#clock').getAttribute('data-remaining'),'0')
  report.gpu=await p.evaluate(()=>{
    const gl=document.querySelector('#arena').getContext('webgl2')
    return {name:gl.getParameter(gl.getExtension('WEBGL_debug_renderer_info').UNMASKED_RENDERER_WEBGL),
      resolution:[gl.drawingBufferWidth,gl.drawingBufferHeight],viewport:[innerWidth,innerHeight,devicePixelRatio]}
  })
  assert.deepEqual(report.gpu.resolution,size)
  assert.deepEqual(report.gpu.viewport,[1920,1080,2])
  assert.doesNotMatch(report.gpu.name,/swiftshader|llvmpipe|software rasterizer/i)
  await p.clock.pauseAt(await p.evaluate(()=>Date.now()+600))
  await p.locator('#enter').evaluate(el=>el.click())
  await p.clock.fastForward(32)
  let last=0
  for(const [id,at,tag] of [['tunnel',0,''],['george',8530,'#13PAUL GEORGE'],['tatum',11350,'#0JAYSON TATUM'],['exit',13290,'']]){
    if(at>last){
      const step=at-last
      await p.clock.runFor(step-40)
      await p.clock.fastForward(40)
    }
    last=at
    const screen=await p.evaluate(()=>{
      const roster=document.querySelector('#roster-tag')
      return [document.querySelector('#garden').dataset.mode,roster.hidden?'':roster.textContent,
        document.querySelector('#skip').hidden,document.querySelector('#arena').getContext('webgl2').getError()]
    })
    assert.deepEqual(screen,['playing',tag,false,0],id)
    await capture(id,p,{at,tag})
  }
  await p.clock.resume()
  await wait('map')
  await frame()
}

async function panels(){
  const pins=p.locator('.pin:visible')
  assert.deepEqual(await pins.allTextContents(),labels)
  const rects=await pins.evaluateAll(list=>list.map(el=>{
    const {x,y,width:w,height:h}=el.getBoundingClientRect()
    return {x,y,w,h,hit:el.contains(document.elementFromPoint(x+w/2,y+h/2))}
  }))
  let gap=Infinity
  for(const [i,a] of rects.entries()){
    assert.ok(a.hit&&a.x>0&&a.y>0&&a.x+a.w<1920&&a.y+a.h<1080)
    for(const b of rects.slice(0,i))gap=Math.min(gap,Math.max(a.x-b.x-b.w,b.x-a.x-a.w,a.y-b.y-b.h,b.y-a.y-a.h))
  }
  assert.ok(gap>7)
  await capture('hub',p,{rects,gap})
  const originals=[]
  for(const id of ['about','music']){
    assert.deepEqual(media,[])
    await p.click('[data-zone='+id+']')
    await wait('detail')
    await p.waitForFunction(()=>[...document.querySelectorAll('#drawer img')].every(i=>i.complete&&i.naturalWidth>0))
    await p.evaluate(()=>document.fonts.ready)
    assert.equal(await pins.count(),0)
    if(id==='about'){
      assert.deepEqual(await p.locator('.ratings b').allTextContents(),['94','91','96','92','97','93'])
      assert.equal(await p.locator('.card-front:visible').count(),1)
    }else{
      await p.waitForFunction(()=>document.querySelector('.music[data-track=nsy] .turntable.spinning')&&document.querySelector('.music progress').value>.04)
      assert.equal(media[0],'/audio/nsy-chorus.mp3')
      assert.equal(await p.locator('[data-play]').textContent(),'暂停')
      assert.equal(await p.locator('[data-song]').count(),3)
    }
    await frame()
    const bounds=await p.locator('#drawer').boundingBox()
    assert.ok(bounds.x>=960&&bounds.x+bounds.width<=1920.5)
    assert.ok(await p.locator('#panel-scroll').evaluate(el=>el.scrollHeight<=el.clientHeight+1&&el.scrollWidth<=el.clientWidth+1),id+' clipped')
    originals.push(await capture(id,p,{bounds}))
    await p.click('#timeout')
    await wait('map')
  }
  // Two mutually exclusive drawers. Pair the right 960 CSS pixels of
  // each native screenshot at 1:1, retaining both unmodified full frames.
  const pair=await b.newPage({viewport:report.viewport,deviceScaleFactor:2})
  await pair.setContent('<style>body{margin:0;display:flex}div{width:960px;height:1080px;overflow:hidden}img{width:1920px;display:block;margin-left:-960px}</style><div><img></div><div><img></div>')
  await pair.evaluate(async images=>Promise.all([...document.images].map((el,i)=>{
    el.src='data:image/png;base64,'+images[i]
    return el.decode()
  })),originals.map(buf=>buf.toString('base64')))
  const comparison=await capture('ui',pair,{sources:['about','music']})
  const half=(png,left)=>sharp(png).extract({left,top:0,width:1920,height:2160}).removeAlpha().raw().toBuffer()
  for(const [i,png] of originals.entries()){
    assert.ok((await half(comparison,1920*i)).equals(await half(png,1920)),'UI pair resampled')
  }
  await pair.close()
}

try{
  assert.ok(dist,'Production build required')
  p.on('request',req=>{if(req.resourceType()==='media'||/\.mp3(\?|$)/i.test(req.url()))media.push(new URL(req.url()).pathname)})
  await walk()
  await panels()
  assert.deepEqual(errors,[])
  writeFileSync(out+'frames.json',JSON.stringify({...report,browser:b.version(),shots,media,errors},null,2))
}finally{await b.close();await server.close()}
