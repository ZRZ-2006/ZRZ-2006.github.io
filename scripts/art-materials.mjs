import assert from 'node:assert/strict'
import { writeFileSync } from 'node:fs'
import sharp from 'sharp'
import { exportArt, source, material, rgb, normalMap, clamp } from './art-pack.mjs'

await exportArt()

// Match the prototype's 60 cm squares. A native 512 x 128 texel crop per
// stave avoids blowing up a single 1K sample to cover the entire floor.
const size=4096, block=512, board=128
const samples = await Promise.all(['source','1','2','3'].map(async name=>{
  const {data,info} = await sharp(source+'/maple-'+name+'.png').greyscale().raw().toBuffer({resolveWithObject:true})
  assert.equal(info.width,info.height)
  assert.ok(info.width>=1200)
  return {data,n:info.width}
}))
let state=0x19760817
function random() {
  state^=state<<13
  state^=state>>>17
  state^=state<<5
  return (state>>>0)/4294967296
}
function grain(index) {
  const {data,n}=samples[index]
  let origin, du=1, dv=n
  if(index===0) {
    // Source contains four prefabricated panels of four boards each.
    const bx=Math.floor(random()*2), by=Math.floor(random()*2), half=n/2
    const j=Math.floor(random()*4)
    const u=25+Math.floor(random()*(half-block-50))
    const v=Math.round((j+.5)*half/4-board/2)
    origin=(by*half+(bx===by ? v : u))*n+bx*half+(bx===by ? u : v)
    if (bx!==by) [du,dv]=[dv,du]
  } else {
    origin=Math.floor(random()*(n-board))*n+Math.floor(random()*(n-block))
  }
  if (random()<.5) {origin+=du*(block-1); du*=-1}
  if (random()<.5) {origin+=dv*(board-1); dv*=-1}
  let sum=0, squares=0
  for(let v=0;v<board;++v) for(let u=0;u<block;++u) {
    const l=data[origin+u*du+v*dv]
    sum+=l
    squares+=l*l
  }
  const mean=sum/(board*block)
  return {data,origin,du,dv,mean,std:Math.sqrt(squares/(board*block)-mean*mean)}
}
const base=Buffer.alloc(size*size*3), rough=Buffer.alloc(size*size), height=new Float32Array(size*size)
const boards=[]
for(let by=0;by<8;++by) for(let bx=0;bx<8;++bx) {
  const vertical=(by+bx)%2!==0
  const tone=(random()-.5)*16
  for(let j=0;j<4;++j) {
    const index=Math.floor(random()*4)
    const {data,origin,du,dv,mean,std}=grain(index)
    const tint=tone+(random()-.5)*26-(random()<.085?16:0)
    const patina=random()*10
    boards.push({bx,by,j,vertical,index,origin,du,dv,tint})
    for(let v=0;v<board;++v) for(let u=0;u<block;++u) {
      const x=bx*block+(vertical ? v+board*j : u)
      const y=by*block+(vertical ? u : v+board*j)
      const p=y*size+x
      const d=Math.min(u,block-1-u,v,board-1-v)
      const bevel = d===0?1:d===1?.35:d===2?.08:0
      const wood=(data[origin+u*du+v*dv]-mean)/Math.max(std,4)
      const shade=tint+wood*9.5
      const joint=bevel*(d===0?46:19)
      base[3*p]=clamp(198+shade*.92-joint)
      base[3*p+1]=clamp(147+shade-joint*.84)
      base[3*p+2]=clamp(87+shade*.82-joint*.58)
      rough[p]=clamp(57+patina-wood*3+bevel*51)
      height[p]=wood*.019-bevel*.35
    }
  }
}
writeFileSync(material+'/parquet.json',JSON.stringify({meters:4.8,pixels:size,boards},null,2)+'\n')
await rgb(base,size).webp({quality:95,effort:5,smartSubsample:true}).toFile(material+'/maple-albedo.webp')
await normalMap(height,size,.5).webp({lossless:true,effort:4}).toFile(material+'/maple-normal.webp')
await sharp(rough,{raw:{width:size,height:size,channels:1}}).toColourspace('b-w').png({compressionLevel:9})
  .toFile(material+'/maple-roughness.png')
console.log('Parquet ready:',boards.length,'boards')

const knit=await sharp(source+'/jersey-knit.png').resize(1024,1024).greyscale().raw().toBuffer()
const yarn=new Float32Array(2048*2048)
for (let y=0;y<2048;++y) for (let x=0;x<2048;++x) {
  yarn[y*2048+x]=knit[Math.min(y,2047-y)*1024+Math.min(x,2047-x)]/255
}
await normalMap(yarn,2048,.95).webp({lossless:true}).toFile(material+'/jersey-knit-normal.webp')
console.log('Knit ready')
