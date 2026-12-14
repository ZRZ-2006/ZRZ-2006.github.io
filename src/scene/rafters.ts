import * as T from 'three'
import {content,type Track} from '../content'
import {language} from '../i18n'
import {Structure,TAU,rounded,trim,atlas,clover,label,plane,printed,type P} from './build'
const gold=0xdeb460, frame=0x293f40, steel=0x6d8380
function lighting(scene:T.Scene){
  const bars=new Structure(),light=new Structure()
  for(let k=0;k<26;k++){
    const a=k*TAU/26
    const coord=(r:number,h:number,side=0):P=>[r*Math.cos(a)*1.2+side*Math.sin(a),h,r*Math.sin(a)-side*Math.cos(a)]
    const height=(r:number)=>26.1-.0057*r*r
    for(let j=0;j<15;j++) {
      const r=j*2+3,s=r+2,h=height(r),y=height(s)
      for(const sign of [-1,1]){
        bars.rod(coord(r,h,sign*.25),coord(s,y,sign*.25),.073,steel)
        bars.rod(coord(r,h,sign*.25),coord(r+1,(h+y)/2-.98),.046,0x91a294)
        bars.rod(coord(s,y,sign*.25),coord(r+1,(h+y)/2-.98),.046,0x7b9287)
      }
      bars.rod(coord(r,h-.98),coord(s,y-.98),.087,frame)
      bars.rod(coord(r,h,-.25),coord(r,h,.25),.05,0xb4c7bf)
    }
  }
  for(const r of [4,8,12,16,20,24,28,32]){
    const ring=(h:number)=>Array.from({length:105},(_,i):P=>[r*1.2*Math.cos(TAU*i/104),h,r*Math.sin(TAU*i/104)])
    const y=25-.0057*r*r
    bars.path(ring(y),.123,0x405c59)
    bars.path(ring(y-.58),.066,0x849989)
    if(r%8===0)light.path(ring(y-.65),.038,0xf7efdd,3.5)
    for(let j=0;j<104;j++){
      const p=TAU*j/104,q=TAU*(j+1)/104
      bars.rod([r*1.2*Math.cos(p),y,r*Math.sin(p)],[r*1.2*Math.cos(q),y-.58,r*Math.sin(q)],.041,0x607870)
    }
  }
  for(const r of [2,9,16,23,30,37]){
    const a=rounded(1.22*r,r,r-.1,22),b=rounded(1.22*(r+7),r+7,r+6.9,22)
    const h=(v:number)=>27.2-.0056*v*v
    for(let i=1;i<a.length;i++) {
      const p=(list:P[],k:number,y:number):P=>[list[k]![0],y,list[k]![2]]
      bars.quad(p(a,i-1,h(r)),p(a,i,h(r)),p(b,i,h(r+7)),p(b,i-1,h(r+7)),i%2?0x263f3d:0x1e3535)
    }
  }
  const wall=rounded(44,37.6,29,28)
  trim(bars,wall,2,24,0x2a5048)
  const gallery=rounded(42.1,35.4,31.3,28)
  const suites=new Structure()
  for(const h of [16.34,16.59,18.9,19.74]){
    trim(suites,gallery,h,h+.105,0xc6cdb6)
    suites.path(gallery.map(([x,,z])=>[x,h+.128,z]),.035,0xc6ffc9,2.4)
  }
  trim(suites,gallery,18.93,19.66,0x073425)
  for(let i=1;i<gallery.length;i++){
    const [x,,z]=gallery[i-1]!,[X,,Z]=gallery[i]!
    const n=Math.max(1,Math.round(Math.hypot(X-x,Z-z)/1.74))
    const at=(u:number,y:number):P=>[x+(X-x)*u/n,y,z+(Z-z)*u/n]
    for(let j=0;j<n;j++){
      suites.rod(at(j,16.3),at(j,19.74),.085,steel)
      const c=i%3===0?0x51746c:0x365755
      suites.quad(at(j,16.7),at(j+1,16.7),at(j+1,18.88),at(j,18.88),c,1)
      suites.quad(at(j+.08,18.52),at(j+.92,18.52),at(j+.92,18.63),at(j+.08,18.63),0xffe6b7,2.83)
      suites.rod(at(j,17.13),at(j+1,17.13),.054,0x0d3027)
    }
  }
  suites.mesh(scene,'Club level')
  for(const side of [-1,1]){
    for(const x of [-12.5,-6.5,0,6.5,12.5]){
      const z=side*8.9
      for(const h of [19.6,20.15])
        bars.rod([x-2.75,h,z],[x+2.75,h,z],.081,steel)
      for(const d of [-2.6,2.6])bars.rod([x+d,20.15,z],[x+d,24.2,z],.028,steel)
      for(let j=-3;j<=3;j++)for(const h of [19.68,20.12]){
        const c=x+j*.69
        const p:P=[c,h-.39,z-side*.36]
        bars.rod([c,h,z],p,.19,frame,1,12,.27)
        const top:P=[c,h-.43,z-side*.393]
        light.rod(p,top,.238,0xfff4d9,14,14,.01)
      }
    }
  }
  for(let k=0;k<36;k++){
    const t=TAU*k/36
    const x=Math.sin(t)*31,z=Math.cos(t)*24
    bars.rod([x,18,z],[x,22,z],.08,steel)
    for(let j=-2;j<=2;j++){
      const s=t+j*.014, p:P=[31*Math.sin(s),18,24*Math.cos(s)]
      bars.rod([p[0]*1.016,18.2,p[2]*1.016],p,.2,frame)
      light.rod(p,[p[0]*.997,17.91,p[2]*.997],.183,0xfff7d9,8,9,.016)
    }
  }
  const dome=bars.mesh(scene,'Dome • steel catwalks & trusses')
  dome.position.y=4.8
  dome.renderOrder=7
  light.mesh(scene,'Floodlights • continuous banks').position.y=4.8
}
function bannerArtwork(honor:boolean,year:number) {
  return atlas(512,800,g=>{
    const bg=honor?'#eac169':'#006a34',ink=honor?'#094229':'#fff3d9'
    const wash=g.createLinearGradient(0,0,520,750)
    wash.addColorStop(0,honor?'#ffe3a1':'#00894c');wash.addColorStop(.6,bg);wash.addColorStop(1,honor?'#d59d41':'#004e2c')
    g.fillStyle=wash;g.fillRect(0,0,512,800)
    g.strokeStyle=ink;g.lineWidth=8;g.strokeRect(18,16,476,768)
    g.lineWidth=2;g.strokeRect(32,31,448,737)
    for(let i=0;i<512;i+=4){g.fillStyle='#ffffff0a';g.fillRect(i,0,1,800)}
    if(honor){
      label(g,'★   RAZER   #0   ★',256,107,54,ink,400)
      clover(g,256,248,97,ink)
      label(g,'HALL OF',256,438,117,ink,404)
      label(g,'HONORS',256,566,126,ink,410)
      label(g,'7   A W A R D S',256,694,55,ink,397)
    }else{
      label(g,'BOSTON',256,112,76,ink,387)
      label(g,'CELTICS',256,216,119,ink,413)
      clover(g,256,380,104,ink)
      label(g,'CHAMPIONS',256,541,71,ink,401)
      label(g,String(year),256,674,152,ink,400)
    }
  })
}
function flags(scene:T.Scene,wires:Structure,clock:T.IUniform<number>){
  const all=new T.Group()
  all.name='Banners'
  scene.add(all)
  const years=content.basketball.championships
  const banners=[...years,0].map((year,i)=>{
    const personal=year===0
    const [x,y,z]:P=personal?[8.5,12.6,-10.2]:[-13.5+i*1.58,15.6,-15.5]
    const w=personal?2.84:1.32,h=personal?4.22:2.46,top=y+h/2
    for(const s of [-.45,.45])wires.rod([x+s*w,top,z],[x+s*w,28.7,z],.017,0xc1c9ad)
    wires.rod([x-w*.56,top,z],[x+w*.56,top,z],.04,gold)
    const cloth=new T.ShaderMaterial({
      side:T.DoubleSide,uniforms:{clock,art:{value:bannerArtwork(personal,year)},seed:{value:i*4.34},lit:{value:personal?1.32:1.04}},
      vertexShader:`uniform float clock,seed; varying float shade; varying vec2 st;
      void main(){
        st=uv;
        float flow=1.-uv.y;
        float fold=uv.x*16.+clock*1.6+uv.y*3.+seed;
        vec3 p=position;
        p.z+=flow*(.072*sin(fold)+.19*sin(clock*1.4+seed+flow*3.));
        p.x+=flow*flow*.054*sin(clock*1.8+seed);
        p.y+=.028*cos(fold)*flow;
        shade=1.+.103*cos(fold)+.05*sin(uv.x*41.-uv.y*5.);
        gl_Position=projectionMatrix*modelViewMatrix*vec4(p,1.);
      }`,
      fragmentShader:`uniform sampler2D art; uniform float lit; varying vec2 st;varying float shade;
      void main(){gl_FragColor=vec4(shade*lit*texture2D(art,vec2(gl_FrontFacing?st.x:1.-st.x,st.y)).rgb,1.);}`
    })
    const flag=plane(all,w,h,[x,y,z],cloth,0,0,28,20)
    flag.name=personal?'Personal honors':`Celtics ${year}`
    flag.userData={year,personal}
    return flag
  })
  return banners
}
export function rafters(scene:T.Scene,clock:T.IUniform<number>){
  lighting(scene)
  const metal=new Structure()
  const banners=flags(scene,metal,clock)
  const jumbo=new T.Group()
  jumbo.name='Jumbotron';jumbo.position.y=10.2
  scene.add(jumbo)
  const casing=new Structure()
  for(const [r,h,y,color,power] of [
    [2.63,2.78,0,0x132d26,1],[2.78,.17,1.38,gold,1.4],[2.85,.21,1.63,0x082c23,1],
    [2.89,.063,1.78,0xd1ffdc,3],[2.78,.13,-1.35,0x25ff89,2.8],
    [2.66,.26,-1.54,0x193328,1],[2.38,.1,-1.74,gold,2],[2.1,.17,-1.87,frame,1]
  ] as const){
    const path=rounded(r,r,.47)
    trim(casing,path,y-h/2,y+h/2,color,power)
    for(let i=1;i<path.length;i++){
      const [x,,z]=path[i-1]!,[X,,Z]=path[i]!
      casing.quad([x,y-h/2,z],[X,y-h/2,Z],[X,y-h/2-.124,Z],[x,y-h/2-.124,z],frame)
      casing.quad([x,y-h/2,z],[X,y-h/2,Z],[0,y-h/2,0],[0,y-h/2,0],0x10231f)
      casing.quad([x,y+h/2,z],[X,y+h/2,Z],[0,y+h/2,0],[0,y+h/2,0],0x284640)
    }
  }
  for(const x of [-1,1])for(const z of [-1,1]){
    metal.rod([x*1.99,11.97,z*1.99],[x*2.9,30,z*2.9],.047,steel)
    metal.rod([x*1.85,12,z*1.85],[x*1.6,30,z*1.6],.025,steel)
    casing.rod([x*2.5,-1.23,z*2.5],[x*2.5,1.28,z*2.5],.072,gold,2.8)
  }
  for(const r of [.8,1.77,1.99])casing.ring([0,-1.988,0],r,.035,r<1?gold:0x6bffbf,4)
  // Upper catwalk and radial service grille, visible from the high camera.
  for(const r of [1.1,1.67,2.13])casing.ring([0,1.87,0],r,.032,r===2.13?gold:steel,1.6)
  for(let i=0;i<20;i++){
    const a=TAU*i/20,s=Math.sin(a),c=Math.cos(a)
    casing.rod([s*1.12,1.87,c*1.12],[s*2.13,1.87,c*2.13],.029,steel)
  }
  const cover=atlas(384,384,g=>{g.fillStyle='#164a34';g.fillRect(0,0,384,384);clover(g,192,179,146,'#ebcb8c')})
  plane(jumbo,1.72,1.72,[0,1.855,0],printed(cover),0,-Math.PI/2)
  const graphic=atlas(1536,864,g=>{
    g.fillStyle='#03412f';g.fillRect(0,0,1536,864)
    g.strokeStyle='#0d6035';g.lineWidth=24
    for(let j=-820;j<1660;j+=74){g.beginPath();g.moveTo(j,900);g.lineTo(j+600,0);g.stroke()}
    for(const y of [24,696]){g.fillStyle='#edc270';g.fillRect(24,y,1488,10)}
    label(g,'B O S T O N    /    C E L T I C S',768,121,87,'#fff5d7',1330)
    label(g,'RAZER',614,434,424,'#fffbed',1060);label(g,'#0',1304,424,303,'#ffc763',336)
    for(let y=0;y<706;y+=6){g.fillStyle='#06181630';g.fillRect(0,y,1536,1)}
  })
  const first=content.music.tracks.find(t=>t.id===content.music.defaultTrack)!
  let track=first,last=''
  function record(next:Track=first){
    track=next
    const text='♫    '+language.text(track.title)+'   ·   '+language.text(content.music.artist)+'     /     MUSIC'
    if(text===last)return
    last=text
    const g=graphic.image.getContext('2d')!
    g.fillStyle='#09251e';g.fillRect(24,706,1488,140)
    label(g,text,768,783,83,'#75ffb4',1360)
    for(let y=708;y<846;y+=6){g.fillStyle='#06181630';g.fillRect(24,y,1488,1)}
    graphic.needsUpdate=true
  }
  language.subscribe(()=>record(track))
  for(let i=0;i<4;i++){
    const a=i*TAU/4
    plane(jumbo,4.39,2.49,[Math.sin(a)*2.644,0,Math.cos(a)*2.644],printed(graphic,1.59),a)
  }
  casing.mesh(jumbo,'Crown & underhung screen')
  metal.mesh(scene,'Suspension')
  const update=(t:number)=>{jumbo.rotation.y=.14*Math.sin(t*.45)}
  return {banners,update,record}
}
