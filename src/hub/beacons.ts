import * as T from 'three'
import {sections,type Section} from '../content'
import {makePoints,layout,places} from './waypoints'
import fragmentShader from '../shaders/waypoint.frag?raw'

export function beacons(scene:T.Scene){
  const points=makePoints()
  const group=new T.Group()
  group.name='Tactical guides'
  group.visible=false
  scene.add(group)
  const time={value:0}
  const tiles=new T.PlaneGeometry(2,2)
  const bounds=new T.Box3(),size=new T.Vector3(),hit=new T.Vector3()
  const pointer=new T.Vector2(),ray=new T.Raycaster()
  ray.layers.set(1)
  let active:Section|null=null
  const guides=sections.map((id,i)=>{
    const place=places[id],point=points[id]
    const over={value:0}
    // The centre-court pulse is on the parquet. Respect the player's depth
    // while keeping the other overlay targets visible above their anchors.
    const material=new T.ShaderMaterial({transparent:true,depthTest:id==='about',depthWrite:false,
      uniforms:{time,over,phase:{value:i*.79},accent:{value:id==='honors'?1:0}},
      vertexShader:`varying vec2 mapPoint;
        void main(){mapPoint=position.xy;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}`,
      fragmentShader})
    const mesh=new T.Mesh(tiles,material)
    mesh.layers.set(1) // Tactical graphics stay out of the parquet mirror.
    mesh.name='Beacon / '+id
    mesh.renderOrder=90
    if(place.ground)mesh.rotation.x=-Math.PI/2
    group.add(mesh)
    return {id,point,place,mesh,over}
  })
  function step(camera:T.PerspectiveCamera,t:number,dt:number){
    if(!group.visible)return
    layout(camera,points)
    time.value=t
    for(const {id,point,place,mesh,over} of guides){
      mesh.position.copy(point.halo)
      if(!place.ground)mesh.quaternion.copy(camera.quaternion)
      over.value=T.MathUtils.damp(over.value,id===active?1:0,22,dt)
      mesh.scale.setScalar(place.radius*(1+.06*Math.sin(3.5*t+mesh.material.uniforms.phase!.value)+over.value*.103))
      mesh.updateMatrixWorld()
    }
  }
  // Analytic world bounds and the actual halo mesh share the same hit path.
  function pick(camera:T.PerspectiveCamera,x:number,y:number){
    if(!group.visible)return null
    pointer.set(x*2-1,1-y*2)
    ray.setFromCamera(pointer,camera)
    let best:Section|null=null,distance=Infinity
    for(const {id,point,place,mesh} of guides){
      bounds.setFromCenterAndSize(point.center,size.fromArray(place.size))
      const inside=ray.ray.intersectBox(bounds,hit)
      const d=inside?hit.distanceTo(camera.position):Infinity
      const surface=ray.intersectObject(mesh,false)[0]
      const r=surface?.uv?surface.uv.distanceToSquared(origin):Infinity
      const nearest=Math.min(d,r<.25?surface!.distance:Infinity)
      if(nearest<distance){best=id;distance=nearest}
    }
    return best
  }
  const origin=new T.Vector2(.5,.5)
  function highlight(id:Section|null){active=id}
  return {group,points,step,pick,highlight,get active(){return active}}
}
