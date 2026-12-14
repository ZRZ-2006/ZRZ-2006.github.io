import * as T from 'three'
import {atlas,clover,label,plane,printed,random,Structure,type P} from './build'
import {language} from '../i18n'

// The front of the cabinet is local +Z. The hinge and every attached
// fitting share a single pivot so they also advance together in the mirror.
export function buildLocker(scene:T.Scene){
  const frame=new T.Group(),hinge=new T.Group(),interior=new T.Group()
  frame.position.set(-12.6,0,8.92);frame.rotation.y=Math.PI
  frame.name='Home locker • 0';scene.add(frame)
  frame.add(hinge,interior);hinge.position.set(.766,0,.419)
  const gold=0xe6bf71,green=0x004728
  const wood=atlas(768,1536,g=>{
    const r=random(54)
    const light=g.createLinearGradient(0,0,0,1536)
    light.addColorStop(0,'#9a552b');light.addColorStop(.17,'#cd9452');light.addColorStop(1,'#64321b')
    g.fillStyle=light;g.fillRect(0,0,768,1536)
    for(let i=0;i<1300;i++){
      const x=r()*768,y=r()*2300-950
      g.strokeStyle=i%3?'#35130530':'#ffe5ac45';g.lineWidth=r()*2
      g.beginPath();g.moveTo(x,y)
      g.bezierCurveTo(x+12,y+500,x-18,y+680,x,y+r()*1300);g.stroke()
    }
    for(let j=1;j<8;j++){g.fillStyle='#44190069';g.fillRect(j*96,0,3,1536)}
  })
  const bars=new Structure(),door=new Structure(),casing=new Structure()
  // Mitred trim, brass rails and fine reveals around an open carcass.
  function inset(b:Structure,x:number,y:number,w:number,h:number,z:number,r:number,color:number){
    b.path([[x-w,y-h,z],[x+w,y-h,z],[x+w,y+h,z],[x-w,y+h,z],[x-w,y-h,z]],r,color,1.34,12)
  }
  for(const s of [-1,1]){
    plane(frame,.845,2.42,[.847*s,1.21,0],printed(wood,.77),Math.PI/2)
    plane(frame,.824,2.245,[.766*s,1.21,0],printed(wood,.55),Math.PI/2)
    casing.quad([s*.767,0,.413],[s*.847,0,.413],[s*.847,2.42,.413],[s*.767,2.42,.413],0x744628)
    const h=1.21+s*1.164
    plane(frame,1.69,.84,[0,h+s*.045,0],printed(wood),0,Math.PI/2)
    plane(frame,1.60,.84,[0,h-s*.046,0],printed(wood,.7),0,Math.PI/2)
    casing.quad([-.84,h-.048,.414],[.84,h-.048,.414],[.84,h+.048,.414],[-.84,h+.048,.414],0x704025)
  }
  inset(casing,0,1.21,.813,1.17,.424,.017,gold)
  plane(frame,1.695,2.42,[0,1.21,-.412],printed(wood,.46))
  const face=atlas(1024,1536,g=>{
    const gradient=g.createLinearGradient(0,0,956,1290)
    gradient.addColorStop(0,'#12754c');gradient.addColorStop(.47,'#005333');gradient.addColorStop(1,'#002d1a')
    g.fillStyle=gradient;g.fillRect(0,0,1024,1536)
    for(let i=0;i<1024;i+=14){g.fillStyle='#03281633';g.fillRect(i,0,5,1536)}
    g.strokeStyle='#e4c078';g.lineWidth=12;g.strokeRect(33,36,958,1464)
    g.lineWidth=3;g.strokeRect(53,55,918,1426)
    label(g,'RAZER',512,246,175,'#fff1c9')
    label(g,'0',512,774,758,'#f3d180')
    for(const x of [199,825])clover(g,x,221,54,'#dcb976')
    for(let k=0;k<5;k++){
      g.fillStyle='#2b9666';g.fillRect(213,1224+40*k,598,22)
      g.fillStyle='#052718';g.fillRect(213,1220+40*k,598,22)
    }
  })
  plane(frame,1.51,2.21,[0,1.21,-.424],printed(face),Math.PI)
  const front=plane(hinge,1.51,2.212,[-.763,1.21,.036],printed(face,1.13))
  plane(hinge,1.51,2.212,[-.763,1.21,-.029],printed(wood))
  inset(door,-.763,1.21,.751,1.1,.006,.035,green)
  inset(door,-.763,1.21,.715,1.05,-.037,.014,gold)
  door.rod([-1.37,.998,.136],[-1.37,1.422,.136],.027,gold,1.45,18)
  for(const y of [.998,1.422]){
    door.rod([-1.37,y,.027],[-1.37,y,.136],.032,gold,1,16)
    door.rod([-1.37,y,.035],[-1.37,y,.06],.052,gold,1.3,22)
  }
  for(const y of [.32,1.21,2.1])casing.rod([.766,y-.088,.438],[.766,y+.088,.438],.03,gold,1.44,18)
  casing.mesh(frame,'Oiled walnut • brass inlay')
  door.mesh(hinge,'Joinery • pull')
  bars.rod([-.76,2.189,0],[.76,2.189,0],.026,gold,1.4,12)
  bars.rod([-.68,2.284,.318],[.68,2.284,.318],.019,0xffeab4,2.6)
  const hook:P[]=Array.from({length:22},(_,i)=>{
    const a=-.33+i*.20
    return [.067*Math.cos(a),2.132+.066*Math.sin(a),.015] as P
  })
  bars.path([...hook,[0,2.01,.015]],.012,0xf6e7ab,1.21,9)
  bars.path([[-.51,1.83,.012],[0,2.01,.012],[.51,1.83,.012],[-.51,1.83,.012]],.026,0xc8955a,1.09,10)
  bars.mesh(interior,'Brass hanger')
  // Draped mesh with sewn piping and a curved collar. The side seams
  // narrow below the armholes, and every vertex follows the same folds.
  const twill=atlas(1024,1350,g=>{
    g.fillStyle='#fff7e7';g.fillRect(0,0,1024,1350)
    for(let y=0;y<1350;y+=9)for(let x=y%2*3;x<1024;x+=8){
      g.fillStyle='#ddd6be';g.fillRect(x,y,2,3)
    }
    for(const d of [0,1]){
      g.strokeStyle=d?'#ede5c2':'#00753a';g.lineWidth=d?5:39
      g.strokeRect(18,18,988,1314)
      g.beginPath();g.moveTo(277,0);g.quadraticCurveTo(512,298,747,0);g.stroke()
    }
    label(g,'R A Z E R',512,353,157,'#006330',753)
    label(g,'0',512,855,693,'#006b36')
    clover(g,512,201,36,'#006535')
    const shade=g.createLinearGradient(0,0,1024,52)
    for(let i=0;i<=48;i++)shade.addColorStop(i/48,'rgba(49,39,16,'+(.095+.066*Math.sin(i*.93)+.027*Math.cos(i*2.26))+')')
    g.fillStyle=shade;g.fillRect(0,0,1024,1350)
    g.fillStyle='#113726';g.fillRect(726,1186,186,80)
    label(g,'BOSTON',819,1228,48,'#f8d892')
  })
  const cloth=new T.PlaneGeometry(1,1,80,95),xyz=cloth.attributes.position!
  for(let i=0;i<xyz.count;i++){
    const u=xyz.getX(i)*2,t=.5-xyz.getY(i),a=Math.abs(u)
    const x=u*(.471+.053*t-.045*Math.sin(Math.PI*t)+.079*Math.exp(-((t-.36)**2)/.009)-.073*Math.exp(-((t-.1)**2)/.018))
    const neck=Math.max(0,1-(u/.56)**2)
    xyz.setXYZ(i,x,1.962-1.49*t-(.188*neck+.095*a)*(1-t)**9+.015*Math.sin(u*5)*t,
      .149-.076*a*a+(.028*Math.sin(u*7*Math.PI+t)+.012*Math.cos(17*u-t))*(.29+.74*t))
  }
  cloth.computeVertexNormals()
  const jersey=new T.Mesh(cloth,new T.MeshStandardMaterial({
    map:twill,side:T.DoubleSide,roughness:.92,emissiveMap:twill,emissive:0xfff5de,emissiveIntensity:.48
  }))
  jersey.name='RAZER • Home jersey';interior.add(jersey)
  const boardMap=atlas(950,1260,()=>{})
  const board=plane(hinge,1.195,1.63,[-.76,1.20,-.047],printed(boardMap),Math.PI)
  board.name='Résumé • clipboard'
  language.subscribe((_,c)=>{
    const g=boardMap.image.getContext('2d') as CanvasRenderingContext2D
    g.fillStyle='#152822';g.fillRect(0,0,950,1260)
    g.fillStyle='#fff6d7';g.fillRect(32,36,886,1188)
    g.fillStyle='#d39f4b';g.fillRect(258,0,434,90)
    label(g,'RAZER   #0',475,220,145,'#025331',740)
    g.strokeStyle='#035433';g.lineWidth=9
    g.strokeRect(94,389,760,583)
    g.strokeRect(355,388,240,253)
    g.beginPath();g.arc(475,638,119,0,Math.PI*2);g.stroke()
    g.beginPath();g.arc(475,443,331,0,Math.PI);g.stroke()
    for(const [x,y,s] of [[211,571,'×'],[755,645,'×'],[658,859,'○'],[412,786,'×'],[229,876,'○'],[467,471,'○']] as const){
      label(g,s,x,y,93,s==='×'?'#bd823e':'#006b39')
    }
    g.save();g.setLineDash([13,12]);g.beginPath();g.moveTo(265,858)
    g.quadraticCurveTo(173,721,470,536);g.stroke();g.restore()
    label(g,c.resume.preview+'   ↗',475,1117,86,'#055831',721)
    boardMap.needsUpdate=true
  })
  let open=false,amount=0
  const ray=new T.Raycaster(),pointer=new T.Vector2()
  function pick(camera:T.Camera,x:number,y:number){
    pointer.set(x*2-1,1-y*2)
    ray.setFromCamera(pointer,camera)
    const hit=ray.intersectObjects([front,board,jersey],false)[0]?.object
    if(!hit)return null
    return amount>.89&&hit===board?'preview':'door'
  }
  function update(dt:number){
    const sign=open?1:-1
    amount=T.MathUtils.clamp(amount+sign*dt/.92,0,1)
    hinge.rotation.y=2.31*amount*amount*(3-2*amount)
    interior.visible=amount>0
    hinge.updateMatrixWorld()
  }
  update(0)
  return {pick,update,hinge,board,front,jersey,set(value:boolean){open=value},get open(){return open},get amount(){return amount}}
}
