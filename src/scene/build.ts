import * as T from 'three'
export type P = [number,number,number]
export const TAU = Math.PI*2
export const L=28.65, W=15.24, pad=2, entry=-L/2-3.2, start=-46.5
export function random(seed:number) {
  return ()=>((seed=(Math.imul(seed,1664525)+1013904223)>>>0)/4294967296)
}
export const v=(p:P)=>new T.Vector3(...p)
export function atlas(w:number,h:number,paint:(ctx:CanvasRenderingContext2D)=>void) {
  const c=document.createElement('canvas')
  c.width=w;c.height=h
  const ctx=c.getContext('2d')!
  ctx.textBaseline='middle'
  ctx.textAlign='center'
  paint(ctx)
  const tex=new T.CanvasTexture(c)
  tex.colorSpace=T.SRGBColorSpace
  tex.anisotropy=8
  return tex
}
export function label(g:CanvasRenderingContext2D,text:string,x:number,y:number,size:number,color:string,max?:number) {
  g.fillStyle=color; g.font=`${size}px Anton, Impact, sans-serif`
  if(max)g.fillText(text,x,y,max)
  else g.fillText(text,x,y)
}
export function clover(g:CanvasRenderingContext2D,x:number,y:number,r:number,color:string) {
  g.save();g.translate(x,y);g.scale(r/100,r/100)
  g.fillStyle=color
  g.beginPath();g.moveTo(0,-8);g.quadraticCurveTo(1,61,25,92);g.lineTo(-4,99);g.quadraticCurveTo(1,48,-6,-8);g.fill()
  for(const a of [0,TAU*.284,-TAU*.284]){
    g.save();g.rotate(a);g.beginPath()
    g.moveTo(0,7);g.bezierCurveTo(-13,-18,-66,-28,-42,-72)
    g.bezierCurveTo(-31,-90,-8,-81,0,-68)
    g.bezierCurveTo(13,-86,38,-87,46,-64)
    g.bezierCurveTo(59,-27,13,-15,0,7);g.fill();g.restore()
  }
  g.restore()
}
export function plane(parent:T.Object3D,w:number,h:number,p:P,mat:T.Material,yaw=0,pitch=0,dx=1,dy=1) {
  const mesh=new T.Mesh(new T.PlaneGeometry(w,h,dx,dy),mat)
  mesh.rotation.order='YXZ'; mesh.rotation.set(pitch,yaw,0)
  mesh.position.set(...p);parent.add(mesh)
  return mesh
}
export function printed(tex:T.Texture,power=1) {
  return new T.MeshBasicMaterial({map:tex,color:new T.Color(power,power,power),side:T.DoubleSide})
}
// Batch arbitrary sections, hand rails, structural chords, knotted cords and
// sheet metal into indexed draw calls. RGB includes the baked fixture output.
export class Structure {
  private positions:number[]=[]
  private colours:number[]=[]
  private indices:number[]=[]
  private uvs:number[]=[]
  private cache=new Map<number,T.Color>()
  private put(point:P,c:number,l:number,u=0,w=0) {
    let rgb=this.cache.get(c)
    if(!rgb){rgb=new T.Color(c);this.cache.set(c,rgb)}
    this.positions.push(...point)
    this.colours.push(rgb.r*l,rgb.g*l,rgb.b*l)
    this.uvs.push(u,w)
  }
  quad(a:P,b:P,c:P,d:P,col:number,l=1,u=0,end=1) {
    const i=this.positions.length/3
    this.put(a,col,l,u,0);this.put(b,col,l,end,0);this.put(c,col,l,end,1);this.put(d,col,l,u,1)
    this.indices.push(i,i+1,i+2,i,i+2,i+3)
  }
  rod(a:P,b:P,r:number,col:number,l=1,edges=7,r2=r) {
    const dir=v(b).sub(v(a)).normalize()
    const x=new T.Vector3(0,1,0)
    if(Math.abs(dir.y)>.94)x.set(0,0,1)
    x.cross(dir).normalize()
    const y=dir.clone().cross(x)
    const base=this.positions.length/3
    for(let j=0;j<edges;j++){
      const t=TAU*j/edges,s=Math.sin(t),c=Math.cos(t)
      const n=x.clone().multiplyScalar(c).addScaledVector(y,s)
      const light=l*(.78+.24*n.y+.14*n.z+.1*n.x)
      this.put(v(a).addScaledVector(n,r).toArray(),col,light)
      this.put(v(b).addScaledVector(n,r2).toArray(),col,light)
      const i=base+j*2,k=base+(j+1)%edges*2
      this.indices.push(i,k,k+1,i,k+1,i+1)
    }
  }
  path(points:P[],r:number,col:number,l=1,edges=7) {
    for(let i=1;i<points.length;i++)this.rod(points[i-1]!,points[i]!,r,col,l,edges)
  }
  ring(p:P,r:number,thickness:number,col:number,power=1,n=56){
    this.path(Array.from({length:n+1},(_,i):P=>[p[0]+r*Math.sin(TAU*i/n),p[1],p[2]+r*Math.cos(TAU*i/n)]),thickness,col,power)
  }
  mesh(parent:T.Object3D,name:string,mat:T.Material=new T.MeshBasicMaterial({vertexColors:true,side:T.DoubleSide})) {
    const geometry=new T.BufferGeometry()
    geometry.setAttribute('position',new T.Float32BufferAttribute(this.positions,3))
    geometry.setAttribute('color',new T.Float32BufferAttribute(this.colours,3))
    geometry.setAttribute('uv',new T.Float32BufferAttribute(this.uvs,2))
    geometry.setIndex(this.indices)
    const mesh=new T.Mesh(geometry,mat);mesh.name=name
    parent.add(mesh)
    return mesh
  }
}
export function rounded(x:number,z:number,r:number,steps=10) {
  const pts:P[]=[]
  for(let k=0;k<4;k++)for(let j=0;j<=steps;j++) {
    const a=(k+j/steps)*Math.PI/2
    pts.push([(k===0||k===3?x-r:r-x)+Math.cos(a)*r,0,(k<2?z-r:r-z)+Math.sin(a)*r])
  }
  pts.push(pts[0]!)
  return pts
}
export function trim(batch:Structure,path:P[],lo:number,hi:number,color:number,light=1,repeat=1) {
  let length=0
  for(let i=1;i<path.length;i++){
    const [x,,z]=path[i-1]!,[X,,Z]=path[i]!
    const next=length+Math.hypot(X-x,Z-z)
    batch.quad([x,lo,z],[X,lo,Z],[X,hi,Z],[x,hi,z],color,light,length/repeat,next/repeat)
    length=next
  }
}
