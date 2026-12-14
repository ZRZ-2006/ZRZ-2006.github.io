import {test,after} from 'node:test'
import assert from 'node:assert/strict'
import {createServer} from 'vite'
import {PerspectiveCamera,Scene,Vector3,Spherical} from 'three'
const vite=await createServer({configFile:false,cacheDir:'.local/hub-tests',
  server:{middlewareMode:true,watch:null,hmr:false,ws:false},optimizeDeps:{noDiscovery:true,include:[]}})
after(()=>vite.close())
const {places,layout,makePoints}=await vite.ssrLoadModule('/src/hub/waypoints.ts')
const {flightCam}=await vite.ssrLoadModule('/src/hub/flight-cam.ts')
const {beacons}=await vite.ssrLoadModule('/src/hub/beacons.ts')
const {sections,messages}=await vite.ssrLoadModule('/src/content/index.ts')
const eye=new Vector3(0,21.5,33.5),at=new Vector3(0,2.3,-1.2)
const camera=new PerspectiveCamera(52,16/9,.075,149)
const pts=makePoints()
function pointCamera(yaw,pitch,zoom,x,y){
  const orbit=new Spherical().setFromVector3(eye.clone().sub(at))
  orbit.theta+=yaw;orbit.phi+=pitch;orbit.radius*=zoom
  camera.position.setFromSpherical(orbit).add(at)
  camera.position.x+=x;camera.position.y+=y
  camera.lookAt(at);camera.updateMatrixWorld()
  layout(camera,pts)
}
test('the eight locked signs stay clear of each other and all destination centres',()=>{
  assert.deepEqual(Object.keys(places),sections)
  assert.deepEqual(Object.values(messages.zh.nav),['关于我','科研','竞赛项目','获奖情况','实习经历','关于音乐','关于篮球','简历'])
  assert.deepEqual(Object.values(messages.en.nav),['ABOUT ME','RESEARCH','PROJECTS','HONORS','EXPERIENCE','MUSIC','BASKETBALL','RESUME'])
  let count=0
  for(let i=-49;i<=49;i++)for(const pitch of [-.028,-.005,.018])for(const zoom of [.90,.95,1])
    for(const x of [-1.4,0,1.4])for(const y of [-.7,0,.7]){
      pointCamera(i/100,pitch,zoom,x,y);count++
      for(const id of sections){
        const p=pts[id].pin
        assert.ok(p.x>=110&&p.x<=1810&&p.y>=120&&p.y<=940)
        for(const other of sections){
          const {pin,hit,tip}=pts[other]
          if(id!==other)assert.ok(Math.abs(pin.x-p.x)>201||Math.abs(pin.y-p.y)>67,id+' vs '+other)
          assert.ok(Math.abs(hit.x-p.x)>106||Math.abs(hit.y-p.y)>35,id+' obscures '+other)
          assert.ok(Math.abs(tip.x-p.x)>104||Math.abs(tip.y-p.y)>34,id+' covers marker '+other)
        }
      }
    }
  assert.equal(count,8019)
})

test('the centre ring sits on the court behind the player and keeps its hit area',()=>{
  const guides=beacons(new Scene())
  guides.group.visible=true
  pointCamera(0,0,1,0,0)
  guides.step(camera,0,1/60)
  const ring=guides.group.getObjectByName('Beacon / about')
  assert.ok(ring.material.depthTest)
  assert.equal(ring.material.depthWrite,false)
  assert.equal(ring.scale.x,places.about.radius)
  const centre=ring.position.clone().project(camera)
  assert.equal(guides.pick(camera,(centre.x+1)/2,(1-centre.y)/2),'about')
})

test('each 1.5s flight lands at the left visual centre and can be reversed mid-air',()=>{
  const flight=flightCam(),look=at.clone()
  function frame(){
    camera.position.copy(eye);camera.fov=52;camera.filmOffset=0
    flight.apply(camera,look.copy(at),1/120)
    camera.updateProjectionMatrix();camera.lookAt(look);camera.updateMatrixWorld()
  }
  flight.enable(true)
  for(const id of sections){
    for(const n of [62,181]){
      flight.enter(id)
      for(let j=0;j<n;j++)frame()
      if(n>180){
        assert.equal(flight.amount,1)
        const p=look.clone().project(camera)
        assert.ok(Math.abs(p.x+.42)<1e-6&&Math.abs(p.y)<1e-6)
      }
      flight.leave()
      for(let j=0;j<163;j++)frame()
      assert.equal(flight.id,null)
      assert.ok(camera.position.distanceTo(eye)<1e-6)
      assert.equal(camera.filmOffset,0)
    }
  }
})
