import assert from 'node:assert/strict'
import { writeFileSync } from 'node:fs'
import sharp from 'sharp'
import { source, ensureFolders, review, clamp, sha256 } from './art-pack.mjs'

ensureFolders()
const photo='.local/references/razer.jpg'
const sha=sha256(photo)
// Control points belong to this single photograph. Never apply them to an
// updated photo without realigning the matte.
assert.equal(sha,'20c9b3fa100d4bf4831091ec1cda3f42741f188951287a172c9b0efdce4a5bf5')
const crop={left:1150,top:880,width:1650,height:3245}
const {width:w,height:h}=crop
const pixels=await sharp(photo).extract(crop).removeAlpha().raw().toBuffer()
const {data:mask,info}=await sharp(source+'/portrait.png').extractChannel('alpha').raw().toBuffer({resolveWithObject:true})
const alpha=Buffer.alloc(w*h)
const unit=v=>Math.min(1,Math.max(0,v))
const ramp=(v,a,b)=>unit((v-a)/(b-a))
function interpolate(anchors,x) {
  let i=1
  while(i<anchors.length-1 && x>anchors[i][0]) i++
  const [x0,y0]=anchors[i-1], [x1,y1]=anchors[i]
  return y0+(y1-y0)*ramp(x,x0,x1)
}
// Register generated alpha in the camera's original pixel space. Preserve
// the source RGB, particularly behind the lenses and across fine hair.
const rows=[[0,0],[39,24],[125,123],[255,247],[336,330],[409,397],[464,457],
  [610,601],[780,767],[990,972],[1099,1078],[1337,1274]]
const left=[[0,296],[39,360],[74,319],[92,213],[126,178],[149,214],[173,201],[211,244],
  [244,246],[255,213],[305,241],[311,256],[381,271],[406,261],[416,226],[466,265],
  [495,232],[544,201],[690,157],[776,144],[850,143],[895,119],[921,121],[1065,80],
  [1103,54],[1107,74],[1183,71],[1228,73],[1337,60]]
const right=[[0,389],[39,387],[65,459],[113,515],[156,516],[229,563],[283,576],
  [317,576],[336,567],[340,465],[355,466],[357,526],[376,529],[409,572],[464,604],
  [505,574],[548,611],[599,632],[650,636],[770,624],[798,629],[884,626],[988,614],
  [1030,590],[1098,538],[1134,522],[1242,525],[1298,522],[1337,511]]
const lens=[[0,0],[317,223],[326,155],[331,129],[346,132],[359,141],[367,148],
  [402,156],[422,165],[436,176],[446,195],[452,213],[455,231],[500,240]]
