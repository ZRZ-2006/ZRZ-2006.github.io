import * as T from 'three'
import motions from '../content/motions.json'
import {stepIn,clearReach,type Athlete} from '../scene/character-pair.mjs'
import {start,entry,L,pad} from '../scene/build'
import {cues,smooth,centerAt,frontRow,palmLead,type Shot,type Cue} from './tunnel-timeline'

type Player=Athlete&{
  group:T.Group
  parts:T.SkinnedMesh[]
  outlines:T.SkinnedMesh[]
  sample:(name:string,n:number,scale?:number)=>void
}
type Impact=(p:T.Vector3,time:number,cam:T.Camera)=>void
const {lerp,clamp,euclideanModulo}=T.MathUtils
const vec=()=>new T.Vector3(),q=()=>new T.Quaternion(),up=new T.Vector3(0,1,0)
const pos=(b:T.Bone)=>b.getWorldPosition(vec())
const bone=(a:Player,k:string)=>a.bones[k]!
const point=(a:Player,k:string)=>pos(bone(a,k))
const rot=(o:T.Object3D)=>o.getWorldQuaternion(q())
const hand=(a:Player,side:string)=>point(a,side+'HandMiddle1')
const jointCount=65
// Capture calibrated *local* transforms once, including per-actor IK and
// ground corrections. The runtime still skins the full original GLB.
function capture(actor:Player,name:string,scale=actor.factor,guest=false){
  const m=motions.find(c=>c.name===name)!
  const bones=Object.values(actor.bones)
  const {rig,group}=actor
  if(bones.length!==jointCount)throw Error('Unexpected skeleton '+group.name)
  group.position.set(0,0,0);group.rotation.set(0,0,0)
  rig.position.set(0,0,0);rig.rotation.set(0,0,0)
  if(guest){
    const [x,,z]=m.partner!.translationMetres
    rig.position.set(x!*scale,0,z!*scale-2*stepIn(scale));rig.rotation.y=Math.PI
  }
  group.updateMatrixWorld(true)
  const frames:Float32Array[]=[]
  for(let i=0;i<m.frames;i++){
    actor.sample(name,i,scale)
    const f=new Float32Array(1+jointCount*10)
    f[0]=rig.position.y
    for(const [j,b] of bones.entries()){
      const k=j*10
      b.quaternion.toArray(f,k+1);b.position.toArray(f,k+5);b.scale.toArray(f,k+8)
      if(b===actor.bones.Hips&&(name==='tunnel-jog'||name==='swagger-walk')){
        // Blender's bind basis differs from the court basis. Remove only
        // forward travel in world space, keeping hip elevation and sway.
        const root=pos(b)
        root.z=0
        b.parent!.worldToLocal(root).toArray(f,k+5)
      }
    }
    frames.push(f)
  }
  clearReach(actor);actor.mixer.stopAllAction()
  rig.rotation.set(0,0,0);rig.position.set(0,0,0)
  const r=q(),other=q(),p=vec(),w=vec()
  return (frame:number,weight=1)=>{
    if(weight<=0)return
    const u=clamp(frame,0,m.frames-1),j=Math.floor(u),k=u-j
    const a=frames[j]!,b=frames[Math.min(j+1,m.frames-1)]!
    rig.position.y=lerp(rig.position.y,lerp(a[0]!,b[0]!,k),weight)
    for(let i=0;i<bones.length;i++){
      const o=bones[i]!,n=i*10
      r.fromArray(a,n+1).slerp(other.fromArray(b,n+1),k)
      o.quaternion.slerp(r,weight)
      o.position.lerp(p.fromArray(a,n+5).lerp(w.fromArray(b,n+5),k),weight)
      o.scale.lerp(p.fromArray(a,n+8).lerp(w.fromArray(b,n+8),k),weight)
    }
  }
}
function setFacing(b:T.Bone,r:T.Quaternion){
  b.quaternion.copy(rot(b.parent!).invert().multiply(r))
  b.updateWorldMatrix(false,true)
}
function glance(a:Player,target:T.Vector3,weight:number){
  for(const name of ['Neck','Head']){
    const b=bone(a,name),head=bone(a,'Head')
    const forward=new T.Vector3(0,0,1).applyQuaternion(rot(head))
    const to=target.clone().sub(pos(head)).normalize()
    const delta=q().setFromUnitVectors(forward,to)
    const steer=q().slerp(delta,weight*(name==='Neck'?.39:1))
    setFacing(b,steer.multiply(rot(b)))
  }
}
function aim(b:T.Bone,tip:T.Bone,p:T.Vector3){
  const a=pos(b)
  const delta=q().setFromUnitVectors(pos(tip).sub(a).normalize(),p.clone().sub(a).normalize())
  setFacing(b,delta.multiply(rot(b)))
}
// Preserve the finger spread of the calibrated slap while driving the
// shoulder and elbow from the runner's animated ribcage.
function arm(a:Player,side:string,direction:number){
  const upper=bone(a,side+'Arm'),fore=bone(a,side+'ForeArm'),wrist=bone(a,side+'Hand')
  const reach=rot(wrist).premultiply(q().setFromAxisAngle(up,direction))
  const offset=hand(a,side).sub(pos(wrist)).applyAxisAngle(up,direction)
  const fingers=Object.entries(a.bones).filter(([n])=>n.startsWith(side+'Hand')&&n!==side+'Hand').map(([,b])=>[b,b.quaternion.clone()] as const)
  return (target:T.Vector3,sign:number,mix:number)=>{
    const root=pos(upper),elbow=pos(fore),end=pos(wrist)
    const from=rot(upper),middle=rot(fore),before=rot(wrist)
    const A=root.distanceTo(elbow),B=elbow.distanceTo(end)
    const goal=target.clone().sub(offset)
    const dir=goal.clone().sub(root)
    const d=clamp(dir.length(),Math.abs(A-B)+.0001,A+B-.0001)
    dir.normalize()
    const v=(d*d+A*A-B*B)/(2*d)
    const pole=new T.Vector3(-.85,-1,sign*.19)
    pole.addScaledVector(dir,-dir.dot(pole)).normalize()
    const pivot=root.addScaledVector(dir,v).addScaledVector(pole,Math.sqrt(Math.max(0,A*A-v*v)))
    aim(upper,fore,pivot);aim(fore,wrist,goal)
    const u=rot(upper),f=rot(fore)
    setFacing(upper,from.slerp(u,mix))
    setFacing(fore,middle.slerp(f,mix))
    for(const [finger,r] of fingers)finger.quaternion.slerp(r,mix)
    setFacing(wrist,before.slerp(reach,mix))
  }
}
function place(a:Player,x:number,z:number,yaw:number){
  a.group.position.set(x,0,z);a.group.rotation.set(0,yaw,0)
  a.group.updateMatrixWorld(true)
}
function ground(a:Player,blended:boolean){
  // A quaternion blend can extend the planted leg beyond both input poses.
  // Evaluate the retargeted shoe tread after the blend. Keep flight phases.
  const runway=.003*(1-smooth(a.group.position.x,-16.34,-16.30))
  const lift=blended?Math.max(0,.00042-a.floor()):0
  if(runway+lift>0){
    a.group.position.y=runway+lift
    a.group.updateMatrixWorld(true)
  }
}
function renderDetail(a:Player,camera:T.Camera){
  const layer=camera.position.x<-L/2-pad&&a.group.position.x+1.6<-L/2-pad?1:0
  const ink=camera.position.distanceToSquared(a.group.position)<13*13
  for(const m of a.parts)m.layers.set(layer)
  for(const m of a.outlines)m.visible=ink&&!m.name.startsWith('Cowboy')
}

