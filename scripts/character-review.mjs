// Build a local, offline inspection page. Only audited runtime GLBs may be
// copied into public/models. Never ship raw FBX files or high-poly masters.
import {readFileSync,writeFileSync,existsSync,mkdirSync,copyFileSync,statSync} from 'node:fs'
import assert from 'node:assert/strict'
import sharp from 'sharp'
import {sha256} from './art-pack.mjs'
const out='artifacts/wp2/characters'
const local='.local/wp2/rig/'
const read=file=>JSON.parse(readFileSync(file,'utf8'))
const roster=read('src/content/roster.json')
const people=[{id:'razer',number:0,name:{en:'Razer Zhang',zh:'张瑞泽'}},...roster.slice().reverse(),
  {id:'lucky',name:{en:'Lucky',zh:'吉祥物'}}]
const motion='.local/rig/motions.meshopt.glb'
const motionSha256=sha256(motion)
assert.equal(motionSha256,read('.local/rig/audit.json').motionSha256)
const cert={scope:'WP2 character studies',viewport:[1920,1080],dpr:2,arenaGate:'pending',motionSha256,
  models:{},pairs:{},screenshots:0}
const candidates=[['motions',motion]]
const stats=value=>value.toLocaleString('en-US')
const frames={front:'正面',quarter:'斜侧',profile:'侧面',rear:'背面',portrait:'正面近景','face-key':'左侧光','face-fill':'右侧光',
  ear:'耳部',jersey:'胸前刺绣','walk-rear':'背号跟拍',palm:'张掌',dap:'握拳',cheer:'欢呼',jog:'慢跑',hat:'牛仔帽','hat-back':'帽檐背面',
  face:'表情',peek:'探头','walk-front':'迎面走来',left:'左侧击掌',right:'右侧击掌','open-left':'左掌','open-right':'右掌',
  'left-hand':'左掌接触','right-hand':'右掌接触','dap-hand':'击掌局部',tap:'碰拳','tap-hand':'碰拳局部',clap:'鼓掌','clap-hand':'掌心',
  turn:'转身',salute:'握拳致意','salute-hand':'握拳近景'}
