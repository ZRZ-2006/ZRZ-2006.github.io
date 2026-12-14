import {projectTriangles} from './uv-raster.mjs'
// Resample the flat twill print in the fitted garment's own UV charts.
// Input is a list of triangles with world position and atlas UV per corner.
import {readFileSync} from 'node:fs'
import sharp from 'sharp'
import {source,material,clamp,normalMap,rgb} from './art-pack.mjs'
const name=process.argv[2],away=name!=='razer',n=4096,base='.local/wp2/fit/'
const read=p=>sharp(p).removeAlpha().raw().toBuffer()
const kit=await read(material+'/'+name+'-albedo.webp')
const ids=await read(material+'/'+name+'-mask.png')
const ink=['george','tatum'].includes(name)?await sharp(source+'/'+name+'-ink.png').greyscale().raw().toBuffer():null
const skin=Buffer.from(process.argv[3],'hex')
if(skin.length!==3)throw Error('Skin swatch required')
let tex
const mark=new Uint8Array(n*n)
const relief=new Float32Array(n*n)
const mix=(a,b,t)=>a+(b-a)*t
const unit=x=>Math.min(1,Math.max(0,x))
const smooth=(a,b,v)=>{const t=unit((v-a)/(b-a));return t*t*(3-2*t)}
let area=0,printArea=0
function dye(p,x,y,z) {
  if(mark[p])return
  mark[p]=1
  const i=p*3, r=tex[i],g=tex[i+1],b=tex[i+2],a=Math.abs(x)
  if(z<.265)return
  const chroma=r-b, green=g-r
  const shoulder=z>1.225&&a>.122,neck=z>1.39&&a<.09,leg=z<.665
  const skinTone=smooth(22,52,chroma)*smooth(10,26,r-g)
  const isSkin=(shoulder||neck||leg)?Math.max(skinTone,
    (a>.25||z>1.496||(z>=.308&&z<.541))?1:0):0
  if(z<.308&&isSkin<.01)return
  const light=unit((r+g+b)/696)
  const trim=smooth(6,39,green)*smooth(0,22,g-b)
  let cloth=away?[4,124,59]:[248,244,234]
  let binding=away?[247,244,231]:[0,106,49]
  if(z<.495) {cloth=[248,244,234];binding=[0,106,49]}
  let yarn=0,tw=0,idx=0
  if(z>1.026&&z<1.459&&a<.166) {
    const back=y>-.003
    const letter=smooth(1.234,1.271,z)
    const u=(back?1536:512)+(back?-1:1)*x*(3010+(back?(name==='pritchard'?710:0):810)*letter)
    const v=(1.544-z)*2970
    idx=((v|0)*2048+(u|0))*3
    if(idx>=0&&idx<kit.length-2) {
      tw=(1-smooth(.145,.166,a))*smooth(1.03,1.065,z)*(1-smooth(1.423,1.456,z))
      yarn=ids[idx]/255
      if(yarn>.45&&tw>.5)printArea++
      relief[p]=tw*(.8*yarn+.52*ids[idx+2]/255+.29*(ids[idx+1]/255-.95))
    }
  }
  const diff=mix(.89+.13*light,.86+.22*unit(g/117),trim)
  let shade=.84+.18*unit((r+g+b-197)/375)
  shade=mix(shade,1,Math.max(smooth(.523,.569,a),smooth(1.476,1.506,z)))
  if(ink && a>.158 && z>1.27) {
    const q=(a-.158)/.405
    const t=(Math.atan2(.031-y,z-1.423)/(Math.PI*2)+.5)
    const pos=Math.floor(unit(q)*1535)*1024+Math.floor(unit(t)*511)+(x>0?512:0)
    const opacity=.88*smooth(.0,.055,q)*(1-smooth(.94,1,q))
    shade*=1-opacity*(1-ink[pos]/255)**.71
  }
  for(let k=0;k<3;++k) {
    const dye=mix(cloth[k],binding[k],trim)
    const thread=tw>0?mix(dye,kit[idx+k],tw*(1-trim)):dye
    tex[i+k]=clamp(mix(thread*diff,skin[k]*shade,isSkin))
  }
  area++
}
// Feather the neck material to a shared swatch on both cut edges. Protect
// the beard by measuring distance from the actual sloping cut plane.
function match(p,x,y,z) {
  if(mark[p])return
  mark[p]=1
  const i=p*3,a=Math.abs(x)
  const h=z-(away?1.54:1.535)-.205*(y-(away?.001:-.015))
  const rgb=tex.subarray(i,i+3)
  const neck=(1-smooth(.002,.031,h))*smooth(-.088,-.061,y)
  // A few cage rays above the ear pick up the hair surface. Use a narrow
  // spatial mask to transfer skin values only to those dark outliers.
  const rim=((z-1.634)/.0105)**2+((y+.009)/.011)**2
  const ear=away?0:(1-smooth(.81,1.1,rim))*smooth(.075,.078,a)
  const weight=Math.max(neck,ear*(1-smooth(104,157,rgb[0])))
  if(weight>0)for(let k=0;k<3;k++)rgb[k]=clamp(mix(rgb[k],skin[k],weight))
}
function project(suffix,paint) {
const input=readFileSync(base+name+suffix+'-uv.bin')
const coords=new Float32Array(input.buffer,input.byteOffset,input.byteLength/4)
projectTriangles({coords,mark,n,tex,relief,paint})
}
tex=await read(base+'uniform-albedo.png')
project('',dye)
if(printArea<5000)throw Error('Missing jersey print')
await rgb(tex,n).png().toFile(base+name+'-uniform.png')
await normalMap(relief,n,.4).png().toFile(base+name+'-relief.png')
tex=await read(base+name+'-albedo.png')
project('-face',match)
await rgb(tex,n).png().toFile(base+name+'-face.png')
console.log(name,area,'covered texels,',printArea,'print texels')
