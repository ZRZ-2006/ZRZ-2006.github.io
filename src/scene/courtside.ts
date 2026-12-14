import * as T from 'three'
import {buildLocker} from './locker'
import {TAU,Structure,atlas,clover,label,plane,printed,rounded,trim,type P} from './build'

function goal(parent:T.Scene,side:number) {
  const root=new T.Group()
  parent.add(root)
  root.name=side<0?'Visitor basket':'Home basket'
  root.position.x=12.75*side
  if(side<0)root.rotation.y=Math.PI
  const rim=new Structure()
  const steel=0x596c6a, paint=0xfffbec,green=0x005736
  // A diagonal stanchion keeps the baseline lane clear of the player's path.
  const offset=side===1?0:2.59
  const base=rounded(.96,.46,.165).map(([x,y,z]):P=>[x+3.05,y,z+offset])
  trim(rim,base,0,.47,0x052920)
  trim(rim,base,.47,.55,0xc9a65e)
  for(const [x,,z] of base.filter((_,i)=>i%11===0))
    rim.rod([x,.55,z],[3.29,1.14,offset],.077,steel)
  for(const s of [-1,1]){
    const a:P=[3.42,.38,offset+s*.265],b:P=[2.71,2.76,offset*.83+s*.255]
    rim.rod(a,b,.129,0xd9e4d8,1,12,.09)
    rim.rod([2.35,.23,offset+s*.265],b,.08,steel)
    rim.rod(b,[.48,3.74,s*.66],.064,steel)
    rim.rod(b,[.48,3.09,s*.66],.066,0xcbd5c5)
    rim.rod([.48,3.74,s*.66],[.48,3.09,s*.66],.045,steel)
    rim.rod([.48,3.7,s*.61],[1.22,3.02,offset*.2],.048,steel)
  }
  const foam=rounded(.35,.48,.158).map(([x,y,z]):P=>[x+2.42,y,z+offset])
  trim(rim,foam,.02,1.9,green)
  for(const y of [.22,1.61])trim(rim,foam,y,y+.046,0xeac674)
  const pad=atlas(300,504,g=>{
    g.fillStyle='#006838';g.fillRect(0,0,300,504)
    clover(g,150,191,105,'#fffcdd');label(g,'BOSTON',150,365,72,'#fff7dd',281)
  })
  plane(root,.7,1.34,[2.06,.92,offset],printed(pad),-Math.PI/2)
  const glass=new T.MeshPhysicalMaterial({transparent:true,opacity:.23,color:0xafede7,roughness:.115,metalness:.16,side:T.DoubleSide,depthWrite:false})
  plane(root,1.83,1.075,[.387,3.435,0],glass,-Math.PI/2)
  for(const [y,w,h,r] of [[3.435,.914,.54,.022],[3.277,.298,.221,.021]] as const) {
    rim.path([[.368,y-h,-w],[.368,y+h,-w],[.368,y+h,w],[.368,y-h,w],[.368,y-h,-w]],r,paint,1.56)
  }
  for(const z of [-.9,.9])rim.rod([.386,2.9,z],[.386,3.14,z],.053,green)
  rim.rod([.381,2.91,-.9],[.381,2.91,.9],.058,green)
  rim.rod([.42,3.05,0],[.20,3.05,0],.06,0xe65014)
  rim.ring([0,3.05,0],.229,.021,0xff5511,1.56,56)
  for(let i=0;i<12;i++)for(const s of [-1,1]) {
    const pts=Array.from({length:10},(_,j):P=>{
      const r=.226-.083*Math.sin(j*.235)
      const a=TAU*(i+s*j*.5)/12
      return [r*Math.cos(a),3.047-.048*j,r*Math.sin(a)]
    })
    rim.path(pts,.0047,paint,1.74,5)
  }
  const clock=atlas(384,296,g=>{
    g.fillStyle='#101d18';g.fillRect(0,0,384,296)
    label(g,'12:00',192,61,102,'#ffe495',312)
    label(g,'24',192,202,174,'#ff5936')
  })
  for(const s of [-1,1])plane(root,.89,.68,[.461+s*.05,4.39,0],printed(clock,1.74),s*Math.PI/2)
  rim.rod([.46,3.73,0],[.46,4.31,0],.041,steel)
  rim.mesh(root,'Rim, net and hydraulic supports')
}
export function courtside(scene:T.Scene){
  for(const side of [-1,1])goal(scene,side)
  const metal=new Structure()
  const table=rounded(3.71,.46,.17).map(([x,y,z]):P=>[x+2.2,y,z+8.92])
  trim(metal,table,.01,.91,0x123631)
  for(const y of [.08,.89])trim(metal,table,y,y+.045,0xe4b963,1.3)
  metal.quad([-1.48,.96,8.47],[5.89,.96,8.47],[5.89,.96,9.37],[-1.48,.96,9.37],0x25453a)
  const graphic=atlas(1792,185,g=>{
    g.fillStyle='#053e25';g.fillRect(0,0,1792,185)
    label(g,'TD GARDEN     /     BOSTON CELTICS     /     RAZER #0',896,99,104,'#f9f5da',1540)
    for(const x of [85,1708])clover(g,x,90,63,'#e4c688')
  })
  for(const side of [-1,1])plane(scene,7.04,.725,[2.2,.497,8.92+side*.47],printed(graphic,1.24),side>0?0:Math.PI)
  for(let j=0;j<5;j++){
    const x=-.34+1.27*j
    metal.rod([x,.95,9.03],[x,1.19,9.03],.038,0x102c24)
    metal.quad([x-.25,1.06,8.95],[x+.25,1.06,8.95],[x+.25,1.38,9.01],[x-.25,1.38,9.01],0x132521)
  }
  metal.mesh(scene,'Scorers table')
  const fan=atlas(1280,340,g=>{
    g.fillStyle='#005031';g.fillRect(0,0,1280,340)
    g.strokeStyle='#e4bb65';g.lineWidth=16;g.strokeRect(10,10,1260,320)
    label(g,'BLEED GREEN',637,126,178,'#fff7dc',1180)
    label(g,'T A T U M    # 0      /      B A N N E R    1 8',637,263,58,'#a8ffc9',1160)
  })
  plane(scene,6.22,1.62,[-8.2,5.13,-14.76],printed(fan,1.24),0,.12)
  return buildLocker(scene)
}