const collarGap=[[469,319],[481,315],[513,317],[545,324],[568,337],[581,338]]
const shirt=[[1239,525],[1268,524],[1297,523],[1315,517],[1337,510]]
const jaw=[[0,160],[46,167],[66,176],[113,194],[136,200],[159,205],[175,212],[183,225]]
const brow=[[530,612],[550,607],[567,600],[574,601],[586,603],[597,606],[604,607]]
const brim=[[493,1340],[512,1350],[535,1361],[562,1371],[588,1377],[620,1386],[640,1392]]
const scale=680/w
for(let j=0;j<h;++j) {
  const y=(j+.5)*scale, l=interpolate(left,y), r=interpolate(right,y)
  const row=Math.round(interpolate(rows,y))
  const start=Math.max(0,Math.floor((l-72)/scale)), end=Math.min(w,Math.ceil((r+70)/scale))
  for(let i=start;i<end;i++) {
    const x=(i+.5)*scale, p=j*w+i, k=p*3
    const red=pixels[k], green=pixels[k+1], blue=pixels[k+2]
    const val=(red+green*2+blue)/4
    const col=Math.round((x-178)*1.04+439+(y>470 ? (y-470)*.023:0))
    const prior=(mask[row*info.width+col]??0)/255
    const edge=Math.min(x-l,r-x)
    let a=prior
    if (y<230 || (x>440 && y<350)) {
      // Warm straw against blue sky, then the top of the meadow.
      const sky=Math.max(ramp(red-blue,16,59),ramp(val,147,96))
      const meadow=Math.max(ramp(red-green,5,27),ramp(val,85,47))
      const blend=ramp(y,212,225)
      a=sky*(1-blend)+meadow*blend
      if (x<262 && y>136 && y<216) {
        // Retain fractional coverage between individual strands.
        a=Math.max(ramp(blue-red,-4,-55),ramp(val,187,52))
      }
      if (x>471 && x>y*1.08+405 && y<110) a=0
      if (y>=216 && y<231 && x<260) a=ramp(red-green,6,34)
      if (x>468 && y>310 && y>interpolate(collarGap,x)+6) a=0
    } else if(y<406 && x<320) {
      const u=i-388+.5,v=j-290+.5
      a=Math.max(ramp(red-green,0,32),ramp(val,90,39))
      if (v>313 && v<456 && u<240) {
        const outer=interpolate(lens,v)
        if (u>outer-5 && v<337) a=Math.max(a,ramp(val,101,53))
        if (v>=337 && u<233) a=ramp(u,outer-.8,outer+1.5)
        if (v>323 && u>outer+2) a=1
      }
      if (y<244 && y>230) a=Math.max(a,ramp(red-green,7,30))
      if (y>334) a=ramp(i-470,interpolate(jaw,j-810)-1.3,interpolate(jaw,j-810)+1.3)
    } else if(y<389 && x>=320) {
      a=Math.max(ramp(red-green,2,26),ramp(val,95,37))
      if (x>468) a=ramp(val,104,47)
      if (x>469 && y<353) a=0
    } else {
      // Preserve all interior colours. Only key a narrow band around
      // the generated silhouette, excluding the grass and road.
      const keyed=ramp(val,91,58)*ramp(green-blue,21,10)
      a=edge>30 && prior>.99 ? 1 : keyed
      if (y<416 && x>274 && x<315) a=Math.max(a,ramp(red-green,9,36))
      if (y>=1239 && x>487) {
        const boundary=interpolate(shirt,y)
        a=Math.max(a,ramp(boundary-x,-.2,.7))
      }
    }
    if (j>=530 && j<604 && i<618) a=ramp(i-interpolate(brow,j),-1.4,1.2)
    if (j>=492 && j<640 && i>1334) a=Math.min(a,ramp(interpolate(brim,j)-i,-1,1))
    if (j>=846 && j<873 && i>1120) a=Math.min(a,ramp(1128+(j-846)*.14-i,-1,1))
    if (edge>36 && prior>.98 && !(x>453 && y>308 && y<363)) a=1
    alpha[p]=clamp(a*255)
  }
}
// Keep only the connected foreground and fill isolated pinholes.
function flood(seed,foreground) {
  const seen=new Uint8Array(w*h), q=new Uint32Array(w*h)
  let n=0
  function take(p) {
    if(!seen[p] && (alpha[p]>35)===foreground) {seen[p]=1;q[n++]=p}
  }
  take(seed)
  for(let m=0;m<n;m++) {
    const p=q[m]
    if(p>=w) take(p-w)
    if(p<w*h-w) take(p+w)
    if(p%w) take(p-1)
    if(p%w!==w-1) take(p+1)
  }
  return seen
}
const subject=flood(Math.floor(h/2)*w+Math.floor(w/2),true)
for(let p=0;p<alpha.length;p++) if(!subject[p]) alpha[p]=0
const outside=flood(0,false)
for(let p=0;p<alpha.length;p++) {
  if(!subject[p]&&!outside[p] && p>w*546) alpha[p]=255
  if(p>w*960 && subject[p] && subject[p+2] && subject[p-2] &&
    subject[p-2*w] && (p>=(h-2)*w || subject[p+2*w])) alpha[p]=255
}
const smooth=await sharp(alpha,{raw:{width:w,height:h,channels:1}}).greyscale().blur(.57).raw().toBuffer()
const target='public/img/razer.webp'
await sharp(pixels,{raw:{width:w,height:h,channels:3}}).joinChannel(smooth,{raw:{width:w,height:h,channels:1}})
  .webp({lossless:true,effort:5}).toFile(target)
const output=await sharp(target).raw().toBuffer()
let kept=0
for(let p=0;p<w*h;p++) if(output[4*p+3]) {
  for(let c=0;c<3;c++) if(output[4*p+c]!==pixels[3*p+c]) throw Error('Colour changed at '+p)
  kept++
}
assert.ok(kept>w*h*.45 && kept<w*h*.74)
writeFileSync(review+'/portrait.json',JSON.stringify({source:sha,mask:sha256(source+'/portrait.png'),crop,kept,sha256:sha256(target)},null,2))
console.log(kept,'retained pixels, zero RGB changes')
