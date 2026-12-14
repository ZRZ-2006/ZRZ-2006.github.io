import {NodeIO} from '@gltf-transform/core'
import {ALL_EXTENSIONS} from '@gltf-transform/extensions'
import {meshopt,prune,textureCompress} from '@gltf-transform/functions'
import {MeshoptDecoder,MeshoptEncoder} from 'meshoptimizer'
import {execFileSync} from 'node:child_process'
import {readFileSync,writeFileSync,existsSync,mkdirSync} from 'node:fs'
import {resolve} from 'node:path'
import assert from 'node:assert/strict'
import sharp from 'sharp'
import {sha256} from './art-pack.mjs'

const name=process.argv[2]
assert.ok(['razer',...JSON.parse(readFileSync('src/content/roster.json')).map(p=>p.id)].includes(name))
const dir='.local/wp2/rig'
mkdirSync(dir,{recursive:true})
const path=dir+'/'+name
const portable=resolve('.local/blender-4.5.17-windows-x64/blender.exe')
const blender=process.env.BLENDER_PATH||(existsSync(portable)?portable:'blender')
const audit=JSON.parse(readFileSync('.local/rig/audit.json'))
assert.equal(sha256('.local/mixamo/athlete.fbx'),audit.baseSha256)
assert.equal(sha256('.local/rig/motions.meshopt.glb'),audit.motionSha256)
execFileSync(blender,['--background','--factory-startup','--disable-autoexec','--python-exit-code','1',
  '--python',resolve('scripts/character-assemble.py'),'--',name],{stdio:'inherit',windowsHide:true})
const info=JSON.parse(readFileSync(path+'.json'))
await Promise.all([MeshoptDecoder.ready,MeshoptEncoder.ready])
const io=new NodeIO().registerExtensions(ALL_EXTENSIONS).registerDependencies({
  'meshopt.encoder':MeshoptEncoder,'meshopt.decoder':MeshoptDecoder})
const model=await io.read(path+'.glb')
const motions=(await io.read('.local/rig/motions.meshopt.glb')).getRoot()
const reference=motions.listNodes().filter(n=>n.getName().startsWith('mixamorig:'))
assert.equal(reference.length,audit.jointCount)
await model.transform(
  prune({keepLeaves:true}),
  textureCompress({encoder:sharp,targetFormat:'webp',slots:/baseColorTexture/,quality:96}),
  textureCompress({encoder:sharp,targetFormat:'webp',slots:/normalTexture/,lossless:true}),
  meshopt({encoder:MeshoptEncoder,level:'medium',quantizePosition:16,quantizeNormal:14,quantizeTexcoord:16,quantizeWeights:12}))
const binary=await io.writeBinary(model)
const gltf=(await io.readBinary(binary)).getRoot()
assert.deepEqual(gltf.listAnimations(),[])
const counts=Object.fromEntries(audit.weightedFingerJoints.map(n=>[n,0]))
for(const ref of reference) {
  const node=gltf.listNodes().find(n=>n.getName()===ref.getName())
  assert.ok(node,'Missing '+ref.getName())
  assert.equal(node.getParentNode()?.getName(),ref.getParentNode()?.getName())
}
const pieces=[]
for(const node of gltf.listNodes()) {
  if(!node.getMesh())continue
  assert.ok(node.getSkin(),'Unbound mesh '+node.getName())
  const joints=node.getSkin().listJoints()
  for(const prim of node.getMesh().listPrimitives()) {
    const ids=prim.getAttribute('JOINTS_0'),values=prim.getAttribute('WEIGHTS_0')
    const indices=[],weights=[],normal=[]
    for(let v=0;v<ids.getCount();v++) {
      ids.getElement(v,indices)
      values.getElement(v,weights)
      prim.getAttribute('NORMAL').getElement(v,normal)
      if(Math.abs(Math.hypot(...normal)-1)>.01) throw Error('Broken normal '+node.getName())
      if(Math.abs(weights.reduce((a,b)=>a+b)-1)>.003) throw Error('Invalid weights')
      for(let j=0;j<4;j++) {
        const k=joints[indices[j]].getName()
        if(weights[j]>.5 && Object.hasOwn(counts,k))counts[k]++
      }
    }
    pieces.push({mesh:node.getName(),material:prim.getMaterial().getName(),triangles:prim.getIndices().getCount()/3})
  }
}
assert.equal(Object.keys(counts).length,30)
assert.ok(Object.values(counts).every(n=>n>0))
assert.ok(info.face.splitNormals&&info.face.core>300)
writeFileSync(path+'.meshopt.glb',binary)
Object.assign(info,{modelSha256:sha256(path+'.meshopt.glb'),motionSha256:audit.motionSha256,
  skeleton:audit.jointCount,bytes:binary.byteLength,fingers:counts,pieces})
writeFileSync(path+'.json',JSON.stringify(info,null,2)+'\n')
console.log(name,'Meshopt',binary.byteLength,'bytes',pieces)
