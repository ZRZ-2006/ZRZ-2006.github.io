import * as THREE from 'three'

// Flat material proof under moving studio lights. No scene elements,
// baked highlights, reflections or stadium illumination are being tested.
async function proof() {
  const canvas = document.querySelector('#sample')
  const renderer=new THREE.WebGLRenderer({canvas,antialias:true,powerPreference:'high-performance'})
  renderer.setPixelRatio(devicePixelRatio)
  renderer.setSize(innerWidth,innerHeight,false)
  const gl=renderer.getContext()
  const extension=gl.getExtension('WEBGL_debug_renderer_info')
  const adapter=extension?gl.getParameter(extension.UNMASKED_RENDERER_WEBGL):gl.getParameter(gl.RENDERER)
  const loader = new THREE.TextureLoader()
  async function load(name) {
    const map=await loader.loadAsync('/.local/wp2/materials/maple-'+name)
    map.wrapS=map.wrapT=THREE.RepeatWrapping
    map.repeat.set(6,6)
    map.anisotropy=Math.min(16,renderer.capabilities.getMaxAnisotropy())
    return map
  }
  const [map,normalMap,roughnessMap]=await Promise.all(['albedo.webp','normal.webp','roughness.png'].map(load))
  map.colorSpace=THREE.SRGBColorSpace
  const scene=new THREE.Scene()
  const camera=new THREE.PerspectiveCamera(38,innerWidth/innerHeight,.1,60)
  const swatch=new THREE.Mesh(new THREE.PlaneGeometry(28.8,28.8),
    new THREE.MeshStandardMaterial({map,normalMap,roughnessMap,metalness:0,roughness:1}))
  swatch.rotation.x=-Math.PI/2
  scene.add(swatch)
  const soft=new THREE.HemisphereLight(0xfffaf1,0xffe7c8,1.86)
  const key=new THREE.DirectionalLight(0xfff9e8,1.15)
  key.position.set(5,6,1)
  const lamp=new THREE.PointLight(0xfff8ea,28,14)
  scene.add(soft,key,lamp)
  function render(phase=0,top=false) {
    camera.position.set(...(top?[0,10.5,.001]:[1.4,2.62,4.5]))
    camera.lookAt(0,0,0)
    lamp.position.set(-1.6+2*Math.sin(phase),3,-5.4)
    camera.updateMatrixWorld()
    renderer.render(scene,camera)
  }
  render()
  return {adapter,render,async measure() {
    let prev
    const durations=[]
    for(let i=0;i<421;++i) {
      const t=await new Promise(requestAnimationFrame)
      render(i/83)
      if(i>60) durations.push(t-prev)
      prev=t
    }
    durations.sort((a,b)=>a-b)
    return {samples:durations.length,meanFps:1000*durations.length/durations.reduce((a,b)=>a+b,0),
      p95ms:durations[Math.ceil(.95*durations.length)-1],framesOver20ms:durations.filter(t=>t>20).length}
  }}
}
window.proofReady=proof()
