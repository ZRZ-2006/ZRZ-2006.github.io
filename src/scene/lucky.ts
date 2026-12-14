import * as T from 'three'
import {GLTFLoader} from 'three/addons/loaders/GLTFLoader.js'
import {MeshoptDecoder} from 'three/addons/libs/meshopt_decoder.module.js'
import {cel} from './characters'

export async function lucky(scene:T.Scene){
  const {scene:rig}=await new GLTFLoader().setMeshoptDecoder(MeshoptDecoder).loadAsync('/models/lucky.glb')
  const neck=rig.getObjectByName('Head')!,torso=rig.getObjectByName('Torso')!
  const parts:T.SkinnedMesh[]=[]
  rig.traverse(o=>{if(o instanceof T.SkinnedMesh)parts.push(o)})
  const bounds=new T.Box3().setFromObject(rig,true),height=bounds.max.y-bounds.min.y
  const group=new T.Group()
  for(const o of parts){
    o.frustumCulled=false;o.layers.set(1)
    const edge=cel(o,{value:0})
    if(edge)o.parent!.add(edge)
  }
  rig.position.y=-bounds.min.y
  group.add(rig);group.visible=false;group.name='Lucky • courtside';scene.add(group)
  let enabled=false,age=0,delay=0
  function enable(value:boolean){
    enabled=value
    group.visible=false
    delay=6+Math.random()*9
    age=0
  }
  function update(camera:T.PerspectiveCamera,dt:number){
    if(!enabled)return
    if(!group.visible){
      delay-=dt
      if(delay>0)return
      age=0;group.visible=true
    }
    age+=dt
    if(age>=3.7){group.visible=false;delay=17+Math.random()*29;return}
    const rise=T.MathUtils.smootherstep(age,0,.69)-T.MathUtils.smootherstep(age,2.91,3.7)
    const bob=Math.sin(age*4.1)
    const d=3.4,span=Math.tan(camera.fov*Math.PI/360)*d
    // Compose at the frame edge in camera space, outside the sign lanes.
    group.position.set((-1.26+.39*rise)*camera.aspect,-1.55+.18*rise+.018*bob,-d/span)
      .multiplyScalar(span).applyMatrix4(camera.matrixWorld)
    group.scale.setScalar(span*1.03/height)
    group.quaternion.copy(camera.quaternion)
    group.rotateY(.81)
    torso.rotation.z=-.195*rise
    neck.rotation.z=(-.125+.094*bob)*rise
    neck.rotation.y=.23*Math.sin(age*2.85)*rise
    neck.rotation.x=.08*Math.sin(age*6.1)*rise
  }
  return {enable,update,group}
}
