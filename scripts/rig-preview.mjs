import '@fontsource/anton/latin-400.css'
import '@fontsource-variable/inter/wght.css'
import * as T from 'three'
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js'
import { MeshoptDecoder } from 'three/addons/libs/meshopt_decoder.module.js'
import { clone } from 'three/addons/utils/SkeletonUtils.js'
import { measureActor,groundTrack,clearReach,fitPose,stepIn } from './character-pair.mjs'
import roster from '../src/content/roster.json'

const $ = s => document.querySelector(s)
const capture = new URLSearchParams(location.search).has('capture')
document.body.classList.toggle('capture', capture)
const scene = new T.Scene()
const camera = new T.PerspectiveCamera(29, innerWidth/innerHeight, .02, 30)
const renderer = new T.WebGLRenderer({ canvas:$('canvas'), alpha:true, antialias:true, powerPreference:'high-performance' })
renderer.setPixelRatio(devicePixelRatio)
renderer.setSize(innerWidth,innerHeight,false)
renderer.shadowMap.enabled = true
renderer.shadowMap.type = T.PCFShadowMap
const gl = renderer.getContext()
const gpu = gl.getExtension('WEBGL_debug_renderer_info')
const adapter = gl.getParameter(gpu?.UNMASKED_RENDERER_WEBGL ?? gl.RENDERER)
const loader = new GLTFLoader().setMeshoptDecoder(MeshoptDecoder)
const base = '/.local/rig/'
const partner=new URLSearchParams(location.search).get('partner')
const selected=roster.find(p=>p.id===partner)
if(partner&&!selected)throw Error('Unknown partner')
const asset=id=>loader.loadAsync('/.local/wp2/rig/'+id+'.meshopt.glb')
const [model, motions, audit, guest] = await Promise.all([
  partner?asset('razer'):loader.loadAsync(base+'library.meshopt.glb'), loader.loadAsync(base+'motions.meshopt.glb'),
  fetch(base+'audit.json').then(r => r.json()),
  partner?asset(partner):null,
])
const clips = audit.clips
const titles = ['步行','左手击掌','右手击掌','击掌与碰拳','双手欢呼','鼓掌','转身握拳致意','通道慢跑']
const actors = [model.scene,guest?.scene??clone(model.scene)].map(rig => {
  scene.add(rig)
  const bones = {}
  rig.traverse(o => {
    if (o.isSkinnedMesh) {
      o.frustumCulled = false
      o.castShadow = true
      o.receiveShadow = false
    }
    if (o.isBone) bones[o.name.replace(/^mixamorig:?/,'')] = o
  })
  const mixer = new T.AnimationMixer(rig)
  const actions = motions.animations.map(clip => {
    const action = mixer.clipAction(clip)
    action.setLoop(T.LoopOnce, 1)
    action.clampWhenFinished = true
    return action
  })
  return { rig,bones,mixer,actions,body:rig.getObjectByName('Ch42_Body1') }
})
if(partner) {
  measureActor(actors[0],'razer')
  measureActor(actors[1],partner)
  $('aside p').textContent='WP2   /   '+partner.toUpperCase()+'  #'+selected.number
}
const scale=partner?(actors[0].factor+actors[1].factor)/2:1
const floor = new T.Mesh(new T.PlaneGeometry(20,20),new T.ShadowMaterial({color:0x164a36,opacity:.22}))
floor.rotation.x = -Math.PI/2
floor.receiveShadow = true
scene.add(floor,new T.HemisphereLight(0xfffcf5,0xe3efe9,1.7))
function lamp(x,y,z,color,power) {
  const l = new T.DirectionalLight(color,power)
  l.position.set(x,y,z)
  l.target.position.set(0,1,.7)
  scene.add(l,l.target)
  return l
}
const key = lamp(-3,6,4,0xfff1dc,1.85)
key.castShadow = true
Object.assign(key.shadow.camera,{ top:2,bottom:-2,left:-2,right:2,near:1,far:14 })
key.shadow.mapSize.set(2048,2048)
key.shadow.normalBias = .007
key.shadow.bias = -.00015
key.shadow.radius = 4
lamp(3,4,-3,0xffedd5,1.85)
lamp(-2,2,-4,0xe0f5ff,.95)
const pos = bone => bone.getWorldPosition(new T.Vector3())
const rail = $('#rail i'), counter = $('#time'), slider = $('input')
let current, frame, active = [], view = 'full'
function select(name,mode='full') {
  const clip = clips.find(x => x.name === name)
  if (!clip) throw Error('Unknown clip '+name)
  view = mode
  const tight = mode==='pair' || mode==='detail' || mode==='palm' || name==='clapping'
  document.body.classList.toggle('tight',tight)
  floor.visible = !tight
  renderer.shadowMap.enabled = !tight
  camera.fov = tight ? 29 : 33
  camera.updateProjectionMatrix()
  // Isolate the palm for anatomical inspection. The paired views always
  // retain both skinned bodies, including for the surface contact test.
  actors[1].rig.visible = !!clip.partner && view!=='palm'
  if (clip === current) return
  if(partner)for(const actor of actors)clearReach(actor)
  current = clip
  active = actors.slice(0,clip.partner?2:1)
  if (clip.partner) {
    actors[1].rig.position.fromArray(clip.partner.translationMetres).multiplyScalar(scale)
    if(partner)actors[1].rig.position.z-=2*stepIn(scale)
    actors[1].rig.rotation.y = T.MathUtils.degToRad(clip.partner.yawDegrees)
  }
  for (const actor of active) {
    actor.mixer.stopAllAction()
    actor.action = actor.actions.find(a => a.getClip().name === name).reset().play()
    if(partner)groundTrack(actor,clip)
  }
  const order = clips.indexOf(clip)
  $('#lens').replaceChildren(new Option('主机位','full'))
  if (name==='swagger-walk') $('#lens').add(new Option('背面','rear'))
  if (clip.partner) {
    $('#lens').add(new Option('双人近景','pair'))
    $('#lens').add(new Option('掌心','palm'))
  }
  if (clip.partner || name==='clapping' || name==='turnaround-fist-pump') $('#lens').add(new Option('局部','detail'))
  $('#lens').hidden = $('#lens').length===1
  $('#count').textContent = 'Motion  /  0'+(order+1)+'   ·   0'+clips.length
  $('h1').textContent = name.replaceAll('-',' ')
  $('#title').textContent = titles[order]
  $('#total').textContent = clip.frames+' 帧   /   '+clip.fps+' Hz'
  $('#rail').replaceChildren(rail)
  for (const n of Object.values(clip.markers).flat()) {
    const el = document.createElement('em')
    el.style.left = (n/(clip.frames-1)*100)+'%'
    $('#rail').append(el)
  }
  $('input').max = clip.frames-1
}
function pose(n) {
  frame = n
  for (const actor of active) {
    const {rig,action,mixer}=actor
    if(partner)clearReach(actor)
    action.paused = false
    mixer.setTime(n/current.fps)
    if(partner)fitPose(actor,current,n,scale)
    else rig.updateMatrixWorld(true)
  }
}
function render(n) {
  pose(n)
  const {bones} = actors[0]
  const focus = pos(bones.Hips)
  focus.y = .88
  let offset = [.95,.19,4.22]
  if (current.partner) {
    const sign = current.partner.side === 'Right' ? -1 : 1
    focus.set(sign*.30,1.01,.4155)
    offset = [sign*4.32,.14,-.87]
    if (view==='pair') {
      focus.y = 1.55
      offset = [sign*1.79,.04,-.28]
    } else if (view==='palm') {
      focus.copy(pos(bones[current.partner.side+'Hand']))
      focus.y += .075
      offset = [sign*.18,.005,.64]
    } else if (view==='detail') {
      focus.copy(pos(bones[current.partner.side+'Hand']))
      focus.z = .4155
      focus.y += current.markers.knuckles && n>43 ? .01 : .087
      offset = [sign*.64,.065,-.17]
    }
  } else if (view==='rear') {
    offset = [-1,.22,-4.22]
  } else if (current.name==='clapping') {
    focus.set(-.04,1.37,.15)
    offset = [1.54,.36,1.62]
    if (view==='detail') {
      focus.set(-.04,1.32,.32)
      offset = [.47,.5,.52]
    }
  } else if (current.name==='crowd-cheer') {
    focus.y = .96
    offset = [-1.34,.14,4.35]
  } else if (current.name==='turnaround-fist-pump') {
    focus.y = .93
    offset = [-4.21,.15,-1.21]
    if (view==='detail') {
      focus.y = 1.65
      offset = [-1.82,.16,-.29]
    }
  } else if (current.name==='tunnel-jog') offset = [3.03,.17,2.86]
  if(partner) {
    const k=current.partner?scale:actors[0].factor
    if(view==='palm')focus.y+=.075*(k-1)
    else if(view==='detail'&&current.partner) {
      focus.z=focus.z*k-stepIn(scale)
      const fists=current.markers.knuckles && n>43
      focus.y+=fists?-.019:.003
      offset[0]*=fists?.73:.8
      offset[2]*=.83
    }
    else if(current.partner||current.name==='clapping')focus.multiplyScalar(k)
    else focus.y*=k
    offset=offset.map(v=>v*k)
    if(current.partner&&['full','pair'].includes(view)) {
      focus.z-=stepIn(scale)
      if(view==='pair') {
        focus.y+=.063
        offset=offset.map(v=>v*1.08)
      }
    }
  }
  camera.position.copy(focus).add(new T.Vector3(...offset))
  camera.lookAt(focus)
  renderer.render(scene,camera)
  const label = 'F '+String(Math.round(n)).padStart(3,'0')+'   ·   '+(n/current.fps).toFixed(3)+' s'
  if (counter.textContent !== label) counter.textContent = label
  rail.style.transform = 'scaleX('+n/(current.frames-1)+')'
  if (!capture) slider.value = n
}
async function benchmark(name, mode='pair', frames=360) {
  select(name,mode)
  const times = []
  let start
  const speed = mode === 'pair' ? .28 : 1
  for(let i=-60;i<=frames;i++) {
    const t = await new Promise(requestAnimationFrame)
    start ??= t
    render((t-start)*speed*.001*current.fps%(current.frames-1))
    if(i>=0) times.push(t)
  }
  const deltas = times.slice(1).map((t,i) => t-times[i]).sort((a,b) => a-b)
  return {adapter, name, mode, speed, frames, fps:frames*1000/(times.at(-1)-times[0]),
    medianMs:deltas[frames/2], p95Ms:deltas[Math.floor(frames*.95)], p99Ms:deltas[Math.floor(frames*.99)],
    over33ms:deltas.filter(n => n>33.34).length, calls:renderer.info.render.calls, triangles:renderer.info.render.triangles }
}
for (let i=0;i<titles.length;i++) $('select').add(new Option(titles[i], clips[i].name))
select(clips[0].name)
render(0)
await document.fonts.ready
$('#load').hidden = true
window.studio = {actors,clips,select,render,pose,benchmark,adapter,renderer}
if (!capture) {
  let running = true, speed = 1, last
  $('select').onchange = e => { select(e.target.value); render(0) }
  $('#lens').onchange = e => { select(current.name,e.target.value); render(frame) }
  $('#play').onclick = () => {
    running = !running
    $('#play').textContent = running ? '暂停':'继续'
  }
  $('#speed').onclick = () => {
    speed = speed === 1 ? .28 : 1
    $('#speed').textContent = speed===1?'0.28×':'1×'
  }
  $('input').oninput = e => {
    if(running) $('#play').click()
    render(Number(e.target.value))
  }
  window.onresize = () => {
    camera.aspect = innerWidth/innerHeight
    camera.updateProjectionMatrix()
    renderer.setSize(innerWidth,innerHeight,false)
    render(frame)
  }
  function tick(t) {
    if (running && last) render((frame+(t-last)*speed*current.fps/1000)%(current.frames-1))
    last = t
    requestAnimationFrame(tick)
  }
  requestAnimationFrame(tick)
}
