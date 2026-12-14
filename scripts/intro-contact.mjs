import {Vector3,BufferGeometry,Float32BufferAttribute,Matrix4,MathUtils} from 'three'
import {MeshBVH} from 'three-mesh-bvh'
import {handSurface} from './rig-contact.mjs'
import {sample,cues,fanTap,palmLead,fistDelay,exitAt,originAt,duration} from '../src/intro/tunnel-timeline.ts'
import {steadicam} from '../src/intro/steadicam-rig.ts'

// Reconstruct the greeter's actual instance, including the time-dependent
// arm pose, lift and sway from crowd.vert on both sides of the strike.
function supporter(arena,tap){
  const raw=arena.scene.children.find(o=>o.isInstancedMesh&&o.visible&&o.name.endsWith('/ 0')&&
    o.geometry.attributes.tap.array.subarray(0,o.count).some(t=>Math.abs(t-tap)<.001))
  if(!raw)throw Error('Missing greeting at '+tap)
  const {position,delta,tap:time,phase}=raw.geometry.attributes
  const m=new Matrix4()
  const idx=time.array.findIndex(t=>Math.abs(t-tap)<.001)
  raw.getMatrixAt(idx,m)
  const seed=phase.getX(idx)
  const g=new BufferGeometry()
  const out=new Float32BufferAttribute(new Float32Array(position.count*3),3)
  const p=new Vector3(),d=new Vector3()
  g.setAttribute('position',out)
  g.setIndex(raw.geometry.index.clone())
  return ({x,sim})=>{
    const t=sim*(3.6+seed*2)+seed*133
    const free=MathUtils.smoothstep(Math.abs(time.getX(idx)-x),.01,.68)
    const u=1+(.5*Math.sin(t)-.5)*free
    const lift=Math.max(0,Math.sin(t*.86))**2*.138*free
    const sway=.047*Math.sin(t*.58)*free,stretch=1+.08*Math.cos(seed*83)*free
    for(let i=0;i<position.count;i++){
      p.fromBufferAttribute(position,i).addScaledVector(d.fromBufferAttribute(delta,i),u)
      p.y+=lift
      p.x=(p.x+sway*p.y)*stretch
      p.applyMatrix4(m)
      out.setXYZ(i,p.x,p.y,p.z)
    }
    if(g.boundsTree)g.boundsTree.refit()
    else g.boundsTree=new MeshBVH(g)
    return g
  }
}
export function inspectIntro(arena){
  const [hero,...others]=arena.actors.cast
  const position=(a,name)=>a.bones[name].getWorldPosition(new Vector3())
  const identity=new Matrix4()
  const skin={Right:handSurface(hero.body,'Right'),Left:handSurface(hero.body,'Left')}
  const gap=(a,b,limit=.003)=>{
    const r=a.boundsTree.closestPointToGeometry(b,identity,{},null,1e-8,limit)
    return r?1000*r.distance:limit*1000
  }
  function pose(t){
    const beat=sample(t)
    const f=steadicam(arena.camera,beat)
    const actor=arena.actors.act(beat,arena.camera)
    return {beat,actor,f}
  }
  const hands=[]
  for(const [i,c] of cues.entries()){
    const other=others[i]
    const grab=handSurface(other.body,c.hand)
    for(const d of c.star?[0,fistDelay]:[0]){
      const time=c.time+d
      const sweep=[]
      for(let n=-18;n<=18;n++){
        pose(time+n/120)
        sweep.push(gap(skin[c.hand](),grab()))
      }
      const {beat,actor,f}=pose(time)
      const head=a=>position(a,'Head').project(arena.camera).toArray().slice(0,2)
      hands.push({name:c.id,kind:d?'knuckles':'palm',time,frame:actor.frame,mm:f.mm,roll:f.roll*180/Math.PI,
        shoulder:f.eye.z,back:beat.x-f.eye.x,speed:beat.speed,heads:[head(hero),head(other)],
        palms:actor.palm.clone().project(arena.camera).toArray().slice(0,2),
        gap:sweep[18],min:Math.min(...sweep),floor:[hero.floor(),other.floor()]})
    }
  }
  const taps=[]
  for(let i=0;i<7;i++)for(const side of [-1,1]){
    const x=fanTap(i,side)
    let lo=exitAt,hi=exitAt+2
    for(let j=0;j<36;j++){
      const t=(lo+hi)*.5
      if(originAt(t)<x)lo=t;else hi=t
    }
    const {beat}=pose(lo);arena.crowd.update(arena.camera,x)
    const who=side<0?'Left':'Right'
    const hand=position(hero,who+'HandMiddle1')
    const a=skin[who]()
    const greet=supporter(arena,x)
    const hit=gap(a,greet(beat),.04)
    const sweep=[]
    for(let n=-10;n<=10;n++){
      const b=greet(pose(lo+n/360).beat)
      const geo=skin[who]()
      sweep.push(geo.boundsTree.intersectsGeometry(b,identity)?0:gap(geo,b,.008))
    }
    taps.push({i,side,t:lo,hit,hand:[hand.x-x-palmLead,hand.y,hand.z],min:Math.min(...sweep),sweep})
  }
  const track=[]
  for(let n=0;n<=Math.round(duration*60);n++){
    const t=n/60
    const {beat,f}=pose(t)
    const head=position(hero,'Head').project(arena.camera)
    const heights=arena.actors.cast.filter(a=>a.group.visible).map(a=>[a.group.name,a.floor()])
    const low=heights.sort((a,b)=>a[1]-b[1])[0]
    track.push({t,eye:f.eye.toArray(),aim:f.at.toArray(),mm:f.mm,roll:f.roll,speed:beat.speed,x:beat.x,
      head:head.toArray(),low,exposed:beat.flash})
  }
  return {hands,taps,track}
}
