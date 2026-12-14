import * as T from 'three'
import { MeshoptDecoder } from 'three/addons/libs/meshopt_decoder.module.js'
import {atlas,label,entry,Structure,random,rounded,trim,TAU,clover,type P} from './build'
import vertexShader from '../shaders/crowd.vert?raw'
import fragmentShader from '../shaders/crowd.frag?raw'
import led from '../shaders/led.frag?raw'
import {frontRow,palmLead} from '../intro/tunnel-timeline'

type Span=[number,number]
type Shape={vert:Span,faces:Span,count:number,indices:number,hands:[P[],P[]],head:[number[],number[]]}
function geometry(a:Shape,data:Uint8Array,pose:number,detail:number) {
  const raw=new Uint8Array(a.count*20), ix=new Uint16Array(a.indices)
  const range=([i,n]:Span)=>data.subarray(i,i+n)
  MeshoptDecoder.decodeGltfBuffer(raw,a.count,20,range(a.vert),'ATTRIBUTES')
  MeshoptDecoder.decodeGltfBuffer(new Uint8Array(ix.buffer),a.indices,2,range(a.faces),'TRIANGLES')
  const view=new DataView(raw.buffer)
  const pos:number[]=[],motion:number[]=[],normal:number[]=[],uv:number[]=[],mask:number[]=[],indices=Array.from(ix)
  for(let i=0;i<a.count;i++){
    const k=i*20
    for(let j=0;j<3;j++){
      pos.push(view.getInt16(k+2*j,true)*3/32767)
      motion.push(view.getInt16(k+6+2*j,true)*2/32767)
      normal.push(view.getInt8(k+12+j)/127)
    }
    uv.push(view.getInt16(k+16,true)*3/32767,view.getInt16(k+18,true)*3/32767)
    mask.push(view.getInt8(k+15))
  }
  // Use the head transform at both ends of the cheer for the stitched peak,
  // crown panels and hair offsets. No detached accessories during a jump.
  const first=new T.Matrix4().fromArray(a.head[0]),last=new T.Matrix4().fromArray(a.head[1])
  const local=first.clone().invert(),shape:number[]=[]
  for(let i=0;i<a.count;i++){
    const rest=new T.Vector3().fromArray(pos,3*i).applyMatrix4(local)
    shape.push(rest.x,rest.y-1.656,rest.z)
  }
  if(detail<2){
    const add=(p:P,uvs:Span,part:number)=>{
      const q=new T.Vector3(...p).applyMatrix4(first)
      pos.push(...q.toArray());motion.push(...new T.Vector3(...p).applyMatrix4(last).sub(q).toArray())
      shape.push(0,0,0)
      normal.push(0,1,0);uv.push(...uvs);mask.push(part)
    }
    const steps=detail===0?32:12
    const rows=[[.094,.111,1.668],[.095,.112,1.681],[.092,.103,1.729],[.070,.081,1.765],[.039,.040,1.783],[.001,.001,1.789]] as const
    for(const [j,[x,z,h]] of rows.entries())for(let k=0;k<=steps;k++){
      const t=TAU*(k/steps-.5),n=pos.length/3,w=steps+1
      add([x*Math.sin(t),h+.012*Math.cos(t),z*Math.cos(t)-.009],[k/steps,j/(rows.length-1)],7)
      if(j&&k)indices.push(n-w-1,n-w,n,n,n-1,n-w-1)
    }
    for(let k=0;k<=steps;k++){
      const t=k/steps*2-1,n=pos.length/3
      const y=1.692-.023*t*t
      add([.089*t,y,.099-.076*t*t],[k/steps,0],8)
      add([.088*t,y-.015,.174-.107*t*t],[k/steps,1],8)
      if(k)indices.push(n-2,n-1,n,n,n-1,n+1)
    }
  }
  if([0,1,5].includes(pose)){
    const which=pose===5?1:0,from=a.hands[0][which]!,to=a.hands[1][which]!
    const count=detail===0?14:7,dirX=which===0?-.13:.13
    for(let i=0;i<=count;i++)for(let j=0;j<2;j++){
      const u=i/count,v=j-.5,n=pos.length/3
      pos.push(from[0]+u*dirX+v*.02,from[1]+u*.29+v*.025,from[2]-u*.15+v*(.045+u*.085))
      shape.push(0,0,0)
      motion.push(to[0]-from[0],to[1]-from[1],to[2]-from[2])
      normal.push(0,.35,.94);mask.push(6);uv.push(u,j)
      if(i&&j)indices.push(n-3,n-2,n-1,n-1,n-2,n)
    }
  }
  const geo=new T.BufferGeometry()
  geo.setAttribute('shape',new T.Float32BufferAttribute(shape,3))
  for(const [name,values,n] of [['position',pos,3],['delta',motion,3],['normal',normal,3],['uv',uv,2],['fabric',mask,1]] as const)
    geo.setAttribute(name,new T.Float32BufferAttribute(values,n))
  geo.setIndex(indices)
  return geo
}
interface Seat {p:T.Vector3,m:T.Matrix4,pose:number,ink:T.Color,seed:number,tap?:number}
function seating(scene:T.Scene,clock:T.IUniform<number>){
  const roll=random(731)
  const seats:Seat[]=[]
  const build=new Structure(),tape=new Structure()
  const add=(x:number,y:number,z:number,angle:number,pose:number)=>{
    const height=(.85+roll()*.19)*.93
    const p=new T.Vector3(x,y,z)
    const scale=new T.Vector3(height*(.86+.26*roll()),height,height)
    const m=new T.Matrix4().makeRotationY(angle+(roll()-.5)*.42).scale(scale).setPosition(p)
    const ink=new T.Color([0x007a33,0x007a33,0x008042,0x008c47,0x007a33,0x00a352,0xf5f1e6,0xf5f1e6,0xba9653,0xe9b950][Math.floor(roll()*10)])
    const seed=roll()
    seats.push({p,m,pose,ink,seed})
  }
  const levels=23
  for(let r=0;r<levels;r++){
    const upper=r>=9
    const off=r*.856+(upper?1.52:0)
    const height=.18+r*.485+(upper?1.23+(r-9)*.102:0)
    const a=rounded(17.54+off,10.79+off,7.25+off,16)
    const b=rounded(17.54+off+.87,10.79+off+.87,7.25+off+.87,16)
    let distance=0
    for(let i=0;i<a.length-1;i++)distance+=Math.hypot(a[i+1]![0]-a[i]![0],a[i+1]![2]-a[i]![2])
    const blocks=16,per=distance/blocks
    let offset=0
    for(let i=1;i<a.length;i++){
      const [x,,z]=a[i-1]!,[X,,Z]=a[i]!,[u,,w]=b[i-1]!,[U,,V]=b[i]!
      const len=Math.hypot(X-x,Z-z),angle=Math.atan2(z-Z,X-x)
      const cut=x<-17&&X<-17&&z>0&&Z<0&&height<5.2
      const segments=cut?[[0,(z-2.64)/len],[(z+2.64)/len,1]]:[[0,1]]
      for(const seg of segments){
        const start=seg[0]!,end=seg[1]!
        const at=(t:number,h:number,back=false):P=>back?[u+t*(U-u),h,w+t*(V-w)]:[x+t*(X-x),h,z+t*(Z-z)]
        const h=height
        build.quad(at(start,h),at(end,h),at(end,h,true),at(start,h,true),r%2?0x4d7466:0x578070)
        build.quad(at(start,h-.66),at(end,h-.66),at(end,h),at(start,h),0x236047)
        build.quad(at(start,h-.06),at(end,h-.06),at(end,h),at(start,h),0x90ba9d)
        if(r===0||r===9){
          build.rod(at(start,h+.5),at(end,h+.5),.036,0xd1d7be)
          build.rod(at(start,h+.25),at(end,h+.25),.02,0x7db693)
          build.rod(at(start,h),at(start,h+.5),.022,0x9fcbb6)
        }
        const pitch=per/Math.ceil(per/.695)
        let j=Math.ceil((offset+start*len)/pitch-.48)
        for(;(j+.48)*pitch<offset+end*len;j++){
          const dist=(j+.48)*pitch,t=(dist-offset)/len
          const lane=dist%per
          if(lane<.68||lane>per-.68){
            const d=Math.max(start,t-pitch*.499/len),D=Math.min(end,t+pitch*.499/len)
            build.quad(at(d,h+.009),at(D,h+.009),at(D,h+.009,true),at(d,h+.009,true),0x98af9e)
            build.quad(at(d,h-.11),at(D,h-.11),at(D,h-.02),at(d,h-.02),0xffd384,1.55)
            if(lane<.68)build.rod(at(t,h),at(t,h+.75),.017,0xc2d0c2)
            continue
          }
          const pos=at(t,h),back=at(t,h,true)
          const k=.43+.18*roll()
          const xx=pos[0]+k*(back[0]-pos[0]),zz=pos[2]+k*(back[2]-pos[2])
          if(xx<-16&&Math.abs(zz)<2.91&&r<9)continue
          add(xx,h,zz,angle,Math.floor(roll()*8))
        }
      }
      offset+=len
    }
  }
  for(const [off,lo,h] of [[7.98,4.53,1.17],[21.2,14.75,1.2]] as const) {
    const p=rounded(17.54+off,10.79+off,7.25+off,30)
    trim(build,p,lo-.18,lo+h+.24,0x174532)
    const q=rounded(17.48+off,10.73+off,7.19+off,30)
    trim(tape,q,lo,lo+h,0xffffff,1,14.5)
    for(const y of [lo-.042,lo+h+.041])build.path(q.map(([x,,z])=>[x,y,z]),.045,0xf2d08b,2.7)
  }
  build.mesh(scene,'Terraces • aisles & rails')
  const pattern=atlas(2048,160,g=>{
    g.fillStyle='#006536';g.fillRect(0,0,2048,160)
    g.fillStyle='#f6ebc5';g.fillRect(0,0,494,160)
    label(g,'BOSTON',247,82,130,'#00723a',435)
    label(g,'CELTICS',787,82,128,'#ffffff',521)
    label(g,'✦',1115,80,98,'#ecc87f')
    label(g,'RAZER   #0    /    HUST',1600,84,105,'#fff5e8',744)
    for(let y=0;y<160;y+=5){g.fillStyle='#081c1426';g.fillRect(0,y,2048,1)}
  })
  pattern.wrapS=T.RepeatWrapping
  tape.mesh(scene,'LED • double ribbon',new T.ShaderMaterial({side:T.DoubleSide,
    uniforms:{clock,graphic:{value:pattern}},vertexShader:`varying vec2 st;
      void main(){st=uv;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}`,fragmentShader:led}))
  return seats
}
export async function seaOfGreen(scene:T.Scene,clock:T.IUniform<number>){
  const seats=seating(scene,clock)
  const loader=new T.TextureLoader()
  const [binary,face,strands]=await Promise.all([fetch('/textures/supporters.bin').then(r=>r.arrayBuffer()),
    loader.loadAsync('/textures/crowd-face.webp'),loader.loadAsync('/textures/crowd-strands.png'),MeshoptDecoder.ready])
  strands.flipY=false
  const end=new DataView(binary).getUint32(0,true)+4
  const levels:Shape[][]=JSON.parse(new TextDecoder().decode(binary.slice(4,end)))
  const data=new Uint8Array(binary,end)
  // Use each greeter's actual end-pose finger joint to place the feet.
  for(let i=0;i<7;i++)for(const side of [-1,1]){
    const {x,y,z,angle}=frontRow(i,side)
    const pose=side>0?3:4,j=(i*2+(side>0?1:0))%7
    const palm=new T.Vector3(...levels[0]![pose]!.hands[1][side>0?1:0]!)
    const h=y/palm.y
    const m=new T.Matrix4().makeRotationY(angle+Math.PI).scale(new T.Vector3(h,h,h))
    const p=new T.Vector3(x+palmLead,y,z)
    // The palm surface sits in front of the middle finger root. Correct
    // for handedness and for the uniform scale used to match each height.
    const clearance=.04542+side*.0006+(y-1.505)*.018
    p.addScaledVector(new T.Vector3(Math.sin(angle),0,Math.cos(angle)),clearance)
    p.sub(palm.applyMatrix4(m));m.setPosition(p)
    const ink=new T.Color([0x007838,0xe5b763,0x00884b,0xf5f1e6,0x006c35,0x009544,0x007b38][j]!)
    seats.push({p,m,ink,pose,tap:x,seed:[.124,.774,.469,.212,.997,.363,.652][j]!})
  }
  face.flipY=false;face.colorSpace=T.SRGBColorSpace
  const logo=atlas(2048,512,g=>{
    for(const [i,title] of ['CELTICS','BOSTON','BANNER','BOSTON'].entries()){
      const x=i*512+256
      label(g,title,x,129,90,'white',448)
      if(i===1)clover(g,x,325,159,'white')
      else label(g,['0','','18','0'][i]!,x,323,259,'white')
    }
  })
  logo.flipY=false
  const runner={value:-100}
  const material=new T.ShaderMaterial({vertexShader,fragmentShader,side:T.DoubleSide,
    uniforms:{clock,runner,face:{value:face},logo:{value:logo}}})
  const greeters=new T.ShaderMaterial({vertexShader,fragmentShader,side:T.DoubleSide,
    defines:{STRANDS:1},uniforms:{...material.uniforms,strands:{value:strands}}})
  const batches=levels.map((level,detail)=>level.map((desc,pose)=>{
    const geo=geometry(desc,data,pose,detail)
    const limit=seats.filter(x=>x.pose===pose).length
    const batch=new T.InstancedMesh(geo,detail===0&&(pose===3||pose===4)?greeters:material,limit)
    batch.frustumCulled=false;batch.count=0
    // The batches keep a fixed order for both passes. A reference draw can
    // include the culled tail without changing the order of tied depths.
    let count=0
    batch.onBeforeRender=(_r,_s,c)=>{
      count=batch.count
      batch.count=c.layers.isEnabled(1)?batch.userData.direct:batch.userData.reflected
    }
    batch.onAfterRender=()=>{batch.count=count}
    batch.name=`Fans • ${pose} / ${detail}`
    geo.setAttribute('phase',new T.InstancedBufferAttribute(new Float32Array(limit),1))
    geo.setAttribute('tap',new T.InstancedBufferAttribute(new Float32Array(limit),1))
    scene.add(batch)
    return batch
  }))
  const last=new T.Vector3(1e3,0,0),view=new T.Vector3(),dir=new T.Vector3()
  let count=0
  const skip:Seat[]=[],outside:Seat[]=[],clip=new T.Frustum(),direct=new T.Frustum(),vp=new T.Matrix4(),crop=new T.Matrix4()
  const sphere=new T.Sphere(new T.Vector3(),3.9)
  let clipped=false,aspect=0,fov=0,offset=0
  function update(camera:T.PerspectiveCamera,x=-100,reflection?:T.WebGLRenderTarget){
    runner.value=x
    camera.getWorldDirection(dir)
    if(clipped===!!reflection&&aspect===camera.aspect&&last.distanceToSquared(camera.position)<.35&&view.dot(dir)>.9995
      &&(!reflection||(fov===camera.fov&&offset===camera.filmOffset)))return
    clipped=!!reflection;aspect=camera.aspect
    fov=camera.fov;offset=camera.filmOffset
    view.copy(dir);last.copy(camera.position)
    const all=batches.flat()
    all.forEach(b=>b.count=0)
    count=0
    const horizontal=Math.atan(Math.tan(camera.fov*TAU/720)*camera.aspect)
    const cut=Math.cos(horizontal+.22+Math.abs(Math.asin(dir.y)))
    const inside=last.x<entry-.25
    function append(s:Seat){
      const distance=last.distanceTo(s.p)
      const level=distance<8?0:distance<19?1:2
      const mesh=batches[level]![s.pose]!,i=mesh.count++
      mesh.setMatrixAt(i,s.m);mesh.setColorAt(i,s.ink)
      mesh.geometry.getAttribute('phase').setX(i,s.seed)
      mesh.geometry.getAttribute('tap').setX(i,s.tap??0)
      count++
    }
    // Reflect the seat bounds across y=0. The scissor includes the
    // floor shader's entire blur margin. Keep extra space for towels,
    // leaning fans and movement between batch updates.
    skip.length=0
    outside.length=0
    if(reflection){
      const {scissor:b,width:w,height:h}=reflection
      crop.makeScale(w/b.z,h/b.w,1)
      crop.elements[12]=(2*b.x+b.z-w)/b.z
      crop.elements[13]=(h-2*b.y-b.w)/b.w
      vp.multiplyMatrices(camera.projectionMatrix,camera.matrixWorldInverse)
      direct.setFromProjectionMatrix(vp)
      clip.setFromProjectionMatrix(vp.premultiply(crop))
    }
    const len=Math.max(.01,Math.hypot(dir.x,dir.z))
    for(const s of seats){
      const dx=s.p.x-last.x,dz=s.p.z-last.z,d=Math.hypot(dx,dz)
      if((dir.x*dx+dir.z*dz)/len<cut*d-2.1)continue
      if(inside&&last.x<entry-2.4&&Math.abs(last.z+dz*(entry-last.x)/dx)>3.5)continue
      sphere.center.set(s.p.x,-s.p.y-1.08,s.p.z)
      if(reflection&&!clip.intersectsSphere(sphere)){
        // Front terraces directly below the aerial camera can be outside
        // both frusta. Keep mirror-only seats in the leading batch and
        // preserve the full resolution and pose of every visible spectator.
        sphere.center.y*=-1
        sphere.radius=2.6+.033*last.distanceTo(sphere.center)
        if(direct.intersectsSphere(sphere))skip.push(s)
        else outside.push(s)
        sphere.radius=3.9
      }else append(s)
    }
    for(const mesh of all)mesh.userData.reflected=mesh.count
    for(const s of skip)append(s)
    for(const mesh of all)mesh.userData.direct=mesh.count
    for(const s of outside)append(s)
    count-=outside.length
    for(const mesh of all){
      mesh.visible=mesh.count>0
      mesh.instanceMatrix.needsUpdate=true
      if(mesh.instanceColor)mesh.instanceColor.needsUpdate=true
      mesh.geometry.getAttribute('phase').needsUpdate=true
      mesh.geometry.getAttribute('tap').needsUpdate=true
    }
  }
  return {update,seats:seats.length,get visible(){return count}}
}
