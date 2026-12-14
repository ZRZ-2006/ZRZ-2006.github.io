import {test} from 'node:test'
import assert from 'node:assert/strict'
import {readdirSync,readFileSync} from 'node:fs'
import {MeshoptDecoder} from 'meshoptimizer'

test('crowd uses eight deforming poses with three indexed levels and hand anchors',async()=>{
  const file=readFileSync('public/textures/supporters.bin')
  const end=4+file.readUInt32LE(0),levels=JSON.parse(file.subarray(4,end))
  const raw=file.subarray(end)
  assert.equal(levels.length,3)
  await MeshoptDecoder.ready
  let offset=0
  function block([i,n]){
    assert.equal(i,offset)
    assert.ok(i+n<=raw.length)
    offset+=n
    return raw.subarray(i,i+n)
  }
  for(const [detail,level] of levels.entries()){
    assert.equal(level.length,8)
    for(const pose of level){
      const {count,indices,vert,faces,hands,head}=pose
      assert.ok(count>=[7500,1200,500][detail] && indices%3===0 && indices>count*2)
      assert.deepEqual(hands.map(pair=>pair.map(point=>point.length)),[[3,3],[3,3]])
      assert.deepEqual(head.map(m=>m.length),[16,16])
      assert.ok([...hands.flat(2),...head.flat()].every(Number.isFinite))
      const surface=Buffer.alloc(count*20),triangles=new Uint16Array(indices)
      MeshoptDecoder.decodeGltfBuffer(surface,count,20,block(vert),'ATTRIBUTES')
      MeshoptDecoder.decodeGltfBuffer(new Uint8Array(triangles.buffer),indices,2,block(faces),'TRIANGLES')
      assert.ok(triangles.every(i=>i<count))
      let moving=0
      for(let i=0;i<surface.length;i+=20){
        if(surface.readUIntLE(i+6,6)!==0)moving++
        assert.ok(surface[i+15]<=5)
      }
      assert.ok(moving>count*.05)
    }
  }
  assert.equal(offset,raw.length)
})

test('production meshes do not use the prototype character or arena primitives',()=>{
  for(const file of readdirSync('src',{recursive:true}).filter(f=>/\.[cm]?[jt]s$/.test(f))){
    assert.doesNotMatch(readFileSync('src/'+file,'utf8'),/\b(?:Capsule|Sphere|Box|Cone)Geometry\b/,file)
  }
})
