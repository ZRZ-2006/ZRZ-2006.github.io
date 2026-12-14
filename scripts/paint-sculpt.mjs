import {readFileSync} from 'node:fs'
import sharp from 'sharp'
import {rgb,clamp,source} from './art-pack.mjs'
import {projectTriangles} from './uv-raster.mjs'

const part=process.argv[2],mascot=part==='lucky'
const base='.local/wp2/fit/'+part
const input=readFileSync(base+'-chart.bin')
const coords=new Float32Array(input.buffer,input.byteOffset,input.byteLength/4)
const n=4096, tex=Buffer.alloc(n*n*3),mark=new Uint8Array(n*n)
const lerp=(a,b,t)=>a+(b-a)*t
const unit=x=>Math.min(1,Math.max(0,x))
const smooth=(a,b,x)=>{const t=unit((x-a)/(b-a));return t*t*(3-2*t)}

// Orthographic guide and 3D scan use the same coordinate system. Register
// each painted row to its corresponding projected mesh silhouette.
function outline(side) {
  const rows=600,lo=new Float64Array(rows).fill(5),hi=new Float64Array(rows).fill(-5)
  for(let i=0;i<coords.length;i+=5){
    const k=unit(coords[i+2])*(rows-1)|0,x=coords[i+side]
    lo[k]=Math.min(lo[k],x)
    hi[k]=Math.max(hi[k],x)
  }
  const bounds=new Float64Array(rows*2)
  for(let k=0;k<rows;k++) {
    const j=Math.max(0,k-6),end=Math.min(k+7,rows)
    bounds[2*k]=Math.min(...lo.subarray(j,end))
    bounds[2*k+1]=Math.max(...hi.subarray(j,end))
  }
  return bounds
}
const frontShape=outline(0),sideShape=outline(1)
function plate(image,start,w,shape) {
  const {data,info:{width,height}}=image
  const low=[],high=[]
  let first=height,last=-1
  for(let y=0;y<height;y++) {
    low[y]=w
    high[y]=0
    for(let x=0;x<w;x++) {
      const i=(width*y+x+start)*3
      if(Math.min(data[i],data[i+1],data[i+2])>229)continue
      low[y]=Math.min(x,low[y]); high[y]=Math.max(x,high[y])
    }
    if(high[y]-low[y]>w*.012){first=Math.min(y,first);last=y}
  }
  if(last-first<height*.6)throw Error('Projection missing '+part)
  const lut=new Float32Array(2000*3)
  for(let k=0;k<2000;k++){
    let v=unit(k/1999)
    const y=Math.round(lerp(last-4,first+4,v))
    let l=low[y],h=high[y]
    if(l>=h){l=0;h=w-1}
    const j=Math.floor(v*599)*2
    const scale=(h-l-5)/Math.max(.04,shape[j+1]-shape[j])
    lut[k*3]=scale
    lut[k*3+1]=(l+h-scale*(shape[j+1]+shape[j]))*.5
    lut[k*3+2]=y
  }
  return (x,z,dst)=>{
    const j=Math.round(unit(z)*1999)*3
    const y=lut[j+2]
    const u=x*lut[j]+lut[j+1]
    const c=Math.max(low[y]+3,Math.min(high[y]-3,u))
    const off=(y*width+start+(c|0))*3,delta=c-(c|0)
    for(let i=0;i<3;i++)dst[i]=lerp(data[off+i],data[off+i+3],delta)
  }
}
const decode=id=>sharp(source+'/'+id+'.png').removeAlpha().raw().toBuffer({resolveWithObject:true})
const home=await decode(part+(mascot?'-sculpt':'-head')),sides=await decode(part+'-projection')
const w=sides.info.width>>1
const front=plate(home,0,home.info.width,frontShape)
const side=plate(sides,0,w,sideShape)
const back=plate(sides,w,w,frontShape)
const a=[0,0,0],b=[0,0,0]
function costume(p,x,y,z) {
  // Disjoint silhouettes overlap in profile. Separate the arms, waistcoat
  // and trouser legs in model space before projecting their front and back.
  const d=Math.abs(x)
  const store=values=>{for(let j=0;j<3;j++)tex[p*3+j]=clamp(values[j])}
  const shirt=[250,245,235],ink=[37,32,31],skin=[245,163,91]
  const armEdge=lerp(.161,.097,smooth(.505,.64,z))-.011*smooth(.659,.766,z)
  if(d>armEdge && z>.36 && z<.805){
    const cuff=z-.511-.84*(d-.25)
    const t=smooth(-.002,.002,cuff)
    store(skin.map((v,j)=>lerp(v,shirt[j],t)))
    return
  }
  if(z<.498) {
    if(z>.112)store(ink)
    else if(z<.046)store([32,28,24])
    else {
      const gold=smooth(.0,.003,.006-Math.abs(d-.125))*smooth(.045,.07,z)
      store(shirt.map((v,j)=>lerp(v,[215,156,48][j],gold)))
    }
    return
  }
  const frontPixel=(u,v)=>{
    const {width,height}=home.info
    const off=((unit(v)*(height-1)|0)*width+(unit(u)*(width-1)|0))*3
    return [0,1,2].map(i=>home.data[off+i])
  }
  const v=1-z
  const f=frontPixel(.5+x*1.454,.008+v*.975)
  const i=((unit(.05+.90*v)*(sides.info.height-1)|0)*sides.info.width+w+(unit(.5-.893*x)*(w-1)|0))*3
  let r=[0,1,2].map(j=>sides.data[i+j])
  const t=smooth(.001,.038,y)
  if(z>.793) {
    const sideMix=smooth(.52,1.02,Math.atan2(d,Math.abs(y)))
    const backMix=smooth(0,.075,y)
    for(let j=0;j<3;j++) {
      let c=lerp(b[j],a[j],1-sideMix)
      if(z>.82&&z<.917) {
        const shadow=[36,29,26]
        const hair=lerp(skin[j],shadow[j],smooth(.0,.024,y))
        const cheek=lerp(f[j],hair,smooth(.046,.065,d))
        c=lerp(cheek,r[j],backMix)
      }
      tex[3*p+j]=clamp(c)
    }
    return
  }
  // Extend the tabard into the armhole instead of copying the side view
  // of the hand onto the thigh.
  if(z<.662&&d>.079 && y>-.058&&y<.076) {
    if(z<.557-.012*smooth(-.035,.045,y))store(ink)
    else store([228,166,37])
    return
  }
  if(z>.725 && z<.792 && d>.077){
    store(shirt)
    return
  }
  if(z<.521&&d>.06) {store(ink);return}
  store(f.map((v,j)=>lerp(v,r[j],t)))
}
function paint(p,x,y,z) {
  if(mark[p])return
  mark[p]=1
  const d=Math.abs(x)
  const t=Math.atan2(Math.max(0,-y),d)
  // Preserve the eyes, nostrils and mouth as one continuous projection.
  // Fade toward the ears; the far profile is mirrored about the sagittal plane.
  const rear=y>0
  const alpha=rear?smooth(.49,1.20,Math.atan2(y,d)):smooth(.37,.90,t)
  if(rear)back(-x,z,a)
  else {
    // Register the hairline and orbital ridges separately from the lips.
    const v=part==='george'?z+.056*smooth(.67,.78,z)*(1-smooth(.82,.995,z))
       +.009*smooth(.45,.55,z)*(1-smooth(.64,.74,z)):z
    front(x,v,a)
  }
  side(y,z,b)
  if(mascot)return costume(p,x,y,z)
  const band=part==='queta'&&z>.48
  const seam=z+.212*y
  const white=band?smooth(.652,.656,seam)*(1-smooth(.753,.757,seam)):0
  for(let j=0;j<3;j++){
    let c=lerp(b[j],a[j],alpha)
    if(band) {
      // Resolve the tilted headband in 3D, removing split reflections
      // where the two painted viewpoints disagree about its height.
      const hair=[31,22,20],brow=[96,53,41]
      const tone=seam>.70||y>.08?hair[j]:brow[j]
      c=lerp(c,tone,smooth(98,166,Math.max(a[2]*alpha+b[2]*(1-alpha),0))*smooth(.50,.544,z))
      c=lerp(c,248-j*.45+3*Math.sin(1100*seam),white)
    }
    tex[3*p+j]=clamp(c)
  }
}
projectTriangles({coords,tex,n,mark,paint})
await rgb(tex,n).png().toFile(base+'-albedo.png')
console.log('Projected',part,mark.reduce((s,m)=>s+(m===1),0),'surface samples')
