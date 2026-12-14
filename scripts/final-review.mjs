import assert from 'node:assert/strict'
import {writeFileSync} from 'node:fs'
import sharp from 'sharp'
import {budget,fingerprint,frames,hashFile,measure,read,reviewFrames,sourceHash} from './final-gates.mjs'

const out='artifacts/wp7/'
const preview=process.argv.includes('--preview')
const run=read(out+'run.json')
assert.equal(run.status,'captured','Run npm run test:final first')
assert.equal(run.source,sourceHash(),'Runtime inputs changed since capture')
assert.equal(run.build,fingerprint('dist/'),'Production build changed since capture')
const {'wp3/report':arena,'wp3/measurements':measures,'wp4/report':cinema,'wp4/dist':film,
  'wp6/report':hub,'wp6/dist':perf,'wp7/frames':capture}=run.records
const {shots,gpu,browser}=capture
assert.deepEqual(capture.errors,[])
assert.equal(capture.kind,'dist')
assert.deepEqual(gpu.viewport,[1920,1080,2])
assert.deepEqual(gpu.resolution,[3840,2160])
assert.doesNotMatch(gpu.name,/swiftshader|llvmpipe|software rasterizer/i)
assert.ok(film.built&&perf.fullEntrance&&perf.kind==='dist')
for(const data of [arena,cinema,film,hub,perf,capture]){
  assert.deepEqual(data.viewport,{width:1920,height:1080})
  assert.equal(data.deviceScaleFactor,2)
}
for(const renderer of [film.cold.gpu,film.warm.gpu,perf.gpu.name,arena.stage.gpu,cinema.stage.gpu,hub.stage.gpu]){
  assert.equal(renderer,gpu.name)
}
for(const stage of [cinema.stage,hub.stage]){
  assert.deepEqual([stage.samples,stage.fans,stage.gold,stage.green],[4,4897,1,18])
  assert.deepEqual(stage.passes,['RenderPass','N8AO','DepthOfFieldEffect','BloomEffect','SMAAEffect','TunnelMatte'])
}
assert.ok(arena.stage.hdr)
assert.deepEqual(cinema.stage.mirror,gpu.resolution)
assert.deepEqual(hub.stage.buffers,[3840,2160,3840,2160])
const {check}=cinema
assert.deepEqual([check.samples,check.hands.length,check.fans.length],[1378,8,14])
assert.ok(check.hands.every(n=>n<.6)&&check.fans.every(n=>n<1))
const {floor}=measures
for(const id of ['parquet','parquet-dry','parquet-sharp','parquet-second']){
  assert.equal(hashFile('artifacts/wp3/'+id+'.png'),arena.shots[id].sha256,id+' changed since measurement')
}
assert.ok(floor.reflected>3&&floor.changed>.5&&floor.filtered>1.5&&floor.blurGradient<floor.sharpGradient*.9)
assert.ok(floor.affected>0&&floor.affected<=1)
assert.equal(hub.stage.halo,8)
assert.equal(shots.hub.rects.length,8)
assert.ok(shots.hub.gap>7&&shots.hub.rects.every(r=>r.hit))
assert.equal(hub.checks.length,4)
assert.ok(hub.checks.every(c=>c.checks===672&&c.issues.length===0&&c.minGap>7))
assert.equal(hub.reflection.length,3)
assert.ok(hub.reflection.every(r=>r.max===0&&r.total>r.direct&&r.direct>r.needed))
assert.equal(hub.gl,0)
assert.ok(hub.silentBeforeMusic&&hub.features.music.frequencies>0)
assert.ok(hub.audio.first.playing&&hub.audio.paused.audio[0].paused&&hub.audio.again.playing)
assert.equal(capture.media[0],'/audio/nsy-chorus.mp3')

