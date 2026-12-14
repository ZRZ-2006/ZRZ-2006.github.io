import {PerspectiveCamera,Vector3,MathUtils} from 'three'
import {sections,type Section} from '../content'
import {entry,type P} from '../scene/build'

export interface Waypoint {
  anchor:P
  size:P
  radius:number
  ground?:boolean
  lift?:number
  eye:P
  look:P
  fov:number
}
export const places:Record<Section,Waypoint>={
  about:{anchor:[0,1,0],size:[4.6,2.2,4.6],radius:2.42,ground:true,
    eye:[-.95,2.05,5.8],look:[0,1.15,0],fov:34},
  research:{anchor:[11.15,1.15,0],size:[6.5,2.5,5],radius:2.25,ground:true,
    eye:[4.5,4.5,5],look:[12,1.79,0],fov:44},
  projects:{anchor:[-11.15,1.15,0],size:[6.5,2.5,5],radius:2.25,ground:true,
    eye:[-4.5,4.5,5],look:[-11.6,1.69,0],fov:44},
  honors:{anchor:[8.5,12.6,-10.2],size:[3.2,4.48,.68],radius:2.69,
    eye:[7,11.2,-1.8],look:[8.5,12.6,-10.2],fov:41},
  experience:{anchor:[entry-.88,3.74,0],size:[5.25,4.9,5.24],radius:2.52,ground:true,lift:5.56,
    eye:[-10.5,2.82,3.2],look:[entry,2.63,0],fov:52},
  music:{anchor:[0,10.2,0],size:[5.5,3.67,5.5],radius:3.3,ground:true,lift:12.26,
    eye:[0,8.2,8.5],look:[0,10.18,1.86],fov:49},
  basketball:{anchor:[-8.2,5.35,-14.62],size:[7.8,3.8,2.2],radius:2.54,
    eye:[-5.5,4.2,-3.5],look:[-8.2,5.1,-14.76],fov:40},
  resume:{anchor:[-12.6,1.21,8.92],size:[2.13,2.76,1.42],radius:1.49,ground:true,
    eye:[-10.64,1.84,3.46],look:[-13.14,1.21,8.64],fov:38},
}
export type Point={x:number,y:number}
export type Guide={id:Section,center:Vector3,halo:Vector3,pin:Point,tip:Point,hit:Point}
export function makePoints(){
  return Object.fromEntries(sections.map(id=>{
    const {anchor}=places[id]
    return [id,{id,center:new Vector3(...anchor),halo:new Vector3(),pin:{x:0,y:0},tip:{x:0,y:0},hit:{x:0,y:0}}]
  })) as Record<Section,Guide>
}
const project=new Vector3()
const limit=MathUtils.clamp
// Project into a 1920 × 1080 safe area, centered on wider/taller desktops.
// Each card has a reserved maximum extent. Constrain adjacent stems *before*
// placement so continuous camera motion never causes a discrete lane swap.
export function layout(camera:PerspectiveCamera,points:ReturnType<typeof makePoints>){
  const visible=Math.min(1,camera.aspect*9/16)
  function screen(p:Vector3,out:Point){
    project.copy(p).project(camera)
    out.x=960+project.x*540*camera.aspect/visible
    out.y=540-project.y*540/visible
  }
  const {music,about,experience,basketball,honors,projects,research,resume}=points
  for(const id of sections){
    const item=points[id],data=places[id]
    item.halo.copy(item.center)
    if(data.ground)item.halo.y=data.lift??.093
    screen(item.center,item.hit)
    screen(item.halo,item.tip)
  }
  // As the camera moves right, the Jumbotron occludes the middle of the
  // fan bay. Slide the live target along that same rear bank of seats.
  const fan=basketball.center
  fan.x=places.basketball.anchor[0]
  screen(fan,basketball.tip)
  const edge=music.tip.x-205
  if(basketball.tip.x>edge){
    const at=basketball.tip.x
    fan.x-=1
    screen(fan,basketball.tip)
    fan.x+=1-(at-edge)/(at-basketball.tip.x)
    screen(fan,basketball.tip)
    fan.x-=Math.max(0,basketball.tip.x-edge)/19
    screen(fan,basketball.tip)
  }
  basketball.halo.copy(fan)
  Object.assign(basketball.hit,basketball.tip)
  const pin=(g:Guide,x:number,y:number)=>{
    g.pin.x=limit(x,122,1798)
    g.pin.y=limit(y,129,934)
  }
  pin(music,music.tip.x-limit(212+music.tip.x-honors.tip.x,0,156),music.tip.y-105)
  pin(honors,honors.tip.x+212,honors.tip.y+8)
  pin(basketball,Math.min(basketball.tip.x-85,music.pin.x-215),basketball.tip.y-119)
  pin(experience,Math.min(experience.tip.x-134,basketball.pin.x-212),experience.tip.y-98)
  pin(about,about.tip.x,about.tip.y+103)
  pin(resume,resume.tip.x-limit(210-(934-resume.tip.y)*.93,92,214),resume.tip.y+112)
  pin(projects,Math.max(projects.tip.x+15,experience.pin.x+212),projects.tip.y-121)
  pin(research,research.tip.x+12,research.tip.y-121)
  // End the stems on the rims, leaving the shirt, banner and LED art clear.
  for(const id of sections){
    const g=points[id],p=places[id]
    const dx=g.pin.x-g.tip.x,dy=g.pin.y-g.tip.y
    const depth=-project.copy(g.halo).applyMatrix4(camera.matrixWorldInverse).z
    const r=p.radius*540*camera.projectionMatrix.elements[5]!/(depth*visible)
    const k=p.ground?limit((camera.position.y-g.halo.y)/depth,.3,.88):1
    const mult=Math.min(.7,r*.94/Math.hypot(dx,dy/k))
    g.tip.x+=dx*mult;g.tip.y+=dy*mult
  }
}
