// Bake the actual skinned cheering meshes to two poses. All levels derive
// from the same bind surface. Each pair retains the animated hand positions.
import {readFileSync,writeFileSync,mkdirSync,copyFileSync} from 'node:fs'
import {createHash} from 'node:crypto'
import assert from 'node:assert/strict'
import sharp from 'sharp'
import * as T from 'three'
import {MeshoptEncoder,MeshoptDecoder,MeshoptSimplifier as reduce} from 'meshoptimizer'
import {GLTFLoader} from 'three/addons/loaders/GLTFLoader.js'
const out='public/textures/'
mkdirSync(out,{recursive:true})
const hash=data=>createHash('sha256').update(data).digest('hex')
for(const name of ['maple-albedo.webp','maple-normal.webp','maple-roughness.png']){
  const file='.local/wp2/materials/'+name
  const {width,height}=await sharp(file).metadata()
  assert.equal(width,4096);assert.equal(height,4096)
  copyFileSync(file,out+name)
  assert.equal(hash(readFileSync(out+name)),hash(readFileSync(file)))
}
const glb=readFileSync('.local/rig/library.meshopt.glb')
const audit=JSON.parse(readFileSync('.local/rig/audit.json'))
assert.equal(hash(glb),audit.packedSha256)
const n=glb.readUInt32LE(12),doc=JSON.parse(glb.subarray(20,20+n))
const image=doc.bufferViews[doc.images[3].bufferView]
const offset=n+28+image.byteOffset
// Retain face and full eyeball/iris UV islands. Shirt art and hair colour come from the arena.
const face=await sharp(glb.subarray(offset,offset+image.byteLength)).resize(2048).extract({left:488,top:0,width:1560,height:660}).webp({quality:92}).toBuffer()
writeFileSync(out+'crowd-face.webp',face)
// The near hair mesh consists of overlapping strands. A single-channel
// opacity atlas retains the source cutouts while allowing local team colours.
const hair=doc.bufferViews[doc.images[1].bufferView]
const hairStart=n+28+hair.byteOffset
await sharp(glb.subarray(hairStart,hairStart+hair.byteLength)).extractChannel('alpha')
  .png({palette:true,colours:64}).toFile(out+'crowd-strands.png')
