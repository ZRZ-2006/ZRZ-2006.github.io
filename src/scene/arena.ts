import * as T from 'three'
import {type P,plane,v} from './build'
import {floorReflector} from './floor-reflector'
import {seaOfGreen} from './sea-of-green-crowd'
import {courtside} from './courtside'
import {rafters} from './rafters'
import {tunnel} from './tunnel'
import {players} from './characters'
import {optics} from './postfx'
import {sample} from '../intro/tunnel-timeline'
import {steadicam} from '../intro/steadicam-rig'
import {flightCam} from '../hub/flight-cam'
import {beacons} from '../hub/beacons'
import {lucky} from './lucky'

type Lens=[P,P,number,number?]
export const cameras={
  hub:[[0,21.5,33.5],[0,2.3,-1.2],52],
  tunnel:[[-44.57,1.59,-.37],[-38.5,1.55,0],50],
  george:[[-24.41,1.42,-.12],[-22.42,1.72,-.48],32,.07854],
  tatum:[[-21.14,1.39,-.25],[-19.29,1.72,.5],32,-.07854],
  exit:[[-17.58,1.37,-.4],[-9,2.24,2.55],59,-.027],
  hero:[[-1.9,1.29,4.52],[0,1.2,0],39],
  face:[[-.46,1.55,1.24],[0,1.635,0],26],
  floor:[[7.65,.85,6.95],[-3.3,1.1,-3.25],53],
  parquet:[[3.42,3.26,8.12],[0,-1.38,0],69],
  crowd:[[-2.65,3.06,-7.3],[-7.7,4.22,-14],49],
  rafters:[[3.2,3.84,5.8],[0,12.54,-3],71],
  basket:[[6.1,3.08,5.43],[12.76,2.82,-.39],44]
} satisfies Record<string,Lens>
export type View=keyof typeof cameras
export async function createArena(canvas:HTMLCanvasElement,progress:()=>void=()=>{}){
  const renderer=new T.WebGLRenderer({canvas,powerPreference:'high-performance',alpha:false,antialias:false,stencil:false})
  renderer.setPixelRatio(devicePixelRatio)
  renderer.setSize(innerWidth,innerHeight,false)
  renderer.info.autoReset=false
  const gl=renderer.getContext()
  const gpu=gl.getParameter(gl.getExtension('WEBGL_debug_renderer_info')?.UNMASKED_RENDERER_WEBGL??gl.RENDERER)
  const scene=new T.Scene()
  scene.background=new T.Color(0x376b58)
  const clock={value:0}
  const camera=new T.PerspectiveCamera(52,innerWidth/innerHeight,.075,149)
  camera.layers.enable(1)
  const fill=new T.HemisphereLight(0xfff8ed,0x9eecc0,2.17)
  const key=new T.DirectionalLight(0xfff8e6,1.72)
  key.position.set(-6,13,8)
  scene.add(fill,key)
  plane(scene,89,78,[0,-.052,0],new T.MeshBasicMaterial({color:0x164737}),0,-Math.PI/2).renderOrder=8
  await document.fonts.load('64px Anton','BOSTON CELTICS')
  progress()
  const done=<V>(v:V)=>{progress();return v}
  const ready=Promise.all([floorReflector(scene).then(done),seaOfGreen(scene,clock).then(done),tunnel(scene,clock).then(done),players(scene,progress)])
  const roof=rafters(scene,clock)
  const locker=courtside(scene)
  progress()
  const [[floor,crowd,lights,actors],mascot]=await Promise.all([ready,lucky(scene)])
  floor.mirror.getReflectionCamera(camera).layers.set(0)
  const fx=optics(renderer,scene,camera)
  const flight=flightCam(),guides=beacons(scene)
  let view:View='hub',epoch=0,inIntro=false
  let yaw=0,pitch=0,zoom=1
  function select(name:View,at=0){
    if(!Object.hasOwn(cameras,name))throw Error('Unknown view '+name)
    view=name;epoch=at;yaw=0;pitch=0;zoom=1
  }
  function draw(t:number,dt=1/60){
    locker.update(dt)
    inIntro=false
    renderer.info.reset()
    clock.value=t
    const [eye,look,fov,roll=0]:Lens=cameras[view]
    const target=v(look)
    const offset=v(eye).sub(target)
    const orbit=new T.Spherical().setFromVector3(offset)
    orbit.theta+=yaw;orbit.phi+=pitch;orbit.radius*=zoom
    camera.position.setFromSpherical(orbit).add(target)
    camera.filmGauge=35;camera.filmOffset=0;camera.fov=fov
    if(view==='hub')flight.apply(camera,target,dt)
    camera.updateProjectionMatrix()
    camera.up.set(0,1,0);camera.lookAt(target);camera.rotateZ(roll);camera.updateMatrixWorld(true)
    const heroShot=view==='tatum'||view==='george'
    const age=t-epoch
    const time=heroShot?T.MathUtils.euclideanModulo(age+1.54,6.9)-1.54:age
    const {focus,foot}=actors.stage(view,time,camera)
    floor.controls.feet.value.copy(foot)
    floor.project(camera)
    lights(foot.x);roof.update(t)
    crowd.update(camera,-100,view==='hub'&&camera.position.y>16&&floor.mirror.visible?floor.mirror.getRenderTarget():undefined)
    guides.step(camera,t,dt)
    mascot.update(camera,dt)
    const lens=fx.focus(['hero','face','tunnel','exit'].includes(view)||heroShot?focus:target,view)
    // Limit the effects step, while camera travel follows elapsed wall time.
    fx.composer.render(Math.min(.08,dt))
    return lens
  }
  function intro(t:number,dt=1/60){
    if(!inIntro){actors.release();actors.cowboy(false);mascot.enable(false);inIntro=true}
    renderer.info.reset()
    camera.filmOffset=0
    const beat=sample(t)
    clock.value=beat.sim
    const frame=steadicam(camera,beat)
    const action=actors.act(beat,camera)
    floor.controls.feet.value.copy(action.feet)
    floor.project(camera)
    lights(beat.x);roof.update(beat.sim);crowd.update(camera,beat.x)
    const lens=fx.follow(action.focus,beat)
    fx.composer.render(dt*beat.speed)
    return {beat,frame,action,lens}
  }
  function adjust(horizontal:number,vertical:number,wheel:number){
    // Eye clearance differs from the distance to the lens target. The
    // concourse is below the overhead rig, and the exit has a close subject.
    const limits:Record<View,[number,number,number,number,number]>={
      hub:[.49,-.028,.018,.90,1.0],
      tunnel:[.087,-.048,.058,.945,1.045],
      exit:[.077,-.045,.044,.96,1.054],
      george:[.16,-.11,.07,.90,1.09],
      tatum:[.15,-.095,.08,.90,1.10],
      face:[.28,-.13,.09,.79,1.2],
      floor:[.48,-.15,.036,.74,1.055],
      parquet:[.32,-.19,.063,.775,1.035],
      crowd:[.34,-.16,.04,.8,1.065],
      basket:[.61,-.18,.062,.61,1.09],
      hero:[.77,-.17,.14,.73,1.12],
      rafters:[.52,-.15,.08,.75,1.08]
    }
    const [limit,low,high,min,max]=limits[view]
    yaw=T.MathUtils.clamp(yaw+horizontal,-limit,limit)
    pitch=T.MathUtils.clamp(pitch+vertical,low,high)
    zoom=T.MathUtils.clamp(zoom*wheel,min,max)
  }
  function resize(){
    camera.aspect=innerWidth/innerHeight
    camera.updateProjectionMatrix()
    fx.composer.setSize(innerWidth,innerHeight)
  }
  return {renderer,scene,camera,select,draw,intro,adjust,resize,fx,actors,crowd,floor,roof,gpu,flight,guides,locker,mascot,get view(){return view}}
}
