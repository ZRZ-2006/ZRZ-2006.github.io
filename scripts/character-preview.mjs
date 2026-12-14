import '@fontsource/anton/latin-400.css'
import '@fontsource-variable/inter/wght.css'
import * as T from 'three'
import {GLTFLoader} from 'three/addons/loaders/GLTFLoader.js'
import {MeshoptDecoder} from 'three/addons/libs/meshopt_decoder.module.js'

const $=s=>document.querySelector(s)
const params=new URLSearchParams(location.search)
document.body.classList.toggle('capture',params.has('capture'))
const scene=new T.Scene()
const camera=new T.PerspectiveCamera(23,innerWidth/innerHeight,.02,60)
const renderer=new T.WebGLRenderer({canvas:$('canvas'),alpha:true,antialias:true,powerPreference:'high-performance'})
renderer.setPixelRatio(devicePixelRatio)
renderer.setSize(innerWidth,innerHeight,false)
const gl=renderer.getContext()
const adapter=gl.getParameter(gl.getExtension('WEBGL_debug_renderer_info')?.UNMASKED_RENDERER_WEBGL??gl.RENDERER)
const hemi=new T.HemisphereLight(0xfffbf2,0xc2e0d2,1.82)
const key=new T.DirectionalLight(0xfff5e1,1.58)
const fill=new T.DirectionalLight(0xe0f3ff,.76)
const rim=new T.DirectionalLight(0xffedb6,2.0)
scene.add(hemi,key,fill,rim)
const loader=new GLTFLoader().setMeshoptDecoder(MeshoptDecoder)
const part=params.get('part')||'razer'
const raw=params.has('raw')||params.has('shape')
const path=params.has('shape')?'/.local/wp2/studio/'+part+'/shape.glb':raw?'/.local/wp2/masters/'+part+'.glb':params.has('study')?'/.local/wp2/studies/'+part+'.glb':'/.local/wp2/rig/'+part+'.meshopt.glb'
const data=await loader.loadAsync(path)
const actor=data.scene
scene.add(actor)
const bones={}
let hat
actor.traverse(o=>{
  if(o.isBone) bones[o.name.replace(/^mixamorig:?/,'')]=o
  if(o.isMesh) {
    o.frustumCulled=false
    if(params.has('shape')){
      o.geometry.computeVertexNormals()
      o.material=new T.MeshStandardMaterial({color:0xbaa184})
    }
    if(o.name.startsWith('Cowboy')) {hat=o;o.visible=false}
    for(const m of [o.material].flat()) {
      if(m.map) m.map.anisotropy=8
      if(raw) {m.metalness=0;m.roughness=.85}
    }
  }
})
const mascot=part==='lucky'&&!raw
const motion=raw||mascot?null:await loader.loadAsync('/.local/rig/motions.meshopt.glb')
const mixer=new T.AnimationMixer(actor)
const actions=motion?.animations.map(c=>{
  const a=mixer.clipAction(c)
  a.setLoop(T.LoopOnce,1)
  a.clampWhenFinished=true
  return a
})||[]
let clip=null
const box=new T.Box3().setFromObject(actor,true)
const center=box.getCenter(new T.Vector3()),extent=box.getSize(new T.Vector3())
const position=bone=>bones[bone].getWorldPosition(new T.Vector3())
function pose(name,frame) {
  if(name!==clip?.getClip().name) {
    mixer.stopAllAction()
    clip=actions.find(a=>a.getClip().name===name)
    if(clip) clip.reset().play()
  }
  if(clip) {
    clip.paused=false
    mixer.setTime(frame/60)
  }
  actor.updateMatrixWorld(true)
}
function render({yaw=0,tilt=0,view='full',name=null,frame=0,lighting=0,cowboy=false,aim,span}={}) {
  if(hat) hat.visible=cowboy
  pose(name,frame)
  const target=center.clone()
  let size=Math.max(extent.y,extent.x*.6)*1.15
  if(raw && ['hat','frames'].includes(part))size=Math.max(size,.89*Math.hypot(extent.x,extent.z))
  if(mascot) {
    bones.Torso.rotation.z=view==='peek'?-.25:0
    bones.Head.rotation.z=view==='peek'?-.13:0
    bones.Head.rotation.y=view==='peek'?-.25:0
  }else if(!raw) {
    target.copy(position('Hips'))
    target.y=.90
    size=2.08
    if(view==='face') {
      target.copy(position('Head'))
      target.y+=cowboy?.157:.11
      target.z-=.003
      size=cowboy?.534:.39
    } else if(view==='chest') {
      target.copy(position('Spine2'))
      target.y+=.075
      size=.93
    }
  }
  if(aim) target.set(...aim)
  size=span||size
  const rad=Math.PI/180
  const distance=.5*size/Math.tan(camera.fov*rad/2)
  const delta=new T.Vector3().setFromSphericalCoords(distance,(90-tilt)*rad,yaw*rad)
  camera.position.copy(target).add(delta)
  camera.lookAt(target)
  const lateral=lighting<0?-1:1
  key.position.set(-2.3*lateral,3.7,2.8)
  fill.position.set(3*lateral,1,2)
  rim.position.set(1.5*lateral,2,-2.9)
  key.intensity=lighting?2.15:1.58
  hemi.intensity=lighting?1.52:1.82
  renderer.render(scene,camera)
  const caption=(sel,s)=>{const el=$(sel);if(el.textContent!==s)el.textContent=s}
  caption('h1',part)
  caption('#model',raw?'高模原件  /  HY3D':mascot?'MASCOT   /   PEEK':'MIXAMO   /   '+Object.keys(bones).length+' JOINTS')
  caption('#bottom',renderer.info.render.triangles.toLocaleString('en-US')+' TRI   ·   '+yaw+'°')
  caption('#view',(name?name.toUpperCase()+'  /  F'+Math.floor(frame):view.toUpperCase())+(cowboy?'   ·   COWBOY':''))
}
const opt={}
for(const [label,set] of [['正面',{yaw:0}],['斜侧',{yaw:43}],['侧面',{yaw:90}],['背面',{yaw:180}],
  ...(!raw?[['全身',{view:'full'}],['近景',{view:'chest'}],['脸部',{view:'face'}]]:[])]) {
  const button=document.createElement('button')
  button.textContent=label
  button.onclick=()=>render(Object.assign(opt,set))
  $('nav').append(button)
}
function projectionGuide() {
  // Render registration views from the exact input vertices, without an
  // overlay. The bake uses these same orthographic coordinates.
  const unit=extent.y/1.96
  const half=1.09*unit
  const ortho=new T.OrthographicCamera(-half,half,half,-half,.1,10*unit)
  renderer.setPixelRatio(1)
  renderer.setSize(3072,1536,false)
  renderer.autoClear=false
  renderer.setClearColor(0xffffff,1)
  renderer.clear()
  for(let i=0;i<2;i++) {
    ortho.position.copy(center).add(new T.Vector3(i?0:4*unit,0,i?-4*unit:0))
    ortho.lookAt(center)
    renderer.setViewport(1536*i,0,1536,1536)
    renderer.render(scene,ortho)
  }
  return renderer.domElement.toDataURL('image/png')
}
render()
window.character={render,actor,renderer,adapter,center,extent,bones,pose,actions,mixer,hat,projectionGuide}