for(const key of ['images','textures','materials','samplers'])delete doc[key]
for(const mesh of doc.meshes)for(const part of mesh.primitives)delete part.material
const header=Buffer.from(JSON.stringify(doc)),aligned=(header.length+3)&~3
const bytes=Buffer.concat([glb.subarray(0,20),header,Buffer.alloc(aligned-header.length,32),glb.subarray(20+n)])
bytes.writeUInt32LE(bytes.length,8);bytes.writeUInt32LE(aligned,12)
await Promise.all([MeshoptDecoder.ready,reduce.ready,MeshoptEncoder.ready])
const data=await new GLTFLoader().setMeshoptDecoder(MeshoptDecoder).parseAsync(bytes.buffer.slice(bytes.byteOffset,bytes.byteOffset+bytes.length),'')
const rig=data.scene,mixer=new T.AnimationMixer(rig)
const p=new T.Vector3(),root=new T.Vector3()
const parts=['Body1','Shirt','Shorts','Hair1','Sneakers'].map(name=>rig.getObjectByName('Ch42_'+name))
const bone=name=>rig.getObjectByName('mixamorig'+name)
const get=(part,i)=>part.getVertexPosition(i,p).applyMatrix4(part.matrixWorld)
let inverseHead
function pose(name,frame){
  if(name){
    mixer.stopAllAction()
    const anim=data.animations.find(c=>c.name===name)
    mixer.clipAction(anim).setLoop(T.LoopOnce,1).reset().play()
    mixer.setTime(frame/60)
  }
  rig.updateMatrixWorld(true)
  bone('Hips').getWorldPosition(root)
  const result=parts.map(part=>{
    const points=new Float32Array(part.geometry.attributes.position.count*3)
    for(let i=0;i<points.length/3;i++)get(part,i).toArray(points,i*3)
    return points
  })
  let low=Infinity
  for(let i=1;i<result[4].length;i+=3)low=Math.min(low,result[4][i])
  root.y=low
  for(const array of result)for(let i=0;i<array.length;i+=3)p.fromArray(array,i).sub(root).toArray(array,i)
  const hands=['Left','Right'].map(s=>bone(s+'HandMiddle1').getWorldPosition(new T.Vector3()).sub(root).toArray())
  const current=bone('Head').matrixWorld.clone()
  current.elements[12]-=root.x
  current.elements[13]-=root.y
  current.elements[14]-=root.z
  inverseHead??=current.clone().invert()
  const head=current.multiply(inverseHead).toArray()
  return {result,hands,head}
}
const rest=pose().result
const shapes=[
  ['crowd-cheer',17,47],['crowd-cheer',65,88],['clapping',27,34],
  ['high-five-right',15,27],['high-five-left',20,26],['crowd-cheer',110,135],
  ['clapping',43,50],['swagger-walk',6,17],
]
const raw=shapes.map(([clip,from,to])=>[pose(clip,from),pose(clip,to)])
const chunks=[]
let size=0
function push(block){
  const start=size
  chunks.push(block);size+=block.length
  return [start,block.length]
}
const levels=[]
for(const targets of [[5500,1960,1360,1850,1100],[610,270,175,200,120],[215,114,67,74,46]]){
  const levelsOfDetail=[]
  for(const [a,b] of raw) {
    const vertices=[],tris=[]
    for(const [part,mesh] of parts.entries()){
      const geo=mesh.geometry,position=a.result[part],other=b.result[part]
      const uv=geo.attributes.uv
      // Preserve the UV islands on the nearest greeters' hair cards.
      const strands=part===3&&levels.length===0&&(levelsOfDetail.length===3||levelsOfDetail.length===4)
      const index=strands?geo.index.array:reduce.simplify(Uint32Array.from(geo.index.array),position,3,targets[part]*3,.18,['Permissive','Prune','RegularizeLight'])[0]
      const normalGeometry=new T.BufferGeometry()
      normalGeometry.setAttribute('position',new T.BufferAttribute(position,3))
      normalGeometry.setIndex(new T.BufferAttribute(index,1))
      normalGeometry.computeVertexNormals()
      const normals=normalGeometry.attributes.normal.array
      const used=new Map()
      for(const v of index){
        if(!used.has(v)){
          used.set(v,vertices.length)
          const k=v*3
          const s=rest[part],front=s[k+2]>0
          let u=uv.getX(v),w=uv.getY(v),kind=part
          if(part===1){
            u=s[k]/.415+.5;w=(1.434-s[k+1])/.45
          }
          if(part===0 && (s[k+1]<1.43 || u<.238 || w>.322))kind=5
          vertices.push([position.slice(k,k+3),other.slice(k,k+3),normals.slice(k,k+3),u,w,kind])
        }
        tris.push(used.get(v))
      }
    }
    const buffer=Buffer.alloc(vertices.length*20)
    const snorm=x=>Math.round(Math.max(-1,Math.min(1,x))*32767)
    for(const [i,[v,end,n,u,w,part]] of vertices.entries()){
      let k=20*i
      for(let j=0;j<3;j++){
        buffer.writeInt16LE(snorm(v[j]/3),k+2*j)
        buffer.writeInt16LE(snorm((end[j]-v[j])/2),k+6+2*j)
        buffer.writeInt8(Math.round(127*n[j]),k+12+j)
      }
      buffer.writeInt8(part,k+15)
      buffer.writeInt16LE(snorm(u/3),k+16)
      buffer.writeInt16LE(snorm(w/3),k+18)
    }
    const indices=Uint16Array.from(tris)
    const vert=push(MeshoptEncoder.encodeGltfBuffer(new Uint8Array(buffer),vertices.length,20,'ATTRIBUTES'))
    const faces=push(MeshoptEncoder.encodeGltfBuffer(new Uint8Array(indices.buffer),indices.length,2,'TRIANGLES'))
    levelsOfDetail.push({vert,faces,count:vertices.length,indices:indices.length,hands:[a.hands,b.hands],head:[a.head,b.head]})
  }
  levels.push(levelsOfDetail)
  console.log('Posed crowd',levelsOfDetail.map(o=>o.indices/3))
}
const meta=Buffer.from(JSON.stringify(levels))
const length=Buffer.alloc(4);length.writeUInt32LE(meta.length)
writeFileSync(out+'supporters.bin',Buffer.concat([length,meta,...chunks]))
console.log('Compressed bytes',size,'hand samples',raw.map(([,b])=>b.hands.map(p=>p.map(x=>x.toFixed(2)))))
const motion=audit.clips.map(({name,frames,markers,partner,fps})=>({name,frames,markers,partner,fps}))
writeFileSync('src/content/motions.json',JSON.stringify(motion,null,2)+'\n')
