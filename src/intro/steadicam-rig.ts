import {MathUtils as M,Vector3,PerspectiveCamera} from 'three'
import {gsap} from 'gsap'
import {entry,start} from '../scene/build'
import {sample,smooth,centerAt,duration,riseAt,fistDelay,type Shot} from './tunnel-timeline'

const mix=M.lerp, tau=2*Math.PI
const hz=120
type Lens={eye:Vector3,at:Vector3,mm:number,gate:number,roll:number}
const v=(x:number,y:number,z:number)=>new Vector3(x,y,z)
function blend(a:Lens,b:Lens,k:number):Lens {
  return {eye:a.eye.clone().lerp(b.eye,k),at:a.at.clone().lerp(b.at,k),
    mm:mix(a.mm,b.mm,k),gate:mix(a.gate,b.gate,k),roll:mix(a.roll,b.roll,k)}
}
function track(s:Shot):Lens{
  const side=s.cue?.side??0,w=s.shoulder,star=s.star
  const traveled=s.x-start-2.3
  const step=traveled*2.55, stride=(1-w*.77)*(1-smooth(s.t,centerAt-.45,centerAt))
  const bob=Math.sin(2*step-.7)*.038*stride
  const sway=Math.cos(step-.5)*.055*stride
  const arc=star?smooth(s.dt,-.168,.326):0
  const release=star?smooth(s.dt,.095,.47):0
  const shoulder=mix(sway-.36*(1-smooth(s.t,0,1.23)),-side*(star?.68-.68*arc:.48),w)
  const follow:Lens={
    eye:v(-mix(2.08,star?1.45+.23*release:1.88,w),mix(1.6,star?1.355:1.49,w)+bob,shoulder),
    at:v(mix(4.18,star?.005:.23,w),mix(1.56,star?1.702-.018*arc:1.624,w),side*(star?.421+.051*arc:.56)*w),
    roll:-side*(star?Math.PI*.025:.042)*w,
    mm:mix(35,star?68-9*release:46,w),gate:mix(61,star?70:64,w)
  }
  const u=M.clamp((s.x-entry)/(-entry),0,1)
  const sweep=Math.sin(u*Math.PI*5.6+.15)*(1-smooth(u,.27,.58))
  const bank=Math.sin(u*Math.PI)
  const run:Lens={
    eye:v(-mix(2.09,3.87,smooth(u,.16,1)),mix(1.44,1.24,u)+bob,.47*bank-.17*sweep),
    at:v(mix(5.52,.04,smooth(u,.59,1)),1.55+2.91*bank**2-.32*u,2.53*sweep),
    roll:sweep*.043,mm:mix(36,22,s.wide),gate:mix(57,53,s.wide)
  }
  return blend(follow,run,s.exit)
}
function bake() {
  // Bake the damped spring at 120 Hz in the runner's frame of reference.
  // Sampling or scrubbing any time then gives exactly the same camera path.
  const frames:Lens[]=[]
  const flight={a:Math.PI,r:3.87,h:1.24,y:1.23,mm:36,gate:57,offset:0}
  const move=gsap.timeline({paused:true})
  move.to(flight,{a:1.53,duration:1.72,ease:'power1.inOut'},centerAt)
    .to(flight,{r:2.64,h:.925,y:1.35,mm:48,gate:62,duration:1.84,ease:'sine.inOut'},centerAt)
    .to(flight,{a:.82,duration:1.91,ease:'sine.inOut'},centerAt+1.72)
    .to(flight,{r:3.05,h:1.03,y:1.28,mm:43,duration:1.32,ease:'power1.inOut'},riseAt-1.32)
    .to(flight,{a:Math.PI/2,r:33.5,duration:duration-riseAt,ease:'power1.inOut'},riseAt)
    .to(flight,{h:21.5,y:2.3,mm:35,gate:2*35*Math.tan(26*Math.PI/180)*16/9,offset:-1.2,
      duration:duration-riseAt,ease:'sine.inOut'},riseAt)
  const spring=track(sample(0))
  for(let i=0;i<=Math.ceil(duration*hz);i++){
    const t=i/hz
    const s=sample(t)
    // A small operator lead lets the whip settle by the contact marker.
    const dst=track(sample(Math.min(t+.077,centerAt)))
    const damp=(rate:number)=>1-Math.exp(-rate/hz)
    spring.eye.lerp(dst.eye,damp(8.5))
    spring.at.lerp(dst.at,damp(11))
    spring.mm=mix(spring.mm,dst.mm,damp(9.2))
    spring.gate=mix(spring.gate,dst.gate,damp(9.2))
    spring.roll=mix(spring.roll,dst.roll,damp(9))
    const aim=blend(spring,track(s),smooth(s.shoulder,.91,1))
    aim.eye.x+=s.x;aim.at.x+=s.x
    move.time(t,true)
    const {a,r,h,y,offset,mm,gate}=flight
    const orbit={eye:v(Math.cos(a)*r,h,Math.sin(a)*r),at:v(0,y,offset),mm,gate,roll:0}
    frames.push(blend(aim,orbit,smooth(t,centerAt-.14,centerAt+.16)))
  }
  move.kill()
  return frames
}
const path=bake()
export function steadicam(cam:PerspectiveCamera,s:Shot){
  const f=M.clamp(s.t*hz,0,path.length-1),i=Math.floor(f)
  const lens=blend(path[i]!,path[i+1]??path[i]!,f-i)
  const {at,eye,mm,gate,roll}=lens
  // A contact impulse has a reproducible direction and no discontinuity.
  if(s.cue&&s.handTime>=0&&s.handTime<.29){
    const seconds=s.t-s.cue.time-(s.dt>.34?fistDelay:0)
    const amp=(s.star?.046:.022)*Math.exp(-seconds*16)
    eye.add(v(Math.sin(tau*17*seconds),Math.sin(tau*13*seconds),Math.sin(tau*21*seconds)).multiplyScalar(amp))
  }
  cam.position.copy(eye)
  cam.up.set(0,1,0)
  cam.lookAt(at);cam.rotateZ(roll)
  // Large-format gate, with a narrower crop in the 22 mm runout.
  cam.filmGauge=gate*cam.aspect/(16/9)
  cam.setFocalLength(mm)
  cam.updateMatrixWorld(true)
  return lens
}
