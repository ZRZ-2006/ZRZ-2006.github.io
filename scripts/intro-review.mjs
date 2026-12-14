import assert from 'node:assert/strict'
import {createHash} from 'node:crypto'
import {existsSync,readFileSync,writeFileSync,mkdirSync,copyFileSync} from 'node:fs'
import sharp from 'sharp'

const root='artifacts/wp4/'
const json=file=>JSON.parse(readFileSync(root+file+'.json','utf8'))
const {stage,shots,check}=json('report'),{hands,taps}=json('strikes')
const play=json('play'),built=existsSync(root+'dist.json')?json('dist'):null
const movie=existsSync(root+'entrance.mp4')
const names={
  clock:'就绪 · 中文','clock-en':'就绪 · English',tunnel:'通道起步',walk:'肩后伴行',
  white:'怀特  #9',pritchard:'普里查德  #11',hauser:'豪瑟  #30',queta:'克塔  #88',
  'george-in':'乔治 · 推近',george:'乔治 · 击掌','george-spark':'乔治 · 火花','george-fist':'乔治 · 碰拳',
  'tatum-in':'塔图姆 · 推近',tatum:'塔图姆 · 击掌','tatum-spark':'塔图姆 · 火花','tatum-fist':'塔图姆 · 碰拳',
  light:'出口 · 白闪',exit:'广角出场','fan-right':'前排 · 右侧','fan-left':'前排 · 左侧',
  tilt:'抬镜 · 大屏与旗帜',approach:'跑向中圈',center:'中圈停步',pivot:'转身',front:'正面仰拍',
  salute:'握拳致意',lineup:'首发播报',crane:'拉升起点',spiral:'螺旋升空',high:'俯瞰球馆',panorama:'拉升终点',hub:'现场 · 球馆全景'
}
const ids=Object.keys(names)
assert.equal(Object.keys(shots).length,29)
assert.equal(ids.length,32)
assert.equal(hands.length,8)
assert.equal(taps.length,14)
const measurements={}
mkdirSync(root+'preview',{recursive:true})
copyFileSync('node_modules/@fontsource/anton/files/anton-latin-400-normal.woff2',root+'preview/anton.woff2')
for(const id of ids){
  const b=readFileSync(root+id+'.png')
  const hash=createHash('sha256').update(b).digest('hex')
  const shot=shots[id]
  if(shot)assert.equal(hash,shot.sha256,id+' changed')
  const pic=sharp(b)
  const {width,height}=await pic.metadata()
  assert.deepEqual([width,height],[3840,2160])
  await pic.clone().resize(960).webp({quality:88}).toFile(root+'preview/'+id+'.webp')
  const rgb=await pic.removeAlpha().raw().toBuffer()
  let green=0,luma=0
  for(let i=0;i<rgb.length;i+=3){
    const r=rgb[i],g=rgb[i+1],b=rgb[i+2]
    if(g>72&&g>1.15*r&&g>1.05*b)green++
    luma+=.2126*r+.7152*g+.0722*b
  }
  const mean=luma/(width*height),ratio=green/(width*height)
  assert.ok(mean>7&&mean<245,id+' exposure')
  if(['tilt','exit','hub','panorama'].includes(id))assert.ok(mean>80&&ratio>.075,id+' stands')
  measurements[id]={width,height,mean,green:ratio,sha256:hash}
}
writeFileSync(root+'measurements.json',JSON.stringify(measurements,null,2))
const range=items=>`${Math.min(...items).toFixed(3)} – ${Math.max(...items).toFixed(3)} mm`
const timing=(data,source)=>['full','short'].map((key,i)=>{
  const p=data[key]
  assert.ok(p.fps>=59.9&&p.p95<=16.8)
  assert.deepEqual(data.interaction.issues,[])
  return `<tr><th>${source} · ${i?'短版':'完整版'}</th><td>${p.duration.toFixed(2)} s</td>
    <td>${p.frames}</td><td>${p.fps.toFixed(1)}</td><td>${p.p95.toFixed(1)} ms</td><td>${p.max.toFixed(1)} ms</td><td>${p.over33.length}</td></tr>`
}).join('')
const cuts=[[0,'起步伴行'],[2.17,'交替击掌'],[8.53,'乔治'],[11.35,'塔图姆'],[13.29,'出通道'],[16.94,'中圈'],[20.57,'螺旋拉升']]
const frames=ids.map(id=>{
  const s=shots[id]
  const meta=s?`${s.t.toFixed(2)} s · ${Math.round(s.mm)} mm${s.speed<.995?' · '+s.speed.toFixed(2)+'×':''}`:'3840 × 2160'
  return `<a href="${id}.png" target="_blank" rel="noopener"><img width="960" height="540" src="preview/${id}.webp" alt="${names[id]}"><div><b>${names[id]}</b><small>${meta}</small></div></a>`
}).join('')
const page=`<!doctype html><html lang="zh-CN"><meta charset="utf-8">
<meta name="viewport" content="width=device-width,initial-scale=1">
<title>Tunnel Walk · RAZER #0 入场核验</title>
<style>
@font-face{font-family:Anton;src:url(preview/anton.woff2)}*{box-sizing:border-box}
body{--lime:#53e891;--gold:#f1d48e;--pale:#a8bfb4;--line:#25473b;margin:0;background:#061914;color:#f4f4df;font:15px/1.65 'Segoe UI','Microsoft YaHei',sans-serif;font-variant-numeric:tabular-nums}
main{max-width:1520px;margin:auto;padding:0 4.5vw 72px}header,nav,.grid div,.row,section h2{display:flex;align-items:center;justify-content:space-between}
header{height:72px;border-bottom:1px solid var(--line);font:bold 14px 'Segoe UI';letter-spacing:.1em}
header b,.row b,a{color:var(--lime)}a{text-underline-offset:5px;text-decoration-thickness:1px}
a:hover,a:focus-visible{color:#fff}h1,h2,p,figure{margin:0}h1{font:normal clamp(48px,6vw,100px)/1.15 Anton;letter-spacing:-.015em;transform:skew(-5deg);margin:27px 0 23px .04em}
em{color:var(--gold);font-style:normal}span,.desc,p{color:var(--pale)}.row span{font-size:15px}
.deck{display:grid;grid-template-columns:minmax(0,2.25fr) 1fr;align-items:center;gap:3.4vw}
video,.deck img{width:100%;display:block;background:black;aspect-ratio:16/9}
nav{padding:16px 0;gap:7px;flex-wrap:wrap}button{display:block;border:none;cursor:pointer;font:inherit;font-size:14px;color:#eaf9eb;background:transparent;border-bottom:1px solid var(--line);padding:6px 0}button:hover,button:focus-visible{color:var(--lime);border-color:currentColor}
button span{color:var(--gold);font:15px Anton;letter-spacing:.035em;margin-right:7px}
aside h2{font-size:25px;margin:6px 0 13px}aside div{border-top:1px solid var(--line);padding:11px 0}aside strong{display:block;font-size:18px;font-weight:600;color:var(--gold)}
aside p{margin:2px 0 16px}aside a{margin-right:18px}.desc{font-size:14px}section{padding-top:25px}
section h2{padding:17px 0;border-top:1px solid var(--line);font-size:24px}
small{font:normal 13px/1.6 'Segoe UI','Microsoft YaHei',sans-serif;color:var(--pale);letter-spacing:.03em}
.grid{display:grid;grid-template-columns:repeat(3,minmax(0,1fr));gap:23px 17px}
.grid img{display:block;width:100%;height:auto;border:1px solid var(--line)}.grid a{text-decoration:none;color:#f5f4df}
.grid a:hover img{border-color:var(--lime)}.grid div{padding-top:7px;gap:4px;flex-wrap:wrap}
.grid b{font-size:15px}.numbers{overflow-x:auto}table{border-collapse:collapse;width:100%;white-space:nowrap}
th,td{border-bottom:1px solid var(--line);text-align:right;padding:10px}th:first-child{text-align:left;padding-left:0}thead th{color:var(--pale);font-weight:400}td:nth-child(4){color:var(--lime);font-weight:700}
section p{margin:15px 0}footer{margin-top:36px;border-top:1px solid var(--line);padding-top:24px}footer a{margin-right:20px;display:inline-block}
@media(max-width:950px){.deck{display:block}.grid{grid-template-columns:repeat(2,minmax(0,1fr))}.row span{display:none}aside{margin-top:20px}}
@media(max-width:570px){.grid{grid-template-columns:1fr}section h2{display:block}section h2 small{display:block}header{font-size:11px}}
</style><main>
<header><b>RAZER #0　 /　 GARDEN</b><span>WP4　 /　 入场核验</span></header>
<div class="row"><h1>TUNNEL <em>WALK</em></h1><span>实机采集　·　1920 × 1080　/　DPR 2</span></div>
<div class="deck">
<figure>${movie?`<video controls playsinline muted preload="metadata" poster="preview/tatum.webp" src="entrance.mp4"></video>
<nav aria-label="跳转镜头">${cuts.map(([t,label])=>`<button type="button" data-time="${t}"><span>${t.toFixed(2)}</span>${label}</button>`).join('')}</nav>`:'<img alt="塔图姆击掌" src="tatum.png">'}
</figure>
<aside><h2>从通道到中圈</h2>
<p>四次交替击掌后，镜头先后推向乔治和塔图姆。沿两侧前排跑向中圈，转身致意，镜头一路升至全景。</p>
<div><span>双星触掌　·　08.53 s / 11.35 s</span><strong>0.28×　 68 mm　 ±4.5°</strong></div>
<div><span>队友击掌与碰拳　·　8 个接触点</span><strong>${range(check.hands)}</strong></div>
<div><span>前排双手连拍　·　14 个接触点</span><strong>${range(check.fans)}</strong></div>
<p class="desc">间距取接触帧两侧网格的最近距离。全程抽检 ${check.samples.toLocaleString('en')} 个姿态，最低鞋底距地面 ${(check.minTread*1000).toFixed(2)} mm。</p>
${movie?'<a href="entrance.mp4">无声回放 ↗</a>':''}<a href="#frames">查看 4K 原帧 ↓</a>
</aside></div>
<section><h2>浏览器实时播放 <small>Chrome · ${stage.gpu.split(', ')[1].split(' (0x')[0]}</small></h2>
<div class="numbers"><table><thead><tr><th>测试版本</th><th>用时</th><th>帧间隔样本</th><th>平均 FPS</th><th>帧时 P95</th><th>最长帧</th><th>超过 33.4 ms</th></tr></thead>
<tbody>${timing(play,'开发版')}${built?timing(built,'生产版'):''}</tbody></table></div>
<p class="desc">在前台连续播放，采样浏览器 requestAnimationFrame。画面与反射缓冲均为 3840 × 2160，启用 4× MSAA、N8AO、动态景深、Bloom 与 SMAA。视频按固定时间步长离线编码为 1080p60。计分器 24 → 0、重访短版、完整重播、跳过按钮与 Esc 均单独复测。</p></section>
<section id="frames"><h2>镜头与操作记录 <small>32 张实机截图　/　点击打开 3840 × 2160 原图</small></h2><div class="grid">${frames}</div></section>
<footer><p>本页覆盖 WP4 的入场和球馆全景。八个引导牌的布局留到 WP5，球员卡与唱片机画面留到 WP6。全站六帧终检在 WP7 进行。</p>
<p><a href="play.json">开发版播放数据</a>${built?'<a href="dist.json">生产版播放数据</a>':''}<a href="report.json">镜头参数</a><a href="strikes.json">姿态与接触</a><a href="measurements.json">曝光与摘要</a></p></footer>
</main><script>
const film=document.querySelector('video')
for(const button of document.querySelectorAll('[data-time]'))button.onclick=()=>{
  film.pause()
  film.currentTime=Number(button.dataset.time)
}
</script></html>`
writeFileSync(root+'index.html',page)
console.log('Review built',ids.length,'4K frames, movie:',movie,'production test:',!!built)