// Keep bars and controls in the 4K originals. Sample only the film area
// for luminance, and compare the unmasked camera marks with the rig tests.
const rgb=(path,area)=>sharp(path).extract(area).removeAlpha().raw().toBuffer()
const small=path=>sharp(path).resize(960).removeAlpha().raw().toBuffer()
function light(data){
  let sum=0,green=0,black=0
  const n=data.length/3
  for(let i=0;i<data.length;i+=3){
    const r=data[i],g=data[i+1],b=data[i+2]
    const luma=.2126*r+.7152*g+.0722*b
    sum+=luma
    if(luma<5)black++
    if(g>64&&g>1.2*r&&g>1.055*b)green++
  }
  return {luma:sum/n,black:black/n,green:green/n}
}
const evidence={},seen=new Set()
for(const id of [...Object.keys(frames),'about','music']){
  const path=out+id+'.png',shot=shots[id]
  assert.equal(hashFile(path),shot.sha256,id)
  assert.ok(!seen.has(shot.sha256),id)
  seen.add(shot.sha256)
  const {width,height,format}=await sharp(path).metadata()
  assert.deepEqual([width,height,format],[3840,2160,'png'])
  const top=shot.at===undefined?0:146
  const m=evidence[id]=light(await rgb(path,{left:0,top,width,height:height-2*top}))
  assert.ok(m.luma>40&&m.black<.02,'Exposure '+id)
  if(['hub','exit'].includes(id))assert.ok(m.luma>95&&m.green>.18,'Crowd '+id)
  if(shot.at!==undefined){
    const ref='artifacts/wp4/'+id+'.png',rig=cinema.shots[id]
    assert.equal(rig.sha256,hashFile(ref))
    assert.equal(shot.at,Math.round(rig.t*1000))
    const a=await small(path),b=await small(ref)
    let sum=0
    for(let i=0;i<a.length;i++)sum+=Math.abs(a[i]-b[i])
    m.meanDifference=sum/a.length
    assert.ok(m.meanDifference<1,id+' changed camera or rendering')
    if(id==='george'||id==='tatum'){
      assert.ok(Math.abs(rig.mm-68)<.001&&Math.abs(rig.speed-.28)<.00001)
      const area=id==='george'?{left:1170,top:870,width:88,height:66}:{left:2820,top:764,width:85,height:62}
      m.cheek={...area,...light(await rgb(path,area))}
      assert.ok(m.cheek.black===0&&m.cheek.luma>90,'Check facial shading '+id)
    }
  }
}
assert.deepEqual(shots.ui.sources,['about','music'])
const half=(id,left)=>rgb(out+id+'.png',{left,top:0,width:1920,height:2160})
for(const [i,id] of shots.ui.sources.entries()){
  assert.ok((await half('ui',i*1920)).equals(await half(id,1920)),id+' was changed or resampled')
}

// Recompute from the unrounded intervals, including the last presented
// frame. Segment checks are nested in their parent and never double-counted.
const rows=[],segments=[],cameras=[]
const zones={about:'球员卡',research:'科研',projects:'竞赛项目',honors:'获奖情况',experience:'实习经历',
  music:'唱片机',basketball:'关于篮球',resume:'简历'}
const motion={about:'球员卡翻面',research:'研究路径',honors:'切换荣誉',music:'暂停与继续',basketball:'夺冠彩带',
  resume:'更衣柜开合',beatla:'BEAT LA 彩蛋'}
const seconds=d=>d.reduce((sum,t)=>sum+t,0)/1000
function add(label,r,min=1){
  const m=measure(r.intervals)
  assert.equal(m.frames,r.samples??r.frames)
  assert.ok(Math.abs(m.fps-r.fps)<.001&&m.p95===r.p95&&m.max===r.max)
  budget(label,m,min)
  rows.push({label,...m})
}
for(const [key,label,duration,splits] of [
  ['full','完整入场',22.95,['通道起步与跟拍','乔治慢镜头','塔图姆慢镜头','出通道与广角','中圈报幕','螺旋拉升']],
  ['short','回访入场',6.2,['出场','亮相','拉升']]
]){
  const r=film[key]
  add(label,r)
  assert.ok(Math.abs(seconds(r.intervals)-duration)<.14)
  assert.equal(r.parts.length,splits.length)
  let offset=0
  for(const [i,part] of r.parts.entries()){
    const name=label+' · '+splits[i]
    const m=measure(r.intervals.slice(offset,offset+part.frames))
    assert.ok(Math.abs(m.fps-part.fps)<.001&&m.p95===part.p95&&m.long===part.long)
    budget(name,m,1)
    segments.push({label:name,...m})
    offset+=part.frames
  }
  assert.equal(offset,r.intervals.length)
}
add('主导航',perf.timing.map,420)
for(const id of ['about','music'])add(zones[id]+' · 常驻',perf.panels[id],420)
for(const [id,label] of Object.entries(zones)){
  const r=perf.timing[id]
  assert.ok(Math.abs(r.openedAt-1500)<125&&Math.abs(r.returnTime-1350)<125)
  add(label+' · 往返',r)
}
for(const [id,label] of Object.entries(motion))add(label,perf.interactions[id])
const views=read('src/content/zh.json').views
assert.equal(Object.keys(views).length,12)
for(const [id,label] of Object.entries(views)){
  const r=arena.timings[id]
  const m=measure(r.intervals)
  assert.equal(r.frames,m.frames)
  assert.ok(Math.abs(m.fps-r.fps)<.001&&m.p95===r.p95&&m.long===r.over33)
  budget(label,m,360)
  cameras.push({label,...m})
}
const notes=read(out+'inspection.json')
if(!preview)reviewFrames(shots,notes)
const performance={
  tests:rows.length,frames:rows.reduce((s,r)=>s+r.frames,0),long:rows.reduce((s,r)=>s+r.long,0),
  max:Math.max(...rows.map(r=>r.max)),minFps:Math.min(...[...rows,...segments].map(r=>r.fps)),
  maxP95:Math.max(...[...rows,...segments].map(r=>r.p95))
}
const summary={status:preview?'pending':'passed',start:run.start,finished:run.finished,reviewed:new Date().toISOString(),
  source:run.source,build:run.build,browser,gpu,performance,rows,segments,cameras,
  inspections:preview?null:notes,evidence,floor,check,checks:hub.checks,reflection:hub.reflection}

