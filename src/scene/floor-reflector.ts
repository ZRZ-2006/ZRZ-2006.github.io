import * as T from 'three'
import { Reflector } from 'three/addons/objects/Reflector.js'
import {L,W,pad,atlas,label,clover,TAU} from './build'
import shader from '../shaders/parquet.frag?raw'
const width=L+pad*2, depth=W+pad*2
function paint(){
  return atlas(4096,Math.round(4096*depth/width),g=>{
    const sx=g.canvas.width/width, sy=g.canvas.height/depth
    const white='#fff9ec',green='#007737',gold='#d8b46b'
    g.setTransform(sx,0,0,sy,g.canvas.width/2,g.canvas.height/2)
    g.fillStyle='#005931'
    g.fillRect(-width/2,-depth/2,width,depth)
    g.clearRect(-L/2,-W/2,L,W)
    g.strokeStyle=gold;g.lineWidth=.056;g.strokeRect(-width/2+.12,-depth/2+.12,width-.24,depth-.24)
    g.lineWidth=.063;g.strokeStyle=white
    function line(x:number,y:number,X:number,Y:number){
      g.beginPath();g.moveTo(x,y);g.lineTo(X,Y);g.stroke()
    }
    function arc(x:number,y:number,r:number,a=0,b=TAU){
      g.beginPath();g.arc(x,y,r,a,b);g.stroke()
    }
    for(let i=0;i<2;i++){
      g.save()
      g.rotate(Math.PI*i)
      const edge=L/2,basket=edge-1.575,ft=edge-5.79,a=Math.asin(6.71/7.24)
      g.fillStyle=green;g.fillRect(ft,-2.44,5.79,4.88)
      g.strokeRect(ft,-2.44,5.79,4.88)
      arc(ft,0,1.83,Math.PI/2,1.5*Math.PI)
      g.setLineDash([.34,.22]);arc(ft,0,1.83,-Math.PI/2,Math.PI/2);g.setLineDash([])
      arc(basket,0,1.22,Math.PI/2,1.5*Math.PI);arc(basket,0,7.24,Math.PI-a,Math.PI+a)
      for(const side of [1,-1]){
        line(edge,side*6.71,basket-7.24*Math.cos(a),side*6.71)
        line(basket,side*1.22,basket+.38,side*1.22)
        for(const k of [1.24,2.15,3.08,4])line(ft+k,side*2.44,ft+k,side*2.65)
        line(5.5,side*W/2,5.5,side*(W/2-.94))
      }
      g.save();g.translate(edge+1,0);g.rotate(-Math.PI/2)
      label(g,'B O S T O N   C E L T I C S',0,0,1.04,white,12.6)
      g.restore()
      for(const x of [-12.65,12.65])clover(g,x,-8.61,.64,white)
      g.restore()
    }
    g.strokeRect(-L/2,-W/2,L,W);line(0,-W/2,0,W/2)
    const disc=(r:number,c:string)=>{g.fillStyle=c;g.beginPath();g.arc(0,0,r,0,TAU);g.fill()}
    disc(1.92,gold);disc(1.86,white);disc(1.8,'#005f36');disc(1.39,gold);disc(1.34,white)
    clover(g,0,0,1.31,green)
    for(const [row,s] of ['BOSTON','CELTICS'].entries()){
      const sign=row?-1:1
      Array.from(s).forEach((letter,j)=>{
        g.save();g.rotate(sign*(j-(s.length-1)/2)*.264)
        label(g,letter,0,-1.589*sign,.31,white);g.restore()
      })
    }
    for(const side of [-1,1])label(g,'★',side*1.59,0,.25,gold)
    label(g,'B O S T O N     ·     R A Z E R    # 0',0,-8.62,1,white,16)
    label(g,'H U S T     ·     I N F O S E C     ·     A I   S A F E T Y',0,8.57,.71,white,17)
  })
}
export async function floorReflector(parent:T.Scene) {
  const load=async(name:string)=>{
    const t=await new T.TextureLoader().loadAsync('/textures/maple-'+name)
    t.wrapS=t.wrapT=T.RepeatWrapping;t.anisotropy=16
    if(name.startsWith('albedo'))t.colorSpace=T.SRGBColorSpace
    if(t.image.width!==4096||t.image.height!==4096)throw Error('Expected 4K maple')
    return t
  }
  const [albedo,normalMap,roughness]=await Promise.all(['albedo.webp','normal.webp','roughness.png'].map(load))
  const mirror=new Reflector(new T.PlaneGeometry(width,depth),{
    clipBias:.00005,textureWidth:3840,textureHeight:2160,multisample:0,
    shader:{name:'Lacquered maple',uniforms:{tDiffuse:{value:null},color:{value:null},textureMatrix:{value:null}},
      vertexShader:`uniform mat4 textureMatrix;
        varying vec4 vReflect; varying vec2 vUv; varying vec3 vWorld;
        void main(){
          vWorld=(modelMatrix*vec4(position,1.)).xyz;
          vReflect=textureMatrix*vec4(position,1.);
          vUv=uv;
          gl_Position=projectionMatrix*viewMatrix*vec4(vWorld,1.);
        }`,fragmentShader:shader}
  })
  mirror.name='Boston • 4K parquet'
  mirror.renderOrder=6
  const rt=mirror.getRenderTarget()
  const mirrorToWorld=new T.Matrix4()
  rt.depthTexture=new T.DepthTexture(rt.width,rt.height,T.UnsignedIntType)
  // Project the four edges into homogeneous clip space before dividing by
  // w. A camera looking up can have the whole parquet behind its near plane.
  const corners=[[-1,-1],[1,-1],[1,1],[-1,1]].map(([x,z])=>new T.Vector4(x!*width/2,0,z!*depth/2,1))
  const matrix=new T.Matrix4()
  const clip=[
    new T.Vector4(0,0,1,1), new T.Vector4(1,0,0,1), new T.Vector4(-1,0,0,1),
    new T.Vector4(0,1,0,1), new T.Vector4(0,-1,0,1)
  ]
  function project(camera:T.PerspectiveCamera) {
    matrix.multiplyMatrices(camera.projectionMatrix,camera.matrixWorldInverse)
    let poly=corners.map(c=>c.clone().applyMatrix4(matrix))
    for(const plane of clip){
      const input=poly
      poly=[]
      for(let i=0;i<input.length;i++){
        const a=input[i]!,b=input[(i+1)%input.length]!
        const da=a.dot(plane),db=b.dot(plane)
        if(da>=0)poly.push(a)
        if((da>=0)!==(db>=0))poly.push(a.clone().lerp(b,da/(da-db)))
      }
    }
    mirror.visible=poly.length>=3
    if(!mirror.visible)return
    const xs=poly.map(q=>(1-q.x/q.w)*rt.width*.5)
    const ys=poly.map(q=>(1+q.y/q.w)*rt.height*.5)
    // Keep a guard band for normal distortion and mip-filter support.
    const l=Math.max(0,Math.floor(Math.min(...xs))-192)
    const b=Math.max(0,Math.floor(Math.min(...ys))-192)
    rt.scissorTest=true
    rt.scissor.set(l,b,Math.min(rt.width,Math.ceil(Math.max(...xs))+192)-l,
      Math.min(rt.height,Math.ceil(Math.max(...ys))+192)-b)
  }
  rt.texture.generateMipmaps=true;rt.texture.minFilter=T.LinearMipmapLinearFilter
  const mat=mirror.material as T.ShaderMaterial
  const ink=paint()
  const controls={strength:{value:1},blur:{value:1},feet:{value:new T.Vector2()}}
  Object.assign(mat.uniforms,{albedo:{value:albedo},normalMap:{value:normalMap},roughnessMap:{value:roughness},
    ink:{value:ink},mirrorDepth:{value:rt.depthTexture},mirrorToWorld:{value:mirrorToWorld},...controls})
  mirror.rotation.x=-Math.PI/2
  parent.add(mirror)
  let updates=0
  const render=mirror.onBeforeRender
  mirror.onBeforeRender=function(...args){
    render.call(mirror,...args)
    const eye=mirror.getReflectionCamera(args[2])
    mirrorToWorld.copy(eye.projectionMatrix).invert().premultiply(eye.matrixWorld)
    updates++
  }
  return {mirror,controls,project,get updates(){return updates}}
}
