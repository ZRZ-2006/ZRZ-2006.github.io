import {test,after} from 'node:test'
import assert from 'node:assert/strict'
import {createServer} from 'vite'
import {PerspectiveCamera} from 'three'

// Exercise the same analytical clock and GSAP camera path as the client.
const vite=await createServer({configFile:false,cacheDir:'.local/intro-tests',
  server:{middlewareMode:true,watch:null,hmr:false,ws:false},optimizeDeps:{noDiscovery:true,include:[]}})
after(()=>vite.close())
const {duration,shortDuration,sourceTime,sample,cues,originAt,speedAt,sceneTime,
  fistDelay,exitAt,centerAt,riseAt,line}=await vite.ssrLoadModule('/src/intro/tunnel-timeline.ts')
const {steadicam}=await vite.ssrLoadModule('/src/intro/steadicam-rig.ts')
const camera=new PerspectiveCamera(52,16/9,.075,149)
const near=(a,b,tol=1e-6)=>assert.ok(Math.abs(a-b)<tol,`${a} vs ${b}`)

test('intro timeline advances without reversing or losing the shot on revisit',()=>{
  for(const short of [false,true]){
    const end=short?shortDuration:duration
    let previous=-Infinity,x=-Infinity,flash=0
    for(let i=0;i<=Math.round(end*120);i++){
      const t=sourceTime(i/120,short),shot=sample(t)
      assert.ok(t>previous&&shot.x>=x-1e-7)
      if(short)assert.equal(shot.cue,undefined)
      previous=t;x=shot.x
      flash=Math.max(flash,shot.flash)
    }
    near(previous,duration);near(x,0)
    assert.ok(flash>.8)
  }
  assert.equal(sample(riseAt).subtitle,line)
  near(originAt(centerAt),0)
  assert.ok(sourceTime(0,true)<exitAt)
})

test('both close-ups use the integrated 0.28× simulation and meet the high five and fist cues',()=>{
  assert.deepEqual(cues.map(c=>c.side),[1,-1,1,-1,-1,1])
  assert.deepEqual(cues.filter(c=>c.star).map(c=>c.id),['george','tatum'])
  const dt=.0001
  for(let t=0;t<=duration;t+=1/120){
    near((sceneTime(t+dt)-sceneTime(t-dt))/(2*dt),speedAt(t))
  }
  for(const cue of cues){
    const shot=sample(cue.time)
    const frame=steadicam(camera,shot)
    assert.equal(shot.cue.id,cue.id)
    near(shot.x,cue.x)
    assert.equal(Math.sign(frame.eye.z),-cue.side)
    if(!cue.star)continue
    near(shot.speed,.28)
    near(frame.mm,68);near(shot.x-frame.eye.x,1.45,.0001)
    near(frame.roll*180/Math.PI,-cue.side*4.5)
    near(sceneTime(cue.time+fistDelay)-shot.sim,.5)
    near(sample(cue.time+fistDelay).handTime,0)
  }
})

test('the orbit is scrubbable and reaches the exact panorama lens',()=>{
  const end=steadicam(camera,sample(duration))
  const shot=steadicam(camera,sample(8.53))
  steadicam(camera,sample(2.17))
  const again=steadicam(camera,sample(8.53))
  assert.deepEqual(shot.eye.toArray(),again.eye.toArray())
  assert.ok(end.eye.distanceTo({x:0,y:21.5,z:33.5})<.0001)
  assert.ok(end.at.distanceTo({x:0,y:2.3,z:-1.2})<.0001)
  steadicam(camera,sample(duration))
  near(camera.fov,52,.0001)
})
