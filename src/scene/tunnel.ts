import * as T from 'three'
import {entry,start,TAU,Structure,plane,printed,atlas,label,clover,random,type P,v} from './build'
import {content} from '../content'
import godrays from '../shaders/godrays.frag?raw'

function shaft(parent:T.Object3D,clock:T.IUniform<number>,a:P,b:P,r:number,power:number,gold:boolean){
  // World-space envelope aligned to the fixture axis. Integrate along the view
  // ray within it in godrays.frag, so parallax works from either end of the hall.
  const axis=v(b).sub(v(a)),distance=axis.length()
  const envelope=new T.BufferGeometry()
  const points:number[]=[],indices:number[]=[]
  for(let j=0;j<=32;j++){
    const t=j*TAU/32
    for(const end of [0,1]) {
      const R=end?r:.092
      points.push(R*Math.cos(t),R*Math.sin(t),distance*end)
    }
    if(j){const i=j*2;indices.push(i-2,i,i+1,i-2,i+1,i-1)}
  }
  envelope.setAttribute('position',new T.Float32BufferAttribute(points,3))
  envelope.setIndex(indices)
  const mat=new T.ShaderMaterial({uniforms:{clock,source:{value:v(a)},axis:{value:axis.normalize()},
    lengthM:{value:distance},radius:{value:r},gain:{value:power},
    tint:{value:new T.Color(gold?0xffd88a:0xc1ffea)}},
    transparent:true,blending:T.AdditiveBlending,depthWrite:false,side:T.FrontSide,
    vertexShader:`varying vec3 world;void main(){world=(modelMatrix*vec4(position,1.)).xyz;
    gl_Position=projectionMatrix*viewMatrix*vec4(world,1.);}`,fragmentShader:godrays})
  const mesh=new T.Mesh(envelope,mat)
  mesh.position.set(...a);mesh.quaternion.setFromUnitVectors(new T.Vector3(0,0,1),axis)
  mesh.name='Volumetric spot'
  parent.add(mesh)
}
function dust(scene:T.Scene,clock:T.IUniform<number>) {
  const rng=random(218)
  const positions:number[]=[],seeds:number[]=[]
  for(let i=0;i<1490;i++){
    positions.push(start+1+rng()*33,.2+rng()*3.1,(rng()-.5)*4.42)
    seeds.push(rng())
  }
  const geo=new T.BufferGeometry()
  geo.setAttribute('position',new T.Float32BufferAttribute(positions,3))
  geo.setAttribute('seed',new T.Float32BufferAttribute(seeds,1))
  const material=new T.ShaderMaterial({uniforms:{clock},transparent:true,blending:T.AdditiveBlending,depthWrite:false,
    vertexShader:`uniform float clock;attribute float seed;varying float strength;
      void main(){
        vec3 p=position+vec3(.15*sin(clock*.43+seed*52.),.16*cos(clock*.66+seed*35.),.14*sin(clock*.39+seed*118.));
        vec4 e=modelViewMatrix*vec4(p,1.);
        gl_Position=projectionMatrix*e;
        gl_PointSize=clamp((4.+seed*14.)/gl_Position.w,1.,11.);
        strength=(.14+.7*pow(seed,3.))*(1.-smoothstep(7.,20.,-e.z))*(.58+.42*sin(clock*2.+seed*207.));
      }`,
    fragmentShader:`varying float strength;
      void main(){gl_FragColor=vec4(1.6,1.4,.77,strength*(1.-smoothstep(.08,.51,length(gl_PointCoord-.5))));}`})
  scene.add(new T.Points(geo,material))
}
function flashes(scene:T.Scene,clock:T.IUniform<number>){
  const rng=random(77),points:number[]=[]
  for(let i=0;i<148;i++){
    const a=rng()*TAU,r=3+rng()*15
    points.push((19+r)*Math.sin(a),1.95+r*.56,(12+r)*Math.cos(a))
  }
  const geo=new T.BufferGeometry()
  geo.setAttribute('position',new T.Float32BufferAttribute(points,3))
  scene.add(new T.Points(geo,new T.ShaderMaterial({uniforms:{clock},transparent:true,depthWrite:false,blending:T.AdditiveBlending,
    vertexShader:`uniform float clock;varying float flash;
    void main(){
      float seed=fract(sin(position.x*39.)*315.5);
      float x=fract(clock*(.16+seed*.066)+position.y*35.);
      flash=1.-smoothstep(.001,.021,x);
      gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);
      gl_PointSize=clamp(2200./gl_Position.w,18.,154.)*flash;
    }`,
    fragmentShader:`varying float flash;
    void main(){
      vec2 uv=abs(gl_PointCoord-.5);
      float beam=exp(-min(uv.x,uv.y)*135.)*exp(-length(uv)*7.);
      gl_FragColor=vec4(.8,1.,1.,1.)*flash*(beam*7.+9.*exp(-length(uv)*23.));
    }`})))
}
export async function tunnel(scene:T.Scene,clock:T.IUniform<number>){
  const hall=new T.Group();hall.name='Players tunnel';scene.add(hall)
  hall.renderOrder=-2
  const hardware=new Structure(),wall=new Structure(),strip=new Structure()
  const edge=2.35,h=3.6,len=entry-start
  const images=await Promise.all(content.basketball.gallery.map(path=>new T.TextureLoader().loadAsync(path)))
  images.forEach(t=>{t.colorSpace=T.SRGBColorSpace;t.anisotropy=12})
  const top=new T.MeshStandardMaterial({color:0x1c3730,roughness:.65,side:T.DoubleSide})
  plane(hall,len,edge*2,[start+len/2,h,0],top,0,Math.PI/2)
  const runway=new T.ShaderMaterial({uniforms:{advance:{value:start}},side:T.DoubleSide,
    vertexShader:`varying vec3 p;void main(){p=(modelMatrix*vec4(position,1.)).xyz;
    gl_Position=projectionMatrix*viewMatrix*vec4(p,1.);}`,
    fragmentShader:`varying vec3 p;uniform float advance;
    void main(){
      float d=abs(p.z),k=1.-smoothstep(2.,12.,p.x-advance);
      float glow=pow(abs(cos((p.x+44.3)*1.122)),4.);
      vec3 c=mix(vec3(.018,.052,.045),vec3(.038,.096,.071),step(1.65,d));
      c+=vec3(.025,.061,.048)*(glow*k+.22);
      c+=vec3(.14,.36,.23)*pow(d/2.37,10.);
      if(abs(d-1.6)<.026||abs(d-1.68)<.012)c=vec3(.77,.56,.21);
      c+=smoothstep(-21.,-16.2,p.x)*vec3(.28,.41,.28);
      gl_FragColor=vec4(c,1.);
    }`})
  plane(hall,-16.32-start,edge*2,[(start-16.32)/2,.003,0],runway,0,-Math.PI/2)
  wall.quad([start,0,-edge],[start,0,edge],[start,h,edge],[start,h,-edge],0x194236)
  const lights:T.MeshBasicMaterial[]=[]
  for(let i=0;i<10;i++){
    const x=start+2.2+i*2.8
    const light=new T.MeshBasicMaterial({color:0xffffff,side:T.DoubleSide})
    lights.push(light)
    for(const z of [-1.15,0,1.15]){
      plane(hall,1.44,z===0?.36:.118,[x,h-.09,z],light,0,Math.PI/2)
      for(const sd of [-1,1])hardware.rod([x-.76,h-.08,z+sd*.2],[x+.76,h-.08,z+sd*.2],.032,0x405451)
    }
    for(const side of [-1,1]){
      const z=side*edge
      wall.quad([x-2.21,0,z],[x+.63,0,z],[x+.63,h,z],[x-2.21,h,z],i%2?0x114834:0x153f32)
      for(const y of [.15,.78,2.98,3.44])hardware.rod([x-2.21,y,z*.991],[x+.63,y,z*.991],.021,y>2?0xc6ae76:0x78c090,1.3)
      hardware.rod([x+.66,0,z],[x+.66,h,z],.105,0x3b6155)
      strip.rod([x+.66,.19,z*.96],[x+.66,3.24,z*.96],.026,0x75ffb0,3.4)
      if((i+(side>0?1:0))%2===1){
        const art=images[(i+1)%4]!
        const height=1.99,w=height*art.image.width/art.image.height
        const mid=x-.59
        const yaw=side===1?Math.PI:0
        plane(hall,w+.098,height+.098,[mid,1.864,z*.976],new T.MeshBasicMaterial({color:0xe3b96a}),yaw)
        plane(hall,w,height,[mid,1.864,z*.971],printed(art,1.08),yaw)
      }
    }
  }
  for(const side of [-1,1]){
    const z=side*edge
    for(const y of [.1,3.29])strip.rod([start,y,z*.93],[entry,y,z*.93],.029,0x4bffa4,3.2)
    hardware.rod([entry,.04,z],[entry,3.83,z],.182,0x1a563e)
    strip.rod([entry+.16,0,z],[entry+.16,3.67,z],.057,0xffe5ab,3.4)
    shaft(hall,clock,[entry+.11,3.5,side*1.76],[entry-3.7,.12,side*.58],1.14,.62,false)
    shaft(hall,clock,[entry+.1,3.51,side*1.2],[entry-6.5,.1,-side*.83],1.39,.22,true)
  }
  wall.quad([entry,3.55,-2.64],[entry,3.55,2.64],[entry,5.48,2.64],[entry,5.48,-2.64],0x214d39)
  const plaque=atlas(1200,316,g=>{
    g.fillStyle='#00472b';g.fillRect(0,0,1200,316)
    g.strokeStyle='#dcb766';g.lineWidth=16;g.strokeRect(9,9,1182,298)
    clover(g,156,160,103,'#fbe6a7')
    label(g,'PLAYER TUNNEL',722,121,135,'#fffbeb',850)
    label(g,'H U S T    /    S H A N G H A I    /    B A A I',731,235,44,'#6dffad',799)
  })
  plane(hall,4.95,1.36,[entry+.1,4.35,0],printed(plaque,1.34),Math.PI/2)
  // Ribbed canopy between the aisle edges, with luminous reveal trims.
  const end=entry-8.3
  for(const side of [-1,1]){
    const z=side*2.59
    hardware.quad([end,.02,z],[entry,.02,z],[entry,4.93,z],[end,4.93,z],0x065033)
    for(const y of [1.16,2.83,4.54,4.9])hardware.rod([end,y,z],[entry,y,z],.049,0xe7bc72,1.7)
    for(let i=0;i<9;i++){
      const x=entry-.08-i*.95
      hardware.rod([x,.2,z],[x,4.93,z],.065,0x2f8b5e)
      hardware.rod([x,2.86,z],[x-.88,4.51,z],.04,0xecc267)
    }
  }
  hardware.quad([end,4.91,-2.6],[entry,4.91,-2.6],[entry,4.91,2.6],[end,4.91,2.6],0x117747)
  for(let i=0;i<=16;i++){
    const x=entry-.06-i*.51
    hardware.rod([x,4.96,-2.58],[x,4.96,2.58],.046,0x5bad81)
  }
  const mark=atlas(768,768,g=>{
    g.fillStyle='#005133';g.fillRect(0,0,768,768)
    g.lineWidth=22;g.strokeStyle='#e9c771';g.beginPath();g.arc(384,384,320,0,TAU);g.stroke()
    clover(g,384,370,263,'#ffedc5')
  })
  plane(hall,4.1,4.1,[entry-3.96,5.023,0],printed(mark),Math.PI/2,-Math.PI/2)
  for(const member of content.roster.filter(m=>m.star)){
    const x=start+member.offset,z=member.side*.89
    shaft(hall,clock,[x,3.46,z],[x,.01,z*.91],1.03,.35,true)
    plane(hall,.48,.48,[x,3.46,z],new T.MeshBasicMaterial({color:new T.Color(7,4,1)}),0,Math.PI/2)
    const spot=new T.SpotLight(0xffdd97,14,5,.58,.65,1.65)
    spot.position.set(x,3.42,z)
    spot.target.position.set(x,0,z)
    hall.add(spot,spot.target)
  }
  hardware.mesh(hall,'Tunnel frames')
  wall.mesh(hall,'Wall panels')
  strip.mesh(hall,'Guide lights')
  dust(scene,clock);flashes(scene,clock)
  return function follow(x:number) {
    runway.uniforms.advance!.value=x
    lights.forEach((l,i)=>{
      const power=.26+4*T.MathUtils.smoothstep(x,start+i*2.8-5,start+i*2.8-.25)
      l.color.setRGB(power*.87,power,power*.93)
    })
  }
}
