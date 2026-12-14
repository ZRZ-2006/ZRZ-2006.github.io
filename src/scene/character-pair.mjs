// Retarget the calibrated WP1 contact to the final, differently scaled skins.
// Values here describe staging heights, independent of the player card data.
import {Box3,MathUtils,Vector3,Quaternion} from 'three'

const stageHeights={razer:1.84,tatum:2.03,george:2.03,white:1.93,pritchard:1.85,hauser:2.01,queta:2.13}
const position=joint=>joint.getWorldPosition(new Vector3())
const rotation=joint=>joint.getWorldQuaternion(new Quaternion())
const smooth=(n,a,b)=>MathUtils.smoothstep(n,a,b)
// Reserve some flexion on the shorter player's elbow at peak reach.
export const stepIn=scale=>.035+1.25*Math.max(0,scale-1.08)

export function measureActor(actor,id) {
  const {rig}=actor
  rig.updateMatrixWorld(true)
  const box=new Box3()
  let shoes
  rig.traverse(o=>{
    if(!o.isSkinnedMesh)return
    if(o.name.startsWith('Cowboy')) {o.visible=false;return}
    if(o.material.name==='Skin')actor.body=o
    if(o.material.name.startsWith('Twill_'))shoes=o
    box.expandByObject(o,true)
    if(o.material.map)o.material.map.anisotropy=8
  })
  if(!shoes||!actor.body||!stageHeights[id])throw Error('Incomplete rig '+id)
  const tread=[],p=new Vector3()
  for(let i=0;i<shoes.geometry.attributes.position.count;i++) {
    if(shoes.getVertexPosition(i,p).applyMatrix4(shoes.matrixWorld).y<.074)tread.push(i)
  }
  if(tread.length<100)throw Error('Missing shoe mesh')
  actor.floor=()=>{
    let y=Infinity
    for(const i of tread)y=Math.min(y,shoes.getVertexPosition(i,p).applyMatrix4(shoes.matrixWorld).y)
    return y
  }
  actor.height=stageHeights[id]
  actor.factor=actor.height/(box.max.y-box.min.y)
  actor.corrections=new Map()
  rig.scale.setScalar(actor.factor)
  rig.updateMatrixWorld(true)
}

function alignJoint(joint,end,goal) {
  const start=position(joint)
  const from=position(end).sub(start).normalize()
  const to=goal.clone().sub(start).normalize()
  const delta=new Quaternion().setFromUnitVectors(from,to)
  const q=rotation(joint).premultiply(delta)
  joint.quaternion.copy(rotation(joint.parent).invert().multiply(q))
  joint.updateWorldMatrix(false,true)
}
function matchHand({rig,bones,factor},side,scale,blend,n) {
  const upper=bones[side+'Arm'],fore=bones[side+'ForeArm'],palm=bones[side+'Hand']
  const origin=position(upper),elbow=position(fore),wrist=position(palm)
  const palmRotation=rotation(palm)
  // Move the wrist back to the shared contact space. Keep the elbow on
  // the same side of its bending plane and retain the original finger pose.
  const offset=rig.position.clone()
  offset.y=0
  const goal=wrist.clone().sub(rig.position).multiplyScalar(scale/factor).add(offset)
  // Allow 0.125 mm per palm for skinning and position quantization.
  // Relax the correction during the transition to the knuckle contact.
  const retreat=stepIn(scale)+.000125*(1-smooth(n,31,46))
  goal.z+=rig.position.z>0?retreat:-retreat
  goal.y-=.019+1.52*Math.max(0,scale-1.08)*(1-smooth(n,32,46))
  goal.lerp(wrist,1-blend)
  const dir=goal.clone().sub(origin)
  const a=origin.distanceTo(elbow),b=elbow.distanceTo(wrist)
  const d=MathUtils.clamp(dir.length(),Math.abs(a-b)+.0001,a+b-.0001)
  dir.normalize()
  const u=(d*d+a*a-b*b)/(2*d)
  const pole=elbow.clone().sub(origin)
  pole.addScaledVector(dir,-dir.dot(pole)).normalize()
  const pivot=origin.clone().addScaledVector(dir,u).addScaledVector(pole,Math.sqrt(Math.max(0,a*a-u*u)))
  alignJoint(upper,fore,pivot)
  alignJoint(fore,palm,goal)
  palm.quaternion.copy(rotation(fore).invert().multiply(palmRotation))
  palm.scale.multiplyScalar(MathUtils.lerp(1,scale/factor,blend))
  palm.updateWorldMatrix(false,true)
}

// Cache offsets per exact frame. The shoes are a different last from Bryce.
// Keep the aerial part of the jog rather than pinning a running player down.
export function groundTrack(actor,meta) {
  if(actor.corrections.has(meta.name))return
  const {rig,action,mixer,factor}=actor
  const track=[]
  for(let i=0;i<meta.frames;i++) {
    action.paused=false
    mixer.setTime(i/meta.fps)
    rig.position.y=0
    rig.updateMatrixWorld(true)
    const y=actor.floor()
    const air=meta.name==='tunnel-jog'?Math.max(0,y-.002*factor):0
    track.push(.00042+air-y)
  }
  actor.corrections.set(meta.name,track)
}

export function clearReach(actor) {
  if(!actor.saved)return
  for(const [joint,q,s] of actor.saved) {
    joint.quaternion.copy(q)
    joint.scale.copy(s)
  }
  actor.saved=null
}

export function fitPose(actor,meta,n,scale) {
  const {rig,bones}=actor
  const track=actor.corrections.get(meta.name)
  const i=Math.floor(n)
  rig.position.y=MathUtils.lerp(track[i],track[Math.min(i+1,track.length-1)],n-i)
  rig.updateMatrixWorld(true)
  if(meta.partner) {
    const blend=smooth(n,1,17)*(1-smooth(n,meta.frames-18,meta.frames-2))
    const side=meta.partner.side
    actor.saved=['Arm','ForeArm','Hand'].map(label=>{
      const joint=bones[side+label]
      return [joint,joint.quaternion.clone(),joint.scale.clone()]
    })
    matchHand(actor,side,scale,blend,n)
  }
}
