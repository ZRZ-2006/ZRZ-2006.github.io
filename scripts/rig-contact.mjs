import { BufferAttribute, BufferGeometry, Matrix4, Quaternion, Vector3 } from 'three'
import { MeshBVH } from 'three-mesh-bvh'

// Rebuild the hand surfaces from the actual decoded skin, including wrist
// seams, rather than approximating contact with a pair of wrist coordinates.
export function handSurface(body, side) {
  const {skinIndex,skinWeight} = body.geometry.attributes
  const joints = body.skeleton.bones.map(b => b.name.includes(side+'Hand'))
  const keep = new Set()
  for(let n=0;n<skinIndex.count;n++) {
    let w=0
    for (let j=0;j<4;j++) {
      if(joints[skinIndex.getComponent(n,j)]) w+=skinWeight.getComponent(n,j)
    }
    if(w>.01) keep.add(n)
  }
  const remap = new Map(), index = []
  const arr = body.geometry.index.array
  for(let k=0;k<arr.length;k+=3) {
    if(!keep.has(arr[k])&&!keep.has(arr[k+1])&&!keep.has(arr[k+2])) continue
    for(let v of [arr[k],arr[k+1],arr[k+2]]) {
      if(!remap.has(v)) remap.set(v,remap.size)
      index.push(remap.get(v))
    }
  }
  if(remap.size<100) throw Error('Hand skin missing for '+side)
  const geo = new BufferGeometry()
  const buffer = new BufferAttribute(new Float32Array(remap.size*3),3)
  geo.setIndex(index)
  geo.setAttribute('position',buffer)
  const point = new Vector3()
  return () => {
    for(const [vertex,i] of remap) {
      body.getVertexPosition(vertex,point).applyMatrix4(body.matrixWorld)
      buffer.setXYZ(i,point.x,point.y,point.z)
    }
    if(geo.boundsTree) geo.boundsTree.refit()
    else geo.boundsTree=new MeshBVH(geo)
    geo.computeBoundingBox()
    return geo
  }
}

function checkContacts(studio,clip) {
  const {actors,pose} = studio
  const a = handSurface(actors[0].body,clip.partner?.side ?? 'Right')
  const b = clip.partner ? handSurface(actors[1].body,clip.partner.side) : handSurface(actors[0].body,'Left')
  const markers = Object.values(clip.markers).flat()
  const hits = [], intersections = [], stray = []
  const identity = new Matrix4()
  const samples = 4*(clip.frames-1)+1
  for(let i=0;i<samples;i++) {
    const t=i/4
    pose(t)
    const left=a(),right=b()
    const mark=markers.includes(t)
    const hit=left.boundsTree.closestPointToGeometry(right,identity,{},null,1e-8,mark?Infinity:.004)
    if (hit && hit.distance < .00001) intersections.push(t)
    if (mark) {
      hits.push({frame:t, gapMm:hit.distance*1000, point:hit.point.toArray()})
    } else if (hit && hit.distance<.002 && markers.every(k => Math.abs(t-k)>2)) {
      stray.push(t)
    }
  }
  return {samples,hits,intersections,stray}
}

export function inspect(studio) {
  const result = {}
  const {bones}=studio.actors[0]
  const point = name => bones[name].getWorldPosition(new Vector3())
  const shoe = studio.actors[0].rig.getObjectByName('Ch42_Sneakers')
  const tmp = new Vector3()
  for (const c of studio.clips) {
    studio.select(c.name)
    studio.pose(0)
    const start = point('Hips')
    const joints = Object.keys(bones).filter(k=>/Arm$|Hand$|Neck$|Head$|Hips$/.test(k))
    const prev = Object.fromEntries(joints.map(k => [k,new Quaternion()]))
    let maxDegrees=0, armPeak=0
    const sole = [], otherSole=[]
    for(let n=0;n<c.frames;n++) {
      studio.pose(n)
      armPeak = Math.max(armPeak,point('RightHand').y)
      let y = studio.actors[0].floor?.()??Infinity
      if(shoe)for (let v=0;v<shoe.geometry.attributes.position.count;v++) {
        y = Math.min(y,shoe.getVertexPosition(v,tmp).applyMatrix4(shoe.matrixWorld).y)
      }
      sole.push(y*1000)
      if(c.partner && studio.actors[1].floor) otherSole.push(studio.actors[1].floor()*1000)
      for(const k of joints) {
        const q = bones[k].quaternion
        if(n) maxDegrees=Math.max(maxDegrees,q.angleTo(prev[k])*180/Math.PI)
        prev[k].copy(q)
      }
    }
    const rootTravel = point('Hips').sub(start)
    const expected=new Vector3(...c.rootTravelMetres).multiplyScalar(studio.actors[0].factor??1)
    if(studio.actors[0].corrections) {
      const track=studio.actors[0].corrections.get(c.name)
      expected.y+=track.at(-1)-track[0]
    }
    const rootErrorMm = rootTravel.distanceTo(expected)*1000
    const metrics = {rootTravel:rootTravel.toArray(),rootErrorMm,maxDegrees,armPeak,
      minSoleMm:Math.min(...sole),maxSoleMm:Math.max(...sole)}
    if(c.partner || c.markers.beats) {
      metrics.contact=checkContacts(studio,c)
    }
    if(otherSole.length)metrics.guestSoleMm=[Math.min(...otherSole),Math.max(...otherSole)]
    result[c.name]=metrics
  }
  return result
}