export async function prepareCast(cast:Player[],sparks:Impact[],flash:T.IUniform<number>,progress:()=>void){
  const hero=cast[0]!
  const tick=async()=>{progress();await new Promise(requestAnimationFrame)}
  const walk=capture(hero,'swagger-walk')
  await tick()
  const jog=capture(hero,'tunnel-jog'),salute=capture(hero,'turnaround-fist-pump')
  await tick()
  function pair(c:Cue){
    const mate=cast.find(a=>a.group.name===c.id)!
    const scale=(hero.factor+mate.factor)*.5
    const motion=motions.find(m=>m.name===c.motion)!
    const [tx,,tz]=motion.partner!.translationMetres
    const delta=new T.Vector3(tx!*scale,0,tz!*scale-2*stepIn(scale)).applyAxisAngle(up,c.yaw)
    const mark=motion.markers.palm!
    const clap=capture(mate,'clapping')
    const high=capture(mate,c.motion,scale,true)
    const strike=capture(hero,c.motion,scale)
    const ready={x:c.x+delta.x,z:delta.z,yaw:c.yaw+Math.PI}
    const startYaw=c.side===1?-2.74:-.43
    const swing=Math.atan2(Math.sin(ready.yaw-startYaw),Math.cos(ready.yaw-startYaw))
    return {c,mate,mark,strike,high,clap,ready,startYaw,swing}
  }
  const pairs:ReturnType<typeof pair>[]=[]
  for(const c of cues){pairs.push(pair(c));await tick()}
  const fans=[-1,1].map(side=>{
    const limb=side>0?'Right':'Left'
    const partner=pairs.find(p=>p.c.side===side)!
    partner.strike(26)
    place(hero,0,0,0)
    const taps=Array.from({length:7},(_,i)=>frontRow(i,side))
    return {taps,limb,side,reach:arm(hero,limb,taps[0]!.angle)}
  })
  const clip=new T.Frustum(),sphere=new T.Sphere(vec(),1.49),matrix=new T.Matrix4()
  const focus=vec(),feet=new T.Vector2(),palm=vec()
  const none=vec()
  function act(s:Shot,camera:T.PerspectiveCamera){
    const {x,sim,cue,contact}=s
    const moving=x-start-2.3
    const gait=smooth(moving,1.55,4.4)
    hero.rig.rotation.set(0,0,0);hero.rig.position.set(0,0,0)
    if(gait<1)walk(euclideanModulo(33+moving*167/2.42,167))
    if(gait>0)jog(euclideanModulo(8+moving*49/2.005,49),gait)
    const active=pairs.find(p=>p.c===cue)
    const frame=(active?.mark??26)+s.dt*60
    if(active)active.strike(frame,contact)
    const turn=56*smooth(s.t,centerAt-.19,centerAt+.8)
      +47*smooth(s.t,centerAt+.8,centerAt+1.85)
      +8*Math.sin(Math.max(0,s.t-centerAt-1.85)*2.1)
    if(s.salute>0)salute(turn,s.salute)
    // Suppress only horizontal root travel already present in the path.
    // Preserve sway, aerial phases and the planted turn in local space.
    const yaw=lerp(Math.PI/2,cue?.yaw??Math.PI/2,s.yaw)
    const side=cue?.side??0
    const lateral=-.127*side*s.shoulder*(1-s.yaw)
    place(hero,x,lateral,yaw-.22*s.salute)
    ground(hero,s.salute<1&&contact<1)
    if(s.t>centerAt+1.57){
      const stands=camera.position.clone()
      stands.y=1.89
      glance(hero,stands,smooth(s.t,centerAt+1.57,centerAt+3.17)*(1-s.rise)*.62)
    }
    clip.setFromProjectionMatrix(matrix.multiplyMatrices(camera.projectionMatrix,camera.matrixWorldInverse))
    for(const p of pairs){
      const {mate,c}=p
      const hit=active===p
      sphere.center.set(c.x,1.04,c.side*1.05)
      mate.group.visible=x<entry+3.6&&(hit||clip.intersectsSphere(sphere))
      if(!mate.group.visible)continue
      mate.rig.position.set(0,0,0);mate.rig.rotation.set(0,0,0)
      p.clap(euclideanModulo(sim*60+c.offset*7,69))
      const lean=hit?s.yaw:0
      if(hit)p.high(frame,contact)
      place(mate,lerp(c.x,p.ready.x,lean),lerp(c.side*1.29,p.ready.z,lean),p.startYaw+p.swing*lean)
      ground(mate,hit&&contact>0&&contact<1)
      renderDetail(mate,camera)
    }
    let gap=0
    focus.copy(point(hero,'Head'));focus.y+=.075
    if(active&&cue){
      const mate=active.mate
      if(contact>0){
        const stare=contact*(1-.7*smooth(s.dt,.19,.48))
        glance(hero,point(mate,'Head'),stare*.88)
        glance(mate,point(hero,'Head'),stare*.84)
      }
      const a=hand(hero,cue.hand),b=hand(mate,cue.hand)
      palm.copy(a).lerp(b,.5)
      gap=a.distanceTo(b)
      const target=point(mate,'Head');target.y+=.08
      target.lerp(palm,.53*contact)
      focus.lerp(target,s.shoulder)
    }
    const hit=active?s.handTime:-1
    flash.value=hit>=0?Math.exp(-hit*24):0
    sparks[0]!(palm,hit,camera)
    for(const [i,row] of fans.entries()){
      let age=-1,at=none
      if(s.fan>0){
        const near=row.taps.reduce((a,b)=>Math.abs(a.x-x)<Math.abs(b.x-x)?a:b)
        const along=x-near.x
        const extension=1-smooth(Math.abs(along),0,.267)
        const target=new T.Vector3(x+palmLead-.064*(1-extension),near.y-.064*(1-extension),near.z*(.77+.23*extension))
        target.z-=row.side*(along>0?.37:.08)*along*extension
        row.reach(target,row.side,s.fan)
        age=along/3.42
        at=hand(hero,row.limb)
      }
      sparks[i+1]!(at,age,camera)
    }
    const hips=point(hero,'Hips')
    feet.set(hips.x,hips.z)
    renderDetail(hero,camera)
    return {focus,feet,palm,gap,frame,turn}
  }
  return act
}
