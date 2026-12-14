import assert from 'node:assert/strict'
import {createHash} from 'node:crypto'
import {mkdirSync,readFileSync,writeFileSync} from 'node:fs'
import sharp from 'sharp'
const out='artifacts/wp3/'
const report=JSON.parse(readFileSync(out+'report.json','utf8'))
const names=JSON.parse(readFileSync('src/content/zh.json','utf8')).views
const {stage,shots,timings}=report
const groups=[
  ['镜头与球馆','起步、两次击掌、出场和全景。这里核验五个取景位置的布景与光照。',['tunnel','george','tatum','exit','hub']],
  ['场内细节','球衣、肤色、观众动作、篮网与顶棚。',['face','hero','george-hit','tatum-hit','crowd','crowd-second','rafters','basket','floor']],
  ['枫木反射','保持相同的拍摄参数和材质，依次对比正常画面、1.35 秒后、反射强度归零、关闭反射模糊。',['parquet','parquet-second','parquet-dry','parquet-sharp']],
  ['机位边界','全景控制条及旋转、仰俯和变焦边界。',['hub-ui','hub-left','hub-right','hub-close','exit-close','tunnel-close','hero-left','face-right','tatum-left','george-right','crowd-right','rafters-right','parquet-close','floor-right','basket-left']]
]
const suffix={ui:'操作界面',second:'1.35 秒后',dry:'关闭反射',sharp:'关闭模糊',hit:'火花与波纹',close:'推近',left:'左转',right:'右转'}
const label=id=>{const [view,v]=id.split('-');return names[view]+(v?' · '+suffix[v]:'')}
assert.equal(report.scope,'WP3 arena')
assert.equal(report.deviceScaleFactor,2)
assert.deepEqual(stage.render,[3840,2160])
assert.deepEqual(stage.mirror,stage.render)
assert.equal(stage.flags.filter(f=>f.personal).length,1)
assert.equal(new Set(stage.flags.filter(f=>!f.personal).map(f=>f.year)).size,18)
assert.deepEqual(stage.effects.slice(0,3).sort(),['BloomEffect','DepthOfFieldEffect','SMAAEffect'])
assert.deepEqual(Object.keys(timings).sort(),Object.keys(names).sort())
for(const [id,t] of Object.entries(timings)){
  assert.ok(t.frames>=360&&t.fps>=59.9&&t.p95<=16.8,id+' frame budget')
}
const ids=groups.flatMap(g=>g[2])
assert.deepEqual(Object.keys(shots).sort(),ids.slice().sort())
const hashes=new Set(),images={}
mkdirSync(out+'preview',{recursive:true})
for(const id of ids){
  const png=readFileSync(out+id+'.png'),m=shots[id]
  assert.equal(createHash('sha256').update(png).digest('hex'),m.sha256,id)
  assert.ok(!hashes.has(m.sha256),id+' duplicate')
  hashes.add(m.sha256)
  assert.deepEqual([png.readUInt32BE(16),png.readUInt32BE(20)],stage.render)
  const pic=sharp(png).removeAlpha().resize(id==='hub'?1920:960)
  const data=await pic.clone().raw().toBuffer()
  const n=data.length/3
  let Y=0,Y2=0,green=0,black=0
  for(let i=0;i<data.length;i+=3){
    const r=data[i],g=data[i+1],b=data[i+2]
    const y=.2126*r+.7152*g+.0722*b
    if(y<5)black++
    if(g>64&&g>r*1.2&&g>b*1.055)green++
    Y+=y;Y2+=y*y
  }
  const sd=Math.sqrt(Y2/n-(Y/n)**2)
  images[id]={luma:Y/n,green:green/n,black:black/n,sd}
  assert.ok(Y/n>40&&black/n<.02&&sd>22,'Blank or underexposed frame '+id)
  await pic.webp({quality:87}).toFile(out+'preview/'+id+'.webp')
}
for(const id of ['crowd','crowd-second','hub']){
  assert.ok(images[id].luma>95&&images[id].green>.18,'Stand colour and exposure '+id)
}
const region={left:480,top:1050,width:2880,height:950}
const [a,b,c,d]=await Promise.all(groups[2][2].map(id=>{
  assert.equal(shots[id].reflected,1)
  return sharp(out+id+'.png').extract(region).removeAlpha().raw().toBuffer()
}))
function mad(x,y){
  let s=0
  for(let i=0;i<x.length;i++)s+=Math.abs(x[i]-y[i])
  return s/x.length
}
// Subtract dry maple before measuring the horizontal high-frequency signal.
function contrast(x){
  let s=0
  const stride=region.width*3
  for(let j=0;j<x.length;j+=stride)for(let i=j+3;i<j+stride;i++)
    s+=Math.abs((x[i]-c[i])-(x[i-3]-c[i-3]))
  return s/(x.length-3*region.height)
}
// "changed" is temporal mean absolute error, not a pixel proportion.
// Also count pixels affected by the wet/dry toggle on the same frame.
let affected=0
for(let i=0;i<a.length;i+=3){
  if(Math.max(Math.abs(a[i]-c[i]),Math.abs(a[i+1]-c[i+1]),Math.abs(a[i+2]-c[i+2]))>=3)affected++
}
const floor={region,reflected:mad(a,c),affected:affected/(region.width*region.height),changed:mad(a,b),
  filtered:mad(a,d),blurGradient:contrast(a),sharpGradient:contrast(d)}
