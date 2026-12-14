import {readFileSync,writeFileSync,copyFileSync,mkdirSync} from 'node:fs'
import assert from 'node:assert/strict'
import {createHash} from 'node:crypto'
import sharp from 'sharp'
const complete=process.argv.includes('--sections')
const wp=complete?'WP6':'WP5'
const label=complete?'八大板块与三大彩蛋':'主导航与抽屉'
const out='artifacts/'+wp.toLowerCase()+'/'
const load=name=>JSON.parse(readFileSync(out+name+'.json','utf8'))
const report=load('report'),bench=load('dist')
const {stage,checks,reflection,action,shots}=report
const title={
  hub:'主导航', 'hub-en':'英文全景',left:'左转近景',right:'右转近景','hover-banner':'总旗高亮',
  about:'关于我',story:'球员卡背面','about-en':'球员卡 · 英文','story-en':'自述 · 英文',
  research:'科研',projects:'竞赛项目',honors:'获奖情况','honors-en':'荣誉 · 英文',experience:'实习经历',
  music:'关于音乐',paused:'暂停抬针',pending:'切换唱片','music-en':'唱片机 · 英文',basketball:'关于篮球',resume:'简历',
  tunnel:'起步背影',george:'乔治击掌',tatum:'塔图姆击掌',exit:'冲出通道'
}
if(complete){
  Object.assign(title,{
    'research-en':'科研 · 英文',reference:'切换参考模型',baai:'智源课题',
    'projects-en':'项目 · 英文',jianlan:'鉴澜详情',ntt:'NTT 详情','honor-selected':'竞赛荣誉',
    'experience-en':'实习 · 英文',timeline:'实习与时间线',disc:'唱片与频谱',
    'basketball-en':'篮球 · 英文',banner18:'夺冠彩带',photo:'照片墙大图','photo-en':'照片墙 · 英文',
    'resume-en':'简历 · 英文',locker:'更衣柜内景',lucky:'Lucky 探头',beatla:'主场欢呼',cowboy:'牛仔帽'
  })
  assert.deepEqual(report.features.gallery,{photos:4,escape:true,back:true,backdrop:true,locale:true,focus:true})
  assert.equal(report.features.honors,7)
  assert.equal(report.features.music.frequencies>0,true)
  assert.equal(report.features.locker.preview,true)
  assert.ok(report.features.locker.copyHandler)
  assert.equal(report.features.cheer.state,'running')
  assert.deepEqual(report.features.eggs,{lucky:true,beatla:true,cowboy:true})
  assert.ok(report.features.links.length===2)
  assert.equal(Object.keys(bench.interactions).length,7)
  assert.ok(Object.values(bench.interactions).every(m=>m.fps>=59.9&&m.p95<=16.8))
}
const count=complete?43:24
assert.equal(Object.keys(title).length,count)
assert.equal(Object.keys(shots).length,count)
assert.ok(bench.fullEntrance&&bench.kind==='dist')
assert.equal(report.silentBeforeMusic,true)
assert.equal(report.gl,0)
assert.deepEqual([stage.halo,stage.gold,stage.green,checks.length,reflection.length],[8,1,18,4,3])
assert.ok(report.audio.first.playing&&report.audio.paused.audio[0].paused&&report.audio.again.playing)
assert.doesNotMatch(bench.gpu.name,/swiftshader|llvmpipe|software rasterizer/i)
assert.deepEqual([bench.gpu.width,bench.gpu.height],[3840,2160])
assert.ok(checks.every(c=>c.issues.length===0&&c.minGap>0))
assert.ok(reflection.every(r=>r.max===0))
assert.equal(Object.keys(action).length,8)
assert.ok(Object.values(action).every(a=>a.pin.phase===1&&a.region.phase===1))
assert.deepEqual(Object.keys(bench.timing).sort(),['map',...Object.keys(action)].sort())
assert.ok(Object.values(bench.timing).every(m=>m.fps>=59.9&&m.p95<=16.8))
mkdirSync(out+'preview',{recursive:true})
copyFileSync('node_modules/@fontsource/anton/files/anton-latin-400-normal.woff2',out+'preview/anton.woff2')
for(const k of Object.keys(title)){
  const png=readFileSync(out+k+'.png')
  assert.equal(createHash('sha256').update(png).digest('hex'),shots[k].sha,k+' image changed')
  assert.deepEqual([png.readUInt32BE(16),png.readUInt32BE(20)],[3840,2160])
  await sharp(png).resize(1680).webp({quality:90}).toFile(out+'preview/'+k+'.webp')
}
const list=complete?[...new Set(['locker','photo','cowboy','reference','jianlan','honor-selected','timeline','music','banner18','lucky','beatla','hub',...Object.keys(title)])]:Object.keys(title),sweep=checks.reduce((a,b)=>a+b.checks,0)
const first=list[0]
const gap=Math.min(...checks.filter(c=>c.width===1920).map(c=>c.minGap))
const rows=Object.entries(bench.timing).map(([id,m])=>`<tr><th>${title[id]||'全景'}</th><td>${m.samples}</td><td>${m.fps.toFixed(1)}</td><td>${m.p95.toFixed(1)}</td><td>${m.max.toFixed(1)}</td><td>${m.long.length}</td><td>${id==='map'?'—':(m.openedAt/1000).toFixed(2)+' / '+(m.returnTime/1000).toFixed(2)}</td></tr>`).join('')
const rail=list.map((id,i)=>`<button type="button" data-id="${id}" aria-pressed="${i===0}">${title[id]}</button>`).join('')
const cards=list.map(id=>`<a target="_blank" href="${id}.png"><img loading="lazy" width="1680" height="945" src="preview/${id}.webp" alt="${title[id]}"><b>${title[id]} ↗</b></a>`).join('')