const perf=m=>{assert.ok(m.fps>=59.9&&(m.p95Ms??m.p95ms)<=16.8,'Performance outside gate');return m.fps.toFixed(1)+' FPS'}
const colors=[]
const still=(dir,key)=>dir+'/'+key+'.png'
async function gallery(dir,keys,report,model=false){
  const cards=[]
  mkdirSync(out+'/'+dir+'/thumb',{recursive:true})
  for(const key of keys){
    const url=still(dir,key),file=out+'/'+url
    const tag=sha256(file)
    assert.equal(tag,model?report.shots[key].sha256:report.images[key],url)
    const source=sharp(file)
    const {width,height}=await source.metadata()
    assert.deepEqual([width,height],[3840,2160])
    cert.screenshots++
    const thumb=dir+'/thumb/'+key+'.webp'
    if(!existsSync(out+'/'+thumb)||statSync(out+'/'+thumb).mtimeMs<statSync(file).mtimeMs)
      await source.resize(640,360).webp({quality:90}).toFile(out+'/'+thumb)
    cards.push('<a href="'+url+'" target="_blank" rel="noopener"><img loading="lazy" width="640" height="360" src="'+thumb+'" alt="'+key+'">'+
      (key==='dap'&&!model?'击掌':frames[key]||key)+'</a>')
  }
  return '<details><summary>'+keys.length+' 张 4K 原帧</summary><div class="grid">'+cards.join('')+'</div></details>'
}
for(const {id,name,number} of people){
  const mascot=id==='lucky'
  const dir=id+(mascot?'-mascot':'-rig')
  const src=local+id+'.meshopt.glb'
  const info=read(local+id+'.json'),test=read(out+'/'+dir+'/report.json')
  assert.equal(test.sha256,info.modelSha256)
  assert.equal(test.sha256,sha256(src))
  assert.equal(test.dpr,2)
  assert.equal(test.details.bones,mascot?3:65)
  if(!mascot){
    assert.equal(info.motionSha256,motionSha256)
    assert.equal(test.details.clips.length,8)
    assert.equal(Object.keys(info.fingers).length,30)
    assert.ok(Object.values(info.fingers).every(v=>v>0))
    assert.ok(info.face.splitNormals&&info.face.core>300)
    assert.equal(test.details.cowboy,id==='razer')
  }
  const keys=Object.keys(test.shots)
  assert.equal(keys.length,mascot?6:id==='razer'?16:14)
  const triangles=test.shots.front.triangles
  cert.models[id]={sha256:test.sha256,triangles,bytes:info.bytes,bones:test.details.bones,
    normals:info.face,performance:test.performance}
  candidates.push([id,src])
  const focus=mascot?'peek':'portrait'
  const tag=mascot?'3 个关节':'65 个关节　'+perf(test.performance)
  colors.push(`<article class="model"><a href="${still(dir,focus)}" target="_blank"><img alt="${name.en}" loading="lazy" class="hero" src="${still(dir,focus)}"></a>
    <h3>${name.en} <i>${mascot?'':'#'+number}</i></h3><p>${name.zh}　·　${tag}</p>
    <p>${stats(triangles)} 三角面　·　${(info.bytes/1e6).toFixed(1)} MB</p>
    <p class="links"><a href="../../../${src}">模型 GLB ↗</a> <a href="${dir}/report.json">检测记录 ↗</a></p>
    ${await gallery(dir,keys,test,true)}</article>`)
}
const pairs=[]
for(const {id,name,number,star} of roster.slice().reverse()){
  const dir='razer-'+id, r=read(out+'/'+dir+'/report.json')
  for(const p of r.cast)assert.equal(p.sha256,cert.models[p.id].sha256)
  assert.deepEqual(r.cast.map(p=>p.id),['razer',id])
  assert.equal(r.motionSha256,motionSha256)
  assert.equal(r.shots.length,19)
  assert.deepEqual(r.viewport,[1920,1080])
  assert.equal(r.dpr,2)
  assert.deepEqual(r.performance.map(p=>[p.mode,p.speed,p.frames]),[['pair',.28,360],['full',1,360]])
  const clips=read('.local/rig/audit.json').clips
  assert.equal(Object.keys(r.metrics).length,clips.length)
  for(const [action,m] of Object.entries(r.metrics)){
    const clip=clips.find(c=>c.name===action)
    assert.ok(clip)
    if(clip.partner)assert.ok(m.guestSoleMm)
    if(clip.partner||clip.markers.beats)assert.ok(m.contact)
    assert.ok(m.minSoleMm>=0&&m.minSoleMm<1&&(action==='tunnel-jog'||m.maxSoleMm<1))
    assert.ok(m.maxDegrees>1&&m.maxDegrees<20&&m.rootErrorMm<.1)
    if(m.guestSoleMm)assert.ok(m.guestSoleMm[0]>=0&&m.guestSoleMm[1]<1)
    if(m.contact) {
      assert.equal(m.contact.samples,4*(clip.frames-1)+1)
      assert.deepEqual(m.contact.hits.map(h=>h.frame),Object.values(clip.markers).flat())
      assert.ok(m.contact.hits.every(hit=>hit.gapMm>0&&hit.gapMm<.5),id+' '+action)
      assert.deepEqual(m.contact.intersections,[])
      assert.deepEqual(m.contact.stray,[])
    }
  }
  const file=dir+'/motions.mp4'
  const [slap,fist]=r.metrics['star-dap'].contact.hits
  const media=star?`<div class="movie"><video playsinline preload="metadata" poster="${dir}/dap.png" src="${file}"></video>
    <button type="button" aria-label="播放 Razer 与 ${name.zh} 的动作视频"><span>▶　播放动作　·　00:16</span></button></div>`:
    `<a href="${dir}/right.png" target="_blank"><img loading="lazy" src="${dir}/right.png" alt="${name.en}"></a>`
  const shots=r.shots.map(([k])=>k)
  cert.pairs[id]={cast:r.cast,browserMode:r.browserMode,performance:r.performance,slap,fist,videoSha256:star?sha256(out+'/'+file):undefined}
  pairs.push(`<article class="pair">${media}<h3>${name.en} <i>#${number}</i></h3>
    <p>0.28× 近景 ${perf(r.performance[0])}　·　常速全身 ${perf(r.performance[1])}</p>
    <p>${r.browserMode==='headed'?'前台':'无头'} Chrome　·　P95 帧时 ${r.performance.map(p=>p.p95Ms.toFixed(1)).join(' / ')} ms</p>
    <p>击掌 ${slap.gapMm.toFixed(3)} mm　·　碰拳 ${fist.gapMm.toFixed(3)} mm</p>
    <p class="links"><a href="${dir}/report.json">动作与帧时 ↗</a> ${star?'<a href="'+file+'">视频 ↗</a>':''}</p>
    ${await gallery(dir,shots,r)}</article>`)
}
const html=`<!doctype html><html lang="zh-CN"><meta charset="utf-8"><title>Razer · 角色实机核验</title>
<meta name="viewport" content="width=device-width,initial-scale=1">
<style>
@font-face{font-family:Anton;src:url(../../../node_modules/@fontsource/anton/files/anton-latin-400-normal.woff2)}
*{box-sizing:border-box}body{margin:0;background:#f6f4ed;color:#073d30;font:16px/1.55 Arial,"Microsoft YaHei",sans-serif}
main,header div,nav{width:min(1640px,92%);margin:auto}
header{background:#083c30;color:#faf6ee;border-top:7px solid #c3a165;padding:2.2rem 0}
header div{display:flex;gap:2rem;align-items:flex-end;justify-content:space-between;flex-wrap:wrap}
h1,h2,h3,p{margin:0}h1,h3{font:400 clamp(2.4rem,5.2vw,5rem)/1.24 Anton,Impact,sans-serif;text-transform:uppercase;letter-spacing:.02em}
i{font-style:normal;color:#b08c49}header i{color:#f4d18d}h2{margin:2.4rem 0 1rem;font-size:1.5rem}
header span{font-weight:bold;font-size:.84rem;letter-spacing:.18em;color:#eee1bc}
h3{font-size:clamp(1.4rem,1.9vw,2rem);margin:1rem 0 .45rem}p{font-size:.94rem}
a{color:inherit;text-decoration:none}a:hover,summary:hover{color:#906727}nav{display:flex;flex-wrap:wrap;gap:1.4rem;padding:1.15rem 0;border-bottom:1px solid #c0cdc6;font-weight:700}
section,.grid{display:grid;grid-template-columns:repeat(2,minmax(0,1fr));gap:1.75rem 1.4rem;align-items:start}
section.players{grid-template-columns:repeat(4,minmax(0,1fr))}
video,img{display:block;width:100%;height:auto;aspect-ratio:16/9;object-fit:cover;background:#e8eee8}
.movie{position:relative}.movie button{position:absolute;inset:0;cursor:pointer;text-align:left;background:none;border:0;padding:0}
.movie button span{position:absolute;bottom:8%;left:3.5%;color:white;background:#073d30;padding:.65em 1.15em;border-radius:3px;font:bold clamp(12px,1vw,15px) "Microsoft YaHei",sans-serif}
.movie button:hover span,.movie button:focus-visible span{background:#007044}
.hero{aspect-ratio:1;object-fit:cover}.links{margin-top:.45rem;display:flex;gap:1.2rem;font-weight:bold;color:#007044}
details{border-top:1px solid #bdc9c0;margin-top:.7rem}summary{cursor:pointer;padding:.75rem 0;font-weight:bold}
.grid{gap:1rem;font-size:.88rem}.grid img{margin-bottom:.3rem}footer{padding:2rem 0;border-top:1px solid #b8c6be;margin-top:2rem;font-size:.94rem}
@media(max-width:1050px){section.players{grid-template-columns:repeat(2,minmax(0,1fr))}}
@media(max-width:710px){section,section.players{grid-template-columns:1fr}nav{gap:.7rem;font-size:.85rem}}
</style><header><div><section style="display:block"><span>RAZER　/　WP 02</span><h1>THE <i>LINEUP</i></h1></section>
<p>角色专项核验　·　${cert.screenshots} 张实机原帧<br>1920 × 1080　/　DPR 2　/　WebGL</p></div></header>
<nav><a href="#contact">双人动作</a><a href="#players">球员与吉祥物</a><a href="../index.html">三视图与材质 ↗</a><a href="audit.json">检测摘要 ↗</a><a href="../../../${motion}">八段动作 GLB ↗</a></nav>
<main><h2 id="contact">双人动作</h2><section>${pairs.join('')}</section>
<h2 id="players">球员与吉祥物</h2><section class="players">${colors.join('')}</section>
<footer>视频为 1080p60 离线编码。帧率来自独立角色场景，每种机位预热 60 帧后连续测量 360 帧。
球馆、入场、导航与界面的六张场景基准帧仍待验收。球员纹身为风格化图案。<br>
互动预览可在本地开发服务器的 <code>/scripts/rig-preview.html?partner=tatum</code> 与 <code>/scripts/rig-preview.html?partner=george</code> 切换动作和速度。</footer></main>
<script>
for(const box of document.querySelectorAll('.movie')){
  const button=box.querySelector('button'),video=box.querySelector('video')
  button.onclick=async()=>{
    for(const other of document.querySelectorAll('video'))if(other!==video)other.pause()
    try{await video.play();video.controls=true;button.hidden=true;video.focus({preventScroll:true})}
    catch{video.controls=true;button.hidden=true}
  }
}
</script></html>`
writeFileSync(out+'/audit.json',JSON.stringify(cert,null,2)+'\n')
writeFileSync(out+'/index.html',html)
if(process.argv.includes('--stage')){
  mkdirSync('public/models',{recursive:true})
  for(const [id,file] of candidates){
    const target='public/models/'+id+'.glb'
    copyFileSync(file,target)
    assert.equal(sha256(target),sha256(file))
  }
}
console.log('Character study',cert.screenshots,'frames',candidates.length,'GLBs')
