import { writeFileSync,readFileSync } from 'node:fs'
import { songs, review, material } from './art-pack.mjs'

const people=[['razer','RAZER','主场白','0'],['tatum','JAYSON TATUM','客场绿','0'],['george','PAUL GEORGE','客场绿','13']]
const asset='../../.local/wp2/'
const cover=id=>'../../public/img/records/'+id+'.webp'
const font='../../node_modules/@fontsource/anton/files/anton-latin-400-normal.woff2'
const photo='../../public/img/razer.webp'
const mat=asset+'materials/'
const ref=asset+'images/'
const headLabels=[['razer-head','RAZER · 完整造型'],['razer-nospecs','RAZER · 分离眼镜'],['tatum-head','TATUM · 短卷发与胡须'],['frames-open','黑框方眼镜'],['cowboy-hat','草原牛仔帽']]
const style=`
@font-face{font-family:Anton;src:url("${font}")}
*{box-sizing:border-box}body{margin:0;color:#063c29;background:#efece3;font-family:Arial,'Microsoft YaHei',sans-serif}
a{color:inherit;text-decoration:none}img{display:block;width:100%}figure,h1,p{margin:0}
section{isolation:isolate;position:relative;background:#f7f4eb;width:100%;aspect-ratio:16/9;overflow:hidden;padding:2.4vw 4.8vw 2.1vw;display:flex;flex-direction:column}
section:before{content:"";position:absolute;top:0;left:0;height:.42vw;width:100%;background:#007a33;z-index:3}
header,footer,figcaption,.row{display:flex;align-items:center;justify-content:space-between}
header{font-size:.83vw;letter-spacing:.16em;font-weight:700;border-bottom:1px solid #143c2e55;padding-bottom:1.1vw}
header b{font-size:1.03vw}header i{font-style:normal;color:#a07b36}
h1{font:3.8vw/1.22 Anton,Impact,sans-serif;letter-spacing:.015em;margin:1vw 0 1.1vw;display:flex;align-items:center;gap:1.4vw}
h1 small{font:bold 1.4vw 'Microsoft YaHei',sans-serif;letter-spacing:.08em}h1 em{font-style:normal;color:#b18540}
footer{border-top:1px solid #143c2e55;font-size:.97vw;letter-spacing:.04em;margin-top:auto;padding-top:1.05vw}
footer b{letter-spacing:.16em;font-size:.84vw}.row{align-items:stretch;gap:1.4vw}
.sheet{text-align:center;margin:auto 0}.sheet img{height:35vw;object-fit:contain;background:#fff}
figcaption{padding:.85vw 0;font-size:1.05vw;font-weight:700;letter-spacing:.04em}
figcaption b,.micro{font:normal .76vw Arial;letter-spacing:.17em}
.records figure,.stitch figure,.parts figure{flex:1;min-width:0}
.records img{aspect-ratio:1;object-fit:cover}
.records .disc{width:13.2vw;margin:.95vw auto 0;aspect-ratio:1;border-radius:50%;padding:2vw;position:relative;background:repeating-radial-gradient(circle,#151b18 0 .07vw,#252c28 .08vw .1vw);box-shadow:0 .35vw .75vw #00170935}
.disc img{border-radius:50%;outline:.11vw solid #b99b5c}
.disc:after{content:"";position:absolute;left:48%;top:48%;width:4%;height:4%;background:#10130f;border-radius:50%}
.ink h1 small,.ink figcaption{font-family:'SimSun',serif;font-size:1.24vw}
.stitch .normal{height:6.2vw;object-fit:cover;object-position:50% 37%}
.parts img{aspect-ratio:1;object-fit:contain;background:#fff}
.parts{margin-top:1vw}.accessories{display:flex;gap:1.4vw;margin:1vw 0 0;align-items:center}
.accessories img{width:12vw;height:12vw;object-fit:cover}
.accessories p{font-size:1.1vw;line-height:2.1;margin-left:1.4vw}
.portrait div{position:relative;overflow:hidden;height:39vw;flex:1;background:#fff}
.portrait img{width:100%;height:100%;object-fit:contain}.portrait .green{background:#063c29}
.portrait div:last-child{flex:1.35;background:#ddcb9c}
.portrait div:last-child img{width:112%;object-fit:cover;object-position:top;margin-left:-8%}
.texture{gap:1vw}.texture figure:first-child{width:36vw}.texture figure:nth-child(2){width:36vw}
.texture figure:last-child{width:16vw}.texture figure:last-child img{height:16vw;object-fit:cover}
.texture img{aspect-ratio:1;object-fit:cover}.texture .detail{object-position:0 0}
canvas{width:100vw;height:100vh;display:block}
`
export function makeReview() {
  const portrait=JSON.parse(readFileSync(review+'/portrait.json'))
  const kits=JSON.parse(readFileSync(material+'/kits.json'))
  const plates=[]
  const add=(id,title,zh,body,note,detail='',cls='')=>{
    const serial=String(plates.length+1).padStart(2,'0')
    const markup=`<section id="${id}" class="${cls}"><header><b>RAZER &nbsp; / &nbsp; BOSTON</b><span>WP 02 &nbsp; · &nbsp; ART DEPARTMENT</span><i>PLATE &nbsp; ${serial}</i></header>
    <h1>${title}<small>${zh}</small></h1>${body}<footer><span>${note}</span><b>${detail}</b></footer></section>`
    plates.push({id,markup,title:zh})
  }
  for(const [id,name,type,n] of people) {
    add(id,name+' <em>#'+n+'</em>',type+' · 三视图',
      `<a class="sheet" href="${ref+id}-sheet.png"><img src="${ref+id}-sheet.png" alt="${name}"></a>`,
      '正面 &nbsp; / &nbsp; 左侧面 &nbsp; / &nbsp; 背面　 ·　静态角色设定','T-POSE &nbsp; / &nbsp; 1983 × 793')
  }
  add('study','HEAD STUDIES','头雕与配饰参考',
    '<div class="row parts">'+headLabels.map(([id,name])=>`<figure><a href="${ref+id}.png"><img src="${ref+id}.png" alt="${name}"></a><figcaption>${name}</figcaption></figure>`).join('')+
    '</div><div class="accessories">'+['george','white','pritchard','hauser','queta','lucky-arena'].map(id=>`<a href="../../../角色参考核验/index.html"><img alt="${id}" src="../../../角色参考核验/images/${id}.${id==='lucky-arena'?'jpg':'png'}"></a>`).join('')+
    '<p>静态参考图<br>点击核对出处 ↗</p></div>',
    '上排为生成图，下排沿用已保存参考。','REFERENCE ONLY')
  add('record','FOUR RECORDS','许嵩 · 水墨唱片',
    '<div class="row records">'+songs.map(({id,title},i)=>`<figure><a href="${cover(id)}"><img src="${cover(id)}" alt="${title.zh}"></a><figcaption>${title.zh}<b>0${i+1}</b></figcaption><div class="disc"><img src="${cover(id)}" alt=""></div></figure>`).join('')+'</div>',
    '封面原图与圆形盘标裁切检查','WEBP &nbsp; / &nbsp; 1024 × 1024','ink')
  add('lineup','THE LINEUP','图生三维 · 正面输入',
    '<div class="row parts">'+[...kits.slice(2).map(k=>[k.id+'-head',k.back+' #'+k.number]),['lucky-sculpt','LUCKY']].map(([id,name])=>`<figure><a href="${ref+id}.png"><img src="${ref+id}.png" alt="${name}"></a><figcaption>${name}</figcaption></figure>`).join('')+'</div>'+
    '<div class="accessories">'+['uniform-fit','tatum-ink','george-ink'].map(id=>`<a href="${ref+id}.png"><img style="object-fit:contain;background:white" src="${ref+id}.png" alt="${id}"></a>`).join('')+'<p>下排从左至右为球衣基底、塔图姆和乔治的袖臂图案。<br>球衣号码与姓名在绑定前烘焙。</p></div>',
    '根据上传的参考图集制作，袖臂图案为风格化设计。','SCULPT INPUTS')
  for(const [key,label,group] of [['kit','主角与双星',kits.slice(0,3)],['team','通道队友',kits.slice(3)]])
  add(key,'GAME UNIFORMS',label+' · 烘焙展开图',
    '<div class="row stitch">'+group.map(({id,front,back,number})=>`<figure><a href="${mat+id}-albedo.webp"><img src="${mat+id}-albedo.webp" alt="${back}"></a><figcaption>${front} / ${back}<b>#${number}</b></figcaption><a href="${mat+id}-normal.webp"><img class="normal" src="${mat+id}-normal.webp" alt="刺绣法线"></a></figure>`).join('')+'</div>',
    '上排为正背面颜色，下排为刺绣与网眼法线局部。','CYCLES &nbsp; / &nbsp; 2048 × 2048')
  add('portrait','ON THE STEPPE','草原照 · 透明边缘检查',
    '<a class="row portrait" href="'+photo+'">'+['','green',''].map(cls=>`<div class="${cls}"><img src="${photo}" alt="草原照"></div>`).join('')+'</a>',
    portrait.kept.toLocaleString('en')+' 个非透明像素与原照 RGB 一致。','LOSSLESS &nbsp; / &nbsp; 1650 × 3245')
  add('surface','BOSTON PARQUET','枫木正交拼花 · 材质分层',
    `<div class="row texture"><figure><a href="${mat}maple-albedo.webp"><img src="${mat}maple-albedo.webp" alt="木纹"></a><figcaption>枫木本色 <b>ALBEDO</b></figcaption></figure>
    <figure><a href="${mat}maple-normal.webp"><img src="${mat}maple-normal.webp" alt="法线"></a><figcaption>木纹与板缝 <b>NORMAL</b></figcaption></figure>
    <figure><a href="${mat}maple-roughness.png"><img src="${mat}maple-roughness.png" alt="粗糙度"></a><figcaption>清漆粗糙度</figcaption><a href="${mat}jersey-knit-normal.webp"><img src="${mat}jersey-knit-normal.webp" alt="织物法线"></a><figcaption>球衣纤维 · 2K</figcaption></figure></div>`,
    '每块 60 厘米见方，四条木板交替转向，每 4.8 米重复。','PBR &nbsp; / &nbsp; 4096 × 4096')
  const html=(body,extra='')=>'<!doctype html><html lang="zh-CN"><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><link rel="icon" href="data:,"><title>RAZER · WP2 美术核验</title><style>'+style+extra+'</style><body>'+body+'</body></html>'
  // The offline proof sheet points to the original assets, not scaled screen captures.
  const links=plates.map(({id,title})=>'<a href="#'+id+'">'+({razer:'Razer',tatum:'Tatum',george:'George',study:'头雕',record:'唱片',kit:'球衣',portrait:'草原照',surface:'拼花地板'}[id]??title)+'</a>').join('')
  const extra='<nav><b>WP2 &nbsp; / &nbsp; 美术核验</b>'+links+'<a href="#pbr">实机材质</a><a href="characters/index.html">角色实机</a><a href="report.json">测量</a><a href="prompts.json">提示词</a></nav>'
  writeFileSync(review+'/index.html',html(extra+plates.map(p=>p.markup).join('')+
    '<section id="pbr"><header><b>WEBGL &nbsp; / &nbsp; 材质小样</b>独立光照测试 · 球馆倒影待测</header><div class="row swatches">'+
    ['oblique','repeat'].map(id=>'<a href="'+id+'.png"><img src="'+id+'.png" alt="实机截图"></a>').join('')+'</div><footer>点击图片查看 3840 × 2160 截图。<a href="report.json">性能与贴图检查 ↗</a></footer></section>',
    'nav{position:sticky;top:0;z-index:4;padding:1.2vw 2vw;display:flex;gap:1vw;justify-content:space-around;background:#063c29;color:#fff;font-size:.81vw}nav b,nav a:hover{color:#efd18a}section{scroll-margin-top:3.5vw;margin-bottom:1vw}.swatches{margin:auto 0}.swatches a{flex:1;min-width:0}'))
  // Vite serves public files at the root. No raw source is added to the deployment.
  for(const {id,markup} of plates) {
    let body=markup.replaceAll('../../public/','/').replaceAll('../../../角色参考核验/images/','refs/')
    writeFileSync(review+'/'+id+'.html',html(body))
  }
  writeFileSync(review+'/proof.html',html('<canvas id="sample"></canvas><script type="module" src="/scripts/art-proof.mjs"></script>'))
  return plates.map(p=>p.id)
}
