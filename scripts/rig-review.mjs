import { readFileSync, writeFileSync, existsSync } from 'node:fs'
import { join } from 'node:path'
import assert from 'node:assert/strict'

const dir = 'artifacts/wp1'
assert.ok(existsSync(join(dir,'motions.mp4')), 'Run npm run test:rig -- --video first')
const read = path => JSON.parse(readFileSync(path,'utf8'))
const audit = read('.local/rig/audit.json')
const report = read(join(dir,'report.json'))
const extra = join(dir,'measure.json')
const secondary = existsSync(extra) ? read(extra) : null
assert.equal(report.motionSha256,audit.motionSha256)
assert.equal(report.packedSha256,audit.packedSha256)
assert.ok(report.shots.length>0)
const paired = Object.values(report.metrics).map(m=>m.contact).filter(Boolean)
const gaps = paired.flatMap(c=>c.hits.map(h=>h.gapMm))
const samples = paired.reduce((n,c)=>n+c.samples,0)
const overlaps = paired.flatMap(c=>c.intersections).length
const fps = [report]
if (secondary?.packedSha256 === audit.packedSha256 && secondary.motionSha256 === audit.motionSha256) fps.push(secondary)
const labels = ['步行 · 背面','步行 · 正面','左手击掌','右手击掌','左手 · 掌心','右手 · 掌心','左手 · 接触','右手 · 接触','双段招呼 · 拍掌','拍掌特写','双段招呼 · 碰拳','碰拳特写','双臂欢呼','鼓掌','鼓掌特写','转身','握拳致意','举拳特写','通道慢跑']
assert.equal(labels.length,report.shots.length)
const chapterLabels = ['步行','左手击掌','右手击掌','击掌与碰拳','双臂欢呼','鼓掌','转身握拳','通道慢跑']
const chapters = [0,168,225,282,505,680,750,948]
const gallery = report.shots.map(([id,name,f],i)=>{
  const img = readFileSync(join(dir,id+'.png'))
  assert.deepEqual([img.readUInt32BE(16),img.readUInt32BE(20)],[3840,2160])
  return `<a href="${id}.png" target="_blank" rel="noopener"><img loading="lazy" width="3840" height="2160" alt="${labels[i]}" src="${id}.png"><div>${labels[i]} <small>F ${String(f).padStart(3,'0')} ↗</small></div></a>`
}).join('')
const perf = fps.map((r,i)=>{
  const [close,wide] = r.performance
  const gpu = close.adapter.split(', ')[1]?.split(' (0x')[0] ?? close.adapter
  const ok = r.performance.every(p=>p.fps>=59.9 && p.p95Ms<=16.8)
  return `<tr><th>${gpu}</th><td>${close.fps.toFixed(1)} / ${close.p95Ms.toFixed(1)}</td><td>${wide.fps.toFixed(1)} / ${wide.p95Ms.toFixed(1)}</td><td class="${ok?'ok':'warn'}"><a href="${i?'measure':'report'}.json">${ok?'达标':'未达标'} ↗</a></td></tr>`
}).join('')
const html = `<!doctype html>
<html lang="zh-CN">
<meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1">
<title>RAZER #0 · WP1 动作核验</title>
<style>
*{box-sizing:border-box}body{margin:0;background:#f6f6ee;color:#103d31;font:16px/1.65 Inter,"Microsoft YaHei",sans-serif;font-variant-numeric:tabular-nums}
main{width:min(1320px,92%);margin:auto;padding-bottom:72px}header,section,figure div{display:flex;align-items:center;justify-content:space-between}
header{padding:22px 0 12px;border-bottom:1px solid #bdd3c8}b{font-weight:900}small{letter-spacing:.12em;font-size:.78rem;color:#486c60;font-weight:600}
h1{font-size:clamp(32px,3.6vw,56px);margin:24px 0 5px;letter-spacing:-.04em}h2{font-size:26px;margin:38px 0 10px}p{margin:0 0 24px;color:#44635b}
section{align-items:stretch;gap:1.5vw}video{display:block;width:72%;border-radius:12px;aspect-ratio:16/9;background:#dae6de}nav{flex:1;display:flex;flex-direction:column;gap:4px}
button{flex:1;text-align:left;border:0;border-radius:6px;padding:6px 15px;color:inherit;background:transparent;font:inherit;cursor:pointer}
button span{font-size:12px;padding-right:18px;color:#99773d;font-weight:bold}button:hover{background:#e5eee7}button.active{color:white;background:#075538}button.active span{color:#e4bf77}
article{display:grid;grid-template-columns:repeat(4,1fr);margin:24px 0;gap:18px}article div{border-top:2px solid #b79050;padding:14px 0 0}article b{display:block;font-size:clamp(18px,1.75vw,30px)}
a{color:inherit;text-decoration:none}table{border-collapse:collapse;width:100%;min-width:640px;text-align:left}th,td{padding:13px 14px;border-bottom:1px solid #cedbd3}
thead{font-size:14px;background:#e4ece2}td.ok{color:#037349}td.warn{color:#90520d}td a:hover{text-decoration:underline}
figure{display:grid;grid-template-columns:repeat(3,1fr);gap:20px;margin:0}figure a{background:#fff;border:1px solid #dfebe2;border-radius:10px;overflow:hidden}
figure a:hover{outline:2px solid #176b47}figure img{display:block;width:100%;height:auto}figure div{padding:12px 16px;font-weight:650}
@media(max-width:920px){section{display:block}video{width:100%}nav,figure,article{display:grid;grid-template-columns:repeat(2,1fr)}nav{margin-top:10px}button{padding:8px}button span{padding-right:7px}}
@media(max-width:560px){figure{grid-template-columns:1fr}header small{font-size:10px}body{font-size:14px}}
</style>
<main>
<header><b>RAZER &nbsp;#0</b><small>WP1 &nbsp; / &nbsp; MOTION REVIEW</small></header>
<h1>骨骼与动作核验</h1>
<p>Mixamo Bryce 技术基底 · 65 个关节 · 30 个带权重的指节。正式角色、球衣和球馆在后续阶段验收。</p>
<section><video muted controls playsinline preload="metadata" poster="dap.png" src="motions.mp4"></video>
<nav>${chapters.map((f,i)=>`<button data-frame="${f}"><span>0${i+1}</span>${chapterLabels[i]}</button>`).join('')}</nav></section>
<article>
<div><small>动作库</small><b>${audit.clips.length} 段 · 60 Hz</b></div>
<div><small>手部采样</small><b>${samples.toLocaleString('en-US')} 次</b></div>
<div><small>双手网格相交</small><b>${overlaps} 次</b></div>
<div><small>${gaps.length} 个接触点的间隙</small><b>${Math.min(...gaps).toFixed(3)} – ${Math.max(...gaps).toFixed(3)} mm</b></div>
</article>
<p>左右击掌、双段招呼和转身握拳由抬手、握手、转身和挥拳等采集动作编排。双段招呼在第 26 帧击掌、第 56 帧碰拳，视频中以 0.28 倍速回放这一段。逐帧核验使用下方原图。</p>
<h2>浏览器实测</h2><p>Chrome 以 1920 × 1080、DPR 2 渲染双人动作。每组预热 60 帧，再采集 360 帧。表内为平均 FPS / P95 帧时（毫秒）。点击结果可查看实测记录。视频另以 1080p60 离线编码。</p>
<div style="overflow:auto"><table><thead><tr><th>显卡</th><th>近景 · 0.28×</th><th>全身 · 1×</th><th>60 FPS</th></tr></thead><tbody>${perf}</tbody></table></div>
<h2>${labels.length} 张动作帧</h2>
<p>点击任一画面查看 3840 × 2160 原图。帧号自 0 起算。掌心机位单独展示指节。双人接触与相交检查使用两副完整蒙皮。</p>
<figure>${gallery}</figure>
</main>
<script>
const video=document.querySelector('video'), buttons=Array.from(document.querySelectorAll('button'))
buttons.forEach(b=>b.onclick=()=>{video.currentTime=Number(b.dataset.frame)/60;video.play()})
function sync(){const n=video.paused && !video.currentTime ? -1 : buttons.findLastIndex(b=>Number(b.dataset.frame)<=video.currentTime*60+.001);buttons.forEach((b,i)=>b.classList.toggle('active',n===i))}
video.ontimeupdate=sync
sync()
</script>
</html>`
writeFileSync(join(dir,'index.html'),html,'utf8')
console.log('Local gallery written',report.shots.length,'frames')
