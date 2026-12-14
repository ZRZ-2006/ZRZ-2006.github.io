import {MathUtils,PerspectiveCamera,Vector2,Vector3} from 'three'
import {gsap} from 'gsap'
import {places} from './waypoints'
import type {Section} from '../content'

const ease=gsap.parseEase('power3.inOut')
export function flightCam(){
  const drift=new Vector2(),pointer=new Vector2()
  const eye=new Vector3(),look=new Vector3()
  let id:Section|null=null,progress=0,back=false
  let enabled=false
  function enable(active:boolean){
    enabled=active
    if(!active){pointer.set(0,0);drift.set(0,0);id=null;progress=0;back=false}
  }
  function enter(next:Section){
    if(!enabled||id)return
    id=next;back=false;progress=0
    eye.fromArray(places[next].eye)
    look.fromArray(places[next].look)
  }
  function apply(camera:PerspectiveCamera,target:Vector3,dt:number){
    if(!enabled)return
    if(!id){
      drift.lerp(pointer,1-Math.exp(-dt*7.6))
    }
    camera.position.x+=drift.x*1.4
    camera.position.y+=drift.y*.7
    const base=Math.max(1,(16/9)/camera.aspect)
    camera.fov=2*Math.atan(Math.tan(camera.fov*Math.PI/360)*base)*180/Math.PI
    if(!id)return
    progress=MathUtils.clamp(progress+(back?-dt/1.35:dt/1.5),0,1)
    const s=ease(progress)
    camera.position.lerp(eye,s)
    target.lerp(look,s)
    // Follow an arc around the scoreboard on routes to the far side.
    const bank=id==='honors'?6.1:id==='basketball'?-4.9:0
    camera.position.x+=bank*Math.sin(Math.PI*s)
    camera.position.y+=Math.sin(Math.PI*s)*(id==='music'?.55:1.1)
    camera.fov=MathUtils.lerp(camera.fov,places[id].fov,s)
    // Shift the optical centre to the unoccluded part of the viewport.
    // This keeps the target vertical and the reflection camera in sync.
    camera.filmOffset=.5*camera.getFilmWidth()*camera.aspect*Math.tan(camera.fov*Math.PI/360)*.84*s
    if(back&&progress<=0){id=null;back=false}
  }
  return {apply,enter,enable,pointer,leave(){if(id)back=true},
    get active(){return enabled},get id(){return id},get returning(){return back},
    get amount(){return progress}}
}