const esc=text=>String(text).replaceAll('&','&amp;').replaceAll('<','&lt;').replaceAll('>','&gt;')
const fixed=n=>n.toFixed(1)
const table=data=>`<div class="scroll"><table><thead><tr><th>场景</th><th>帧间隔数</th><th>平均 FPS</th><th>P95 / ms</th><th>最长 / ms</th><th>&gt; 33.4 ms</th></tr></thead>
<tbody>${data.map(r=>`<tr><th>${esc(r.label)}</th><td>${r.frames}</td><td>${fixed(r.fps)}</td><td>${fixed(r.p95)}</td><td>${r.max?fixed(r.max):'—'}</td><td>${r.long}</td></tr>`).join('')}</tbody></table></div>`
const cards=Object.entries(frames).map(([id,title],i)=>{
  const m=evidence[id]
  const meta=shots[id].at!==undefined?`${(shots[id].at/1000).toFixed(2)} s · ${fixed(cinema.shots[id].mm)} mm`:
    id==='hub'?`最小间距 ${fixed(shots.hub.gap)} px`:'两张原帧等比例并排'
  return `<article><a href="${id}.png"><img width="3840" height="2160" alt="${title}" src="${id}.png"></a>
  <h3><span>0${i+1}</span> ${title} <small>${meta}</small></h3>
  <p>${preview?'等待逐帧复核':esc(notes[id].note)}</p>
  <footer>亮度 ${fixed(m.luma)} / 255 · 绿色像素 ${fixed(100*m.green)}% · SHA-256 ${shots[id].sha256.slice(0,12)}</footer></article>`
}).join('')
const total=hub.checks.reduce((s,r)=>s+r.checks,0)
const stat=(n,title)=>`<div><strong>${n}</strong>${title}</div>`
const html=`<!DOCTYPE html><html lang="zh-CN"><meta charset="UTF-8"><meta name="viewport" content="width=device-width,initial-scale=1">
<title>RAZER #0 · WP7 终检</title>
<style>
*{box-sizing:border-box}body{margin:0;background:#f6f4ea;color:#102e24;font:16px/1.6 system-ui,"Microsoft YaHei",sans-serif}
header{background:#073a2c;color:#fffdf4;padding:44px 0 30px;border-bottom:5px solid #ba9653}
main,header>div{width:min(92%,1440px);margin:auto}main{padding:6px 0 56px}h1{font-size:clamp(30px,4vw,64px);line-height:1.2;margin:16px 0}
header p,footer,small{font-size:14px}header p{color:#bbe1c9;margin:5px 0}.label,span{font-weight:800;letter-spacing:.12em;color:#a37d34}header .label{color:#ffde92}
.stats,.cards{display:grid;grid-template-columns:repeat(4,1fr);gap:22px}.stats{padding-top:28px;color:#e4edda}
strong{display:block;color:#ffde92;font-size:32px;font-variant-numeric:tabular-nums}
h2{margin:40px 0 8px;font-size:26px}h3{font-size:20px;margin:12px 0 6px}small{float:right;margin:6px 0 2px;color:#436457;font-weight:500}
.cards{grid-template-columns:1fr 1fr;margin:20px 0}article{min-width:0;border-bottom:1px solid #b9c7ba;padding-bottom:15px}
article p{margin:8px 0}footer{color:#466557;overflow-wrap:anywhere}img{width:100%;height:auto;display:block}
a{color:#00673e;text-underline-offset:4px;font-weight:700}p{max-width:98ch}summary{cursor:pointer;padding:18px 0;font-weight:700}
table{width:100%;border-collapse:collapse;font-variant-numeric:tabular-nums;white-space:nowrap}.scroll{overflow:auto}
th,td{text-align:right;padding:8px 14px;border-bottom:1px solid #d6ded6}th:first-child{text-align:left}thead{background:#00432d;color:white}
tbody tr:nth-child(odd){background:#fffdf7}tbody tr:hover{background:#e4eee0}
@media(max-width:820px){.cards{grid-template-columns:1fr}.stats{grid-template-columns:1fr 1fr}small{float:none;display:block}th,td{padding:6px 8px}}
</style>
<header><div><div class="label">RAZER #0　 /　 WP7　 /　 ${preview?'待视觉复核':'终检通过'}</div>
<h1>主场画面与帧时验收</h1>
<p>${new Date(run.start).toLocaleString('zh-CN',{timeZone:'Asia/Shanghai'})} 上海时间 · 1920 × 1080 @2× · 主画面与反射均为 3840 × 2160</p>
<p>Chrome ${esc(browser)} · ${esc(gpu.name)}</p>
<div class="stats">${stat(fixed(performance.minFps),'最低分段平均 FPS')}${stat(fixed(performance.maxP95)+' ms','最慢分段 P95')}${stat('0 / '+total,'引导牌遮挡或越界')}${stat(performance.long+' / '+performance.frames,'超过 33.4 ms 的帧间隔')}</div>
</div></header><main>
<h2>六张基准帧</h2>
<p>点击查看原始 PNG。第六帧将两个互斥面板的右半幅按原像素并排，已逐像素比对。完整画面见 <a href="about.png">球员卡</a> 和 <a href="music.png">唱片机</a>。前四帧的亮度统计排除上下遮幅。</p>
<div class="cards">${cards}</div>
<h2>场景与交互</h2>
<ul>
<li>半浮点 HDR、4× MSAA、N8AO、动态景深、Bloom 和 SMAA 全部开启。场内保留 4,897 位观众、1 面个人金旗和 18 面绿旗。</li>
<li>在三个机位分别开关新增的视锥剔除，画面最大通道误差为 0。启用反射后，地板采样区域中 ${(floor.affected*100).toFixed(2)}% 的像素至少有一个通道变化达到 3 级。模糊前后平均梯度从 ${floor.sharpGradient.toFixed(2)} 降至 ${floor.blurGradient.toFixed(2)}。查看 <a href="../wp3/parquet.png">正常画面</a>、<a href="../wp3/parquet-dry.png">关闭反射</a> 和 <a href="../wp3/parquet-sharp.png">关闭模糊</a>。</li>
<li>跟拍检查 ${check.samples} 个时刻。8 次队友接触和 14 次前排接触的最大距离分别为 ${Math.max(...check.hands).toFixed(3)} 和 ${Math.max(...check.fans).toFixed(3)} 毫米。</li>
<li>乔治和塔图姆的面颊采样区均无亮度低于 5 的像素。人物发型、胡须、面颈阴影与手部接触另行逐图复核。</li>
<li>中英文共四轮视口扫查，8 个引导牌的最小间距为 ${fixed(Math.min(...hub.checks.map(c=>c.minGap)))} CSS 像素。曲目《南山忆》通过播放、暂停、继续与频谱检查，另三首显示封面和音频待放入状态。</li>
</ul>
<h2>生产构建实测</h2>
<p>使用独立 Chrome 进程读取真实 requestAnimationFrame 时间戳。按未舍入值逐项判断，平均帧率至少 59.9 FPS 且 P95 不高于 16.8 ms。最长单帧与长帧数单列。统计只计入下表，入场子段不重复累计。</p>
${table(rows)}
<details open><summary>入场分段</summary>${table(segments)}</details>
<details><summary>开发版球馆的 12 个固定机位</summary>${table(cameras)}<p>在拍摄静帧前，每个固定机位预热 60 帧，连续测量 360 帧。完整的逐帧间隔保存在原始记录中。</p></details>
<p><a href="run.json">原始记录与帧间隔</a>　<a href="report.json">终检数据</a>　<a href="inspection.json">逐帧意见与哈希</a></p>
<footer>生产目录 SHA-256　${run.build}<br>运行时输入 SHA-256　${run.source}</footer></main></html>`
writeFileSync(out+'index.html',html)
writeFileSync(out+'report.json',JSON.stringify(summary,null,2)+'\n')
console.log('WP7',summary.status,performance,'→',out+'index.html')