console.log('Maple',floor,'stands',images.crowd,'hub',images.hub)
assert.ok(floor.reflected>3&&floor.changed>.5&&floor.filtered>1.5,'Reflection missing, static or unfiltered')
assert.ok(floor.blurGradient<floor.sharpGradient*.9,'Insufficient optical blur')
const summary={images,floor}
writeFileSync(out+'measurements.json',JSON.stringify(summary,null,2))
const fps=Object.values(timings).map(m=>m.fps)
const slowest=Math.max(...Object.values(timings).map(m=>m.p95))
const f=n=>n.toFixed(1)
const gpu=stage.gpu.replace(/[&<>]/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;'}[c]))
const link=(id,caption=true)=>`<a class="shot" href="${id}.png" target="_blank" rel="noopener">
  <img src="preview/${id}.webp" alt="${label(id)}" width="960" height="540">
  ${caption?`<span>${label(id)}<i>4K ↗</i></span>`:''}</a>`
const cards=groups.map(([title,desc,list],i)=>`<section id="s${i}"><h2><b>0${i+1}</b>${title}</h2>
  <p>${desc}</p><div class="grid g${i}">${list.map(id=>link(id)).join('')}</div>
  ${i===2?`<aside>同一片 2880 × 950 像素木地板上，启用倒影使每通道平均变化 ${f(floor.reflected)} 级。扣除木纹后，模糊使倒影的横向高频变化降低 ${f(100*(1-floor.blurGradient/floor.sharpGradient))}%。</aside>`:''}
  ${i===1?`<aside>看台近景平均亮度为 ${f(images.crowd.luma)} / 255，绿色像素占 ${f(100*images.crowd.green)}%。按 Rec.709 权重计算画面亮度，绿色统计采用 G &gt; 64、G &gt; 1.2R 且 G &gt; 1.055B。</aside>`:''}</section>`).join('')
const rows=Object.entries(timings).map(([id,t])=>`<tr><th><a href="${id}.png">${label(id)} ↗</a></th>
  <td>${t.frames}</td><td>${f(t.fps)}</td><td>${f(t.p50)}</td><td>${f(t.p95)}</td><td>${t.over33}</td></tr>`).join('')
writeFileSync(out+'index.html',`<!doctype html><html lang="zh-CN"><head><meta charset="utf-8">
<meta name="viewport" content="width=device-width,initial-scale=1"><title>RAZER #0 · 球馆核验</title>
<style>
*{box-sizing:border-box}body{background:#f7f5ec;color:#103c30;margin:0;font:16px/1.6 "Microsoft YaHei",sans-serif}
main,header>div,nav{width:min(91vw,1460px);margin:auto}header{background:#063528;color:#fffaf0;padding:34px 0 36px;border-top:6px solid #ebc879}
header>div{display:flex;align-items:end;justify-content:space-between;gap:30px;flex-wrap:wrap}
small,nav,i,b{font:bold 13px/1.5 Arial,sans-serif;letter-spacing:.07em}small{color:#ffde95}
h1{font-size:clamp(36px,3.4vw,55px);margin:8px 0;line-height:1.2}p{margin:0 0 16px}header p{margin:0;color:#c1ddd1}
a{color:inherit;text-decoration:none}a:hover,a:focus-visible{color:#008a4b;text-decoration:underline}
nav{display:flex;gap:26px;flex-wrap:wrap;padding:20px 0}nav a:last-child{margin-left:auto}
strong{color:#fbd987;font:800 clamp(24px,2.3vw,38px)/1.2 Arial,sans-serif}
.stats{display:flex;gap:clamp(18px,3vw,52px)}.stats span{display:grid;gap:5px}
.shot{display:block;background:#fff;overflow:hidden;border-radius:5px;box-shadow:0 1px 2px #082c2122}
img{width:100%;height:auto;display:block}.shot span{display:flex;justify-content:space-between;padding:11px 15px;font-weight:bold}
i{color:#80612f}section{padding:34px 0;border-bottom:1px solid #b5c8bd}h2{font-size:27px;margin:0 0 7px}b{color:#8e601d;font-size:17px;margin-right:16px}
.grid{display:grid;grid-template-columns:repeat(3,1fr);gap:17px}.g2{grid-template-columns:repeat(2,1fr)}
.g0{grid-template-columns:repeat(6,1fr)}.g0>*{grid-column:span 2}.g0>*:nth-child(n+4){grid-column:span 3}
aside{margin:22px 0 0;padding:18px 22px;background:#e8ecde;border-left:4px solid #b59147}
table{width:100%;border-collapse:collapse;font-variant-numeric:tabular-nums}td,th{text-align:right;padding:.65em;border-bottom:1px solid #c5cfc4;white-space:nowrap}th:first-child{text-align:left}
thead{background:#123f31;color:white}.wrap{overflow:auto}footer{padding:30px 0 72px}footer a{font-weight:700;margin-right:24px;text-decoration:underline}
@media(max-width:760px){.grid{grid-template-columns:1fr}.g0>*:nth-child(n){grid-column:span 1}nav{gap:14px}body{font-size:14px}nav a:last-child{margin-left:0}}
</style></head><body>
<header><div><div><small>RAZER #0　 /　 WP3　 /　 BOSTON</small><h1>主场球馆核验</h1>
<p>Playwright · 1920 × 1080 @2x　点击画面查看 3840 × 2160 原帧</p></div>
<div class="stats"><span><strong>${stage.fans.toLocaleString('en-US')}</strong>3D 球迷</span>
<span><strong>${f(Math.min(...fps))}</strong>最低机位平均 FPS</span><span><strong>${f(slowest)} ms</strong>最高 P95 帧时</span></div></div></header>
<nav>${groups.map(([title],i)=>`<a href="#s${i}">${title}</a>`).join('')}<a href="#fps">性能记录 ↘</a></nav>
<main>${link('hub',false)}
<aside>本轮覆盖球馆和角色同场渲染，共 ${ids.length} 张原帧。完整的连续跟拍、8 个引导牌排布和第六帧球员卡与唱片机分别留给 WP4、WP5、WP6，整站验收仍待完成。</aside>
${cards}<section id="fps"><h2><b>05</b>帧时记录</h2><p>${gpu}</p>
<p>每个机位预热 60 帧后按浏览器动画帧回调采样。保留 4× MSAA、半浮点 HDR、N8AO、跟焦景深、Bloom、SMAA 和 4K 平面反射。视野内没有地板时跳过反射。数据仅代表本机。</p>
<div class="wrap"><table><thead><tr><th>机位</th><th>帧数</th><th>平均 FPS</th><th>P50 毫秒</th><th>P95 毫秒</th><th>超过 33.4 毫秒</th></tr></thead>
<tbody>${rows}</tbody></table></div>
${stage.warnings.length?'<aside>图形驱动报告了着色器警告，详情见原始报告。</aside>':''}</section>
<footer><a href="report.json">原始报告 ↗</a><a href="measurements.json">图像测量 ↗</a></footer>
</main></body></html>`)
console.log(ids.length,'originals,',fps.length,'cameras,',out+'index.html')
