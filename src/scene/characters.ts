import * as T from 'three'
import {GLTFLoader} from 'three/addons/loaders/GLTFLoader.js'
import {MeshoptDecoder} from 'three/addons/libs/meshopt_decoder.module.js'
import {type Athlete,measureActor,stepIn,clearReach,fitPose,groundTrack} from './character-pair.mjs'
import motions from '../content/motions.json'
import {content} from '../content'
import {prepareCast} from '../intro/choreography'
import {start,random,TAU,L,pad} from './build'
import toon from '../shaders/toon.vert?raw'
import ramp from '../shaders/toon.frag?raw'
import outline from '../shaders/outline.vert?raw'
import edge from '../shaders/outline.frag?raw'

export function cel(mesh:T.SkinnedMesh,flash:T.IUniform<number>){
  const original=mesh.material as T.MeshStandardMaterial
  if(original.transparent)return null
  // Each GLB embeds unique static maps. Once WebGL owns the full-size
  // texture and mip chain, release the decoded CPU copy (64 MiB per 4K map).
  for(const texture of [original.map,original.normalMap]){
    const bitmap=texture?.image
    if(texture&&typeof ImageBitmap!=='undefined'&&bitmap instanceof ImageBitmap){
      texture.onUpdate=()=>{
        texture.onUpdate=null
        bitmap.close()
      }
    }
  }
  const face=original.name.endsWith('_Surface')
  const ink=original.name==='Black acetate'
  const material=new T.ShaderMaterial({name:'Garden • '+original.name,vertexShader:toon,fragmentShader:ramp,
    side:original.side,uniforms:{
      base:{value:original.color},dye:{value:original.map},weave:{value:original.normalMap},
      flash,skin:{value:face||original.name==='Skin'?1:0},ink:{value:ink?1:0}
    },defines:{...(original.map?{DYE:1}:{}),...(original.normalMap?{TWILL:1}:{})}})
  mesh.material=material
  const shell=mesh.clone(false)
  shell.name+=' • outline'
  shell.material=new T.ShaderMaterial({name:'Inverted hull',side:T.BackSide,
    depthWrite:false,vertexShader:outline,fragmentShader:edge,
    uniforms:{thickness:{value:ink?.38:face?.94:1.12}}})
  shell.renderOrder=3
  return shell
}
const point=(a:Athlete,bone:string)=>a.bones[bone]!.getWorldPosition(new T.Vector3())
function outfit(rig:T.Group,id:string,animations:T.AnimationClip[],flash:T.IUniform<number>){
  const mixer=new T.AnimationMixer(rig)
  const actor:Athlete={rig,mixer,action:mixer.clipAction(animations[0]!),bones:{},height:0,factor:1,floor:()=>0,corrections:new Map()}
  const parts:T.SkinnedMesh[]=[],outlines:T.SkinnedMesh[]=[]
  rig.traverse(o=>{
    if(o instanceof T.Group)o.renderOrder=-4
    if(o instanceof T.Bone)actor.bones[o.name.replace(/^mixamorig:?/,'')]=o
    if(o instanceof T.SkinnedMesh){parts.push(o);o.frustumCulled=false}
  })
  measureActor(actor,id)
  for(const mesh of parts){
    const hull=cel(mesh,flash)
    if(hull){mesh.parent!.add(hull);outlines.push(hull)}
  }
  const wrists=[actor.bones.LeftHand!,actor.bones.RightHand!].map(b=>({b,bind:b.scale.clone()}))
  let active=''
  function sample(name:string,n:number,scale=actor.factor){
    const clip=motions.find(c=>c.name===name)!
    clearReach(actor)
    // A skip can interrupt a calibrated reach at maximum extension.
    // The single-player clips have no scale tracks for these joints.
    for(const {b,bind} of wrists)b.scale.copy(bind)
    if(active!==name||!actor.action.isScheduled()){
      active=name
      mixer.stopAllAction()
      actor.action=mixer.clipAction(animations.find(a=>a.name===name)!).reset().setLoop(T.LoopOnce,1)
      actor.action.clampWhenFinished=true;actor.action.play()
      groundTrack(actor,clip)
    }
    actor.action.paused=false;mixer.setTime(n/clip.fps)
    fitPose(actor,clip,n,scale)
  }
  return Object.assign(actor,{sample,outlines,parts:[...parts,...outlines]})
}
function impact(scene:T.Scene,size=1){
  const rnd=random(43)
  const sparks=new T.BufferGeometry(),directions:number[]=[]
  for(let i=0;i<115;i++){
    const p=new T.Vector3(rnd()-.5,rnd()-.5,rnd()-.5).normalize().multiplyScalar(.32+1.73*rnd())
    directions.push(...p.multiplyScalar(size).toArray())
  }
  sparks.setAttribute('position',new T.Float32BufferAttribute(directions,3))
  const age={value:0}
  const points=new T.Points(sparks,new T.ShaderMaterial({uniforms:{age},transparent:true,depthWrite:false,blending:T.AdditiveBlending,
    vertexShader:`uniform float age;varying float life;
    void main(){
      vec3 p=position*age;
      p.y-=1.58*age*age;
      life=1.-smoothstep(.025,.3,age);
      gl_Position=projectionMatrix*modelViewMatrix*vec4(p,1.);
      gl_PointSize=clamp((15.+8.*sin(position.x*14.))*life/gl_Position.w,1.,18.);
    }`,
    fragmentShader:`varying float life;
    void main(){float f=1.-smoothstep(.09,.5,distance(gl_PointCoord,vec2(.5)));
      gl_FragColor=vec4(6.,3.9,.49,f*life);}`}))
  const ring=new T.Mesh(new T.RingGeometry(.98,1,88),new T.MeshBasicMaterial({color:new T.Color(3,2.2,.46),transparent:true,blending:T.AdditiveBlending,depthWrite:false}))
  scene.add(points,ring)
  return (p:T.Vector3,t:number,camera:T.Camera)=>{
    ring.visible=points.visible=t>=0&&t<.31
    if(!points.visible)return
    age.value=t
    points.position.copy(p);ring.position.copy(p)
    ring.quaternion.copy(camera.quaternion)
    ring.scale.setScalar((.04+t*1.58)*size)
    ring.material.opacity=.58*(1-t/.31)
  }
}
export async function players(scene:T.Scene,progress:()=>void){
  const loader=new GLTFLoader().setMeshoptDecoder(MeshoptDecoder)
  const ids=['razer',...content.roster.map(member=>member.id)]
  const load=async(id:string)=>{
    const model=await loader.loadAsync('/models/'+id+'.glb')
    progress()
    return model
  }
  const [library,...skins]=await Promise.all([load('motions'),...ids.map(load)])
  const flash={value:0},spark=impact(scene)
  const taps=[impact(scene,.4),impact(scene,.4)]
  const cast=skins.map(({scene:rig},i)=>{
    const actor=outfit(rig,ids[i]!,library.animations,flash)
    const group=new T.Group()
    group.renderOrder=-4
    group.name=ids[i]!;scene.add(group);group.add(rig)
    return Object.assign(actor,{group})
  })
  const hero=cast[0]!
  const hand=new T.Vector3(),foot=new T.Vector2()
  function reset(actor:typeof hero){
    actor.group.position.set(0,0,0);actor.group.rotation.set(0,0,0)
    actor.group.updateMatrixWorld(true)
    actor.rig.rotation.y=0;actor.rig.position.set(0,0,0)
  }
  const mate=(id:string)=>cast[ids.indexOf(id)]!
  const guests=content.roster.map((member,i)=>{
    const a=mate(member.id)
    a.sample('clapping',i%2===0?27:6)
    return {a,member}
  })
  const clip=new T.Frustum(),sphere=new T.Sphere(new T.Vector3(),1.47)
  const cameraMatrix=new T.Matrix4()
  function stage(view:string,time:number,camera:T.Camera){
    for(const tap of taps)tap(hand,-1,camera)
    const duo=view==='george'||view==='tatum'
    const tunnel=view==='tunnel'||duo
    let t=-1
    clip.setFromProjectionMatrix(cameraMatrix.multiplyMatrices(camera.projectionMatrix,camera.matrixWorldInverse))
    reset(hero)
    for(const {a,member} of guests){
      sphere.center.set(start+member.offset,1.12,member.side*1.24)
      a.group.visible=tunnel&&(member.id===view||clip.intersectsSphere(sphere))
      if(!a.group.visible||member.id===view)continue
      reset(a);a.sample('clapping',32+30*Math.sin(time*2.31+member.offset))
      a.group.position.set(start+member.offset,0,member.side*1.24)
      a.group.rotation.y=member.side>0?-2.72:-.48
      const near=camera.position.distanceTo(a.group.position)<14
      for(const hull of a.outlines)hull.visible=near
    }
    if(duo){
      const guest=mate(view),member=content.roster.find(r=>r.id===view)!
      reset(guest)
      const k=(hero.factor+guest.factor)/2
      const meta=motions.find(c=>c.name==='star-dap')!
      const [x,,z]=meta.partner!.translationMetres
      guest.rig.position.set(x!*k,0,z!*k-2*stepIn(k))
      guest.rig.rotation.y=Math.PI
      const frame=T.MathUtils.clamp(26+time*60*.28,0,88)
      for(const a of [hero,guest]){
        a.sample(meta.name,frame,k)
        a.group.position.set(start+member.offset,0,member.side*.056)
        a.group.rotation.y=member.side<0?Math.PI:0
        a.group.updateMatrixWorld(true)
        for(const hull of a.outlines)if(!hull.name.startsWith('Cowboy'))hull.visible=true
      }
      hand.copy(point(hero,'RightHandMiddle1')).lerp(point(guest,'RightHandMiddle1'),.5)
      t=(frame-(frame>=55.5?56:26))/60
    } else {
      const jog=view==='exit'||view==='parquet'
      const walk=view==='tunnel'||jog
      const frame=jog?(12+time*60)%49:walk?(30+time*60)%167:103+Math.sin(time*1.85)*7
      hero.sample(jog?'tunnel-jog':walk?'swagger-walk':'turnaround-fist-pump',frame)
      const hips=point(hero,'Hips')
      const path=time*.475
      const yaw=view==='parquet'?Math.atan2(4.84*Math.cos(path),-3.85*Math.sin(path)):walk?TAU*.25:1.34
      hero.group.rotation.y=yaw
      const targetX=view==='tunnel'?-42.55:view==='exit'?-15.83:view==='parquet'?Math.sin(path)*4.84:0
      hero.group.position.set(targetX,0,view==='parquet'?(Math.cos(path)-1)*3.85:0)
      const at=hips.applyAxisAngle(new T.Vector3(0,1,0),yaw)
      hero.group.position.x-=at.x
      hero.group.position.z-=at.z
      hero.group.updateMatrixWorld(true)
    }
    const pelvis=point(hero,'Hips')
    // If both the camera and a player's entire bounds are outside the
    // same baseline, no ray between them intersects the maple footprint.
    const left=-L/2-pad
    for(const actor of cast){
      if(!actor.group.visible)continue
      const local=camera.position.x<left&&actor.group.position.x+1.6<left
      for(const part of actor.parts)part.layers.set(local?1:0)
    }
    foot.set(pelvis.x,pelvis.z)
    const focus=duo?hand.clone().lerp(point(mate(view),'Head'),.34):point(hero,'Head')
    flash.value=t>=0?Math.exp(-t*24):0
    spark(hand,t,camera)
    const close=camera.position.distanceTo(pelvis)<15
    for(const h of hero.outlines)if(!h.name.startsWith('Cowboy'))h.visible=close
    return {foot,focus,hand}
  }
  const act=await prepareCast(cast,[spark,...taps],flash,progress)
  // The intro writes every joint directly. Release cached PropertyMixers
  // before it starts so constant channels (especially hip yaw) are applied
  // again when switching back to the arena on completion or skip.
  function release(){
    for(const actor of cast){
      clearReach(actor)
      actor.mixer.stopAllAction()
    }
  }
  const hat=hero.parts.filter(part=>part.name.startsWith('Cowboy'))
  if(!hat.length)throw Error('Missing rigged hat')
  function cowboy(show:boolean){for(const part of hat)part.visible=show}
  return {cast,stage,act,release,cowboy,hat}
}
