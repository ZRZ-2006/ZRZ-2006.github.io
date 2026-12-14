import {MathUtils as M} from 'three'
import {content} from '../content'
import {start,entry} from '../scene/build'
import {announcement} from './announcement'

export const exitAt=12.95, centerAt=16.94, riseAt=20.57, duration=22.95
export const shortDuration=6.2
export const line=announcement.join('')
export const cueTimes=[2.17,3.57,4.97,6.37,8.53,11.35]
export const smooth=(value:number,from:number,to:number)=>M.smoothstep(value,from,to)
export const envelope=(t:number,a:number,b:number,c:number,d:number)=>smooth(t,a,b)*(1-smooth(t,c,d))
const hold=.41,fade=.32,loss=.72*(hold+fade*.5)
export const fistDelay=.5+loss
const stars=content.roster.flatMap((m,i)=>m.star?[cueTimes[i]!]:[])

// Integrate 1 - .72 * smoothstep analytically. The ballpark, the two
// skeletons, light rigs and sparks share a clock independent of render rate.
function lost(t:number) {
  const u=M.clamp((Math.abs(t)-hold)/fade,0,1)
  const integral=Math.min(hold,Math.abs(t))+fade*(u-u*u*u+.5*u**4)
  return loss+.72*Math.sign(t)*integral
}
export const sceneTime=(t:number)=>stars.reduce((v,c)=>v-lost(t-c),t)
export const speedAt=(t:number)=>stars.reduce((v,c)=>v-.72*(1-smooth(Math.abs(t-c),hold,hold+fade)),1)
export const cues=content.roster.map((m,i)=>{
  const time=cueTimes[i]!
  const hand=m.star||m.side>0?'Right':'Left'
  return {...m,time,sim:sceneTime(time),x:start+m.offset,hand,
    motion:m.star?'star-dap':'high-five-'+hand.toLowerCase(),
    yaw:m.star?(m.side<0?Math.PI+.46:.46):Math.PI/2-m.side*.92}
})
export type Cue=typeof cues[number]

type Key=[number,number,number] // seconds, displacement, derivative
function segment(keys:Key[],t:number){
  const i=keys.findIndex(k=>k[0]>=t)
  if(i<=0)return keys[i===0?0:keys.length-1]![1]
  const [a,x,v]=keys[i-1]!, [b,y,w]=keys[i]!
  const k=b-a,u=(t-a)/k
  return M.lerp(x,y,u*u*(3-2*u))+k*u*(1-u)*(v*(1-u)-w*u)
}
const tunnel:Key[]=[[0,start+2.3,1.18]]
for(const c of cues){
  tunnel.push([c.sim-(c.star?0:.052),c.x,0])
  tunnel.push([c.sim+(c.star?.5:.10),c.x,0])
}
tunnel.push([sceneTime(exitAt),entry,3.4])
const court:Key[]=[[exitAt,entry,3.4],[exitAt+1.36,entry+4.65,3.5],
  [centerAt-.55,-1.49,5.33],[centerAt,0,0]]
export const originAt=(t:number)=>t<=exitAt?segment(tunnel,sceneTime(t)):segment(court,t)
const cut:Key[]=[[0,exitAt-.18,1],[2.35,centerAt,1.36],[4.6,riseAt,1.45],[shortDuration,duration,1]]
export const sourceTime=(t:number,short=false)=>short?segment(cut,t):M.clamp(t,0,duration)

export const fanTap=(index:number,side:number)=>entry+.30+index*.681+side*.105
export const palmLead=.21
export function frontRow(i:number,side:number){
  const x=fanTap(i,side)
  const angle=side>0?.24:Math.PI-.24
  return {x,angle,side,y:1.51+.038*Math.sin(i*2.81+side),z:side*.574}
}

export function sample(t:number){
  const sim=sceneTime(t),x=originAt(t)
  const cue=cues.find(c=>sim>=c.sim-(c.star?.99:.96)&&sim<=c.sim+(c.star?.99:.64))
  const dt=cue?sim-cue.sim:0
  const star=cue?.star??false
  const handTime=dt-(star&&dt>.34?.5:0)
  const shoulder=cue?star?envelope(dt,-.99,-.135,.54,.99):envelope(dt,-.96,-.12,.065,.64):0
  const yaw=cue?star?envelope(dt,-.61,-.097,.57,.965):envelope(dt,-.43,-.075,.125,.44):0
  const contact=cue?envelope(dt,-.41,-.072,star?.56:.13,star?.92:.437):0
  const exit=smooth(t,exitAt-.57,exitAt+.025)
  const wide=envelope(t,exitAt-.35,exitAt+.075,exitAt+1.41,centerAt-.34)
  const salute=smooth(t,centerAt-.33,centerAt+.06)
  const rise=smooth(t,riseAt,duration)
  const fan=envelope(x,entry-.98,entry+.17,entry+4.62,entry+6.16)
  return {t,sim,x,cue,star,dt,handTime,shoulder,yaw,contact,exit,wide,fan,salute,rise,speed:speedAt(t),
    flash:.86*envelope(t,exitAt-.2,exitAt+.008,exitAt+.02,exitAt+.47)**2,
    subtitle:line.slice(0,Math.floor(line.length*M.clamp((t-centerAt+.39)/(riseAt-centerAt-.16),0,1))),
    caption:envelope(t,centerAt-.45,centerAt-.24,riseAt+.19,riseAt+.56)}
}
export type Shot=ReturnType<typeof sample>