const actions={about:'翻转球员卡',research:'切换模型',honors:'选择荣誉旗',music:'暂停与继续',basketball:'冠军彩带',resume:'开关柜门',beatla:'主场欢呼'}
const effects=Object.entries(bench.interactions??{}).map(([id,m])=>`<tr><th>${actions[id]}</th><td>${m.samples}</td><td>${m.fps.toFixed(1)}</td><td>${m.p95.toFixed(1)}</td><td>${m.max.toFixed(1)}</td><td>${m.long.length}</td><td>—</td></tr>`).join('')
const runs=[...Object.values(bench.timing),...Object.values(bench.interactions??{})]
const totalFrames=runs.reduce((n,m)=>n+m.samples,0),longFrames=runs.reduce((n,m)=>n+m.long.length,0)
const html=`<!doctype html><html lang="zh-CN"><meta charset="utf-8">
<meta name="viewport" content="width=device-width,initial-scale=1"><title>${label}实机核验 · RAZER #0</title>
<style>
@font-face{font-family:Anton;src:url(preview/anton.woff2)}
*{box-sizing:border-box}body{margin:auto;max-width:1570px;padding:36px 4%;background:#041a14;color:#eef3e6;font:16px/1.65 system-ui,"Microsoft YaHei",sans-serif}
header,nav,.strip{display:flex;flex-wrap:wrap;align-items:center;gap:9px}header{justify-content:space-between;padding-bottom:12px;border-bottom:1px solid #36604d}
a{color:#87f9b8;text-decoration:none}i,small{font:normal 18px Anton;letter-spacing:.08em;color:#f3d994}h1{font:400 clamp(44px,6vw,98px)/1.2 Anton;margin:.28em 0;letter-spacing:.005em}h1 span{color:#4fffa2}
h2{font-size:24px;margin:40px 0 8px}p{color:#c2dccd;margin:.55em 0 1em}button{border:1px solid #43745e;font:inherit;color:inherit;padding:.25em .7em;border-radius:3px;background:#052319;cursor:pointer}button:hover,a:hover{color:#ffe2a5}button[aria-pressed=true]{background:#5affaa;color:#05261a}
img{display:block;width:100%;height:auto}.screen{display:block;margin:18px auto 12px;border:1px solid #426857}.strip{justify-content:space-between;margin-bottom:18px}
table{width:100%;text-align:right;border-collapse:collapse;white-space:nowrap;font-variant-numeric:tabular-nums}th,td{padding:9px 13px;border-bottom:1px solid #275040}th{text-align:left}
thead td,tbody td:nth-child(3){color:#f4d886}.wrap{overflow:auto}section{display:grid;grid-template-columns:repeat(auto-fit,minmax(min(100%,310px),1fr));gap:20px}section a{display:block;background:#092d21}section b{display:block;padding:8px 14px;font-size:15px}footer{padding:26px 0 0;margin-top:26px;border-top:1px solid #3d6653}
.review{display:grid;grid-template-columns:minmax(0,1fr) 335px;align-items:start;gap:26px;margin-top:22px}
.review .screen{margin:0 0 13px}
.review nav{display:grid;grid-template-columns:1fr 1fr;align-content:start;max-height:min(45vw,620px);gap:8px;overflow:auto;scrollbar-width:thin;scrollbar-color:#cfac6f #0b2b24;padding-right:6px}
.review button{font-size:14px;padding:.62em .65em;text-align:left}
.review button:before{content:attr(data-n);display:inline-block;color:#dec886;font:14px Anton;margin-right:.66em}
.review button[aria-pressed=true]:before{color:#164f34}
@media(max-width:1024px){.review{display:block}.review nav{grid-template-columns:repeat(auto-fit,minmax(135px,1fr));max-height:220px}}
</style>
<body><header><i>RAZER #0　 /　THE GARDEN</i><small>${wp}　 /　3840 × 2160</small></header>
<h1>COURT<span>SIDE</span></h1>
<p>${label}实机核验　·　${stage.halo} 个双层入口　·　${stage.gold} 面个人荣誉旗　·　${stage.green} 面队史旗　·　${stage.fans.toLocaleString('en-US')} 名观众</p>
<div class="review"><div>
<a id="focus" class="screen" target="_blank" href="${first}.png"><img src="preview/${first}.webp" width="1680" height="945" alt="${title[first]}"></a>
<div class="strip"><strong id="caption">01 / ${count}　${title[first]}</strong><a id="original" href="${first}.png" target="_blank">打开 4K 原帧 ↗</a></div>
</div><nav aria-label="选择实机截图">${rail}</nav></div>
${complete?'<h2>交互复查</h2><p><a href="photo.png">返回照片墙</a> 和 <a href="photo-en.png">Back to gallery</a> 均位于左上角。已逐张检查四张大图，验证按钮、Esc 和点击背景三种退出方式。退出后焦点回到最后查看的照片。</p><p>已验证七项荣誉、竞赛项目双向跳转、实习与论文联动、战术板路径切换、三大彩蛋和柜门开合。简历下载与站内 PDF 的 SHA-256 一致。邮箱复制测试只检查传给剪贴板的文本。</p><p>唱片播放时采集到了实时频谱，切换语言后歌曲进度和盘面旋转保持连续。功能检查按音频清单区分可播放歌曲与待接入曲目。</p>':''}
<h2>投影与点击</h2><p>四组浏览器视口与语言组合共检查 ${sweep.toLocaleString('en-US')} 个入口样本。1920 × 1080 下两种语言的最小引导牌间距为 ${gap.toFixed(1)} CSS 像素。中文点引导牌，英文点三维区域，16 次均到达对应抽屉。左、中、右三个机位的地板倒影裁剪对照中，像素通道最大差值为 ${Math.max(...reflection.map(r=>r.max))}。</p>
<h2>实机帧间隔</h2><p>${bench.gpu.name}<br>Chrome 生产构建，1920 × 1080 视口，DPR 2。完整入场后采样全景，再逐项记录点击、飞入、停留和返回。每组先等待 60 帧。${runs.length} 组共采样 ${totalFrames.toLocaleString('en-US')} 帧，其中 ${longFrames} 帧超过 33.4 毫秒。</p>
<div class="wrap"><table><thead><tr><th>镜头</th><td>采样帧</td><td>平均 FPS</td><td>P95 毫秒</td><td>最长毫秒</td><td>长帧数</td><td>飞入 / 返回 秒</td></tr></thead><tbody>${rows}</tbody>
${complete?'<tbody><tr><th colspan="7" style="color:#82ffb6">板块内操作及彩蛋</th></tr>'+effects+'</tbody>':''}</table></div>
${complete?'<p>板块内操作开始前等待 35 帧。翻面、切换及开关录制 2.7 秒，两种彩带录制 5.2 秒。录制期间保留三维场景和实时倒影。</p>':''}
<p><a href="report.json">投影、交互与原帧校验记录 ↗</a>　<a href="dist.json">生产构建帧时记录 ↗</a></p>
<h2>全部 4K 实机帧</h2><p>前四个入场镜头在指定时间点采集。球员卡与唱片机分别保存正反面、播放、暂停和切换状态。</p><section>${cards}</section>
<footer>本地核验材料 · ${wp}　 /　${label}　 /　点击任意画面查看原始 PNG</footer>
<script>
const tabs=[...document.querySelectorAll('nav button')],view=document.querySelector('.screen'),img=view.querySelector('img')
tabs.forEach((b,i)=>b.dataset.n=String(i+1).padStart(2,'0'))
tabs.forEach((b,i)=>b.onclick=()=>{
  tabs.forEach(t=>t.setAttribute('aria-pressed',String(t===b)))
  const id=b.dataset.id
  img.src='preview/'+id+'.webp';img.alt=b.textContent
  document.querySelector('#caption').textContent=String(i+1).padStart(2,'0')+' / ${count}　'+b.textContent
  document.querySelector('#original').href=view.href=id+'.png'
})
</script></body></html>`
writeFileSync(out+'index.html',html)
console.log(wp,list.length,'4K frames,',sweep,'anchor checks. See '+out+'index.html')
