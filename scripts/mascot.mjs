import {readFileSync,writeFileSync,existsSync} from 'node:fs'
import {resolve} from 'node:path'
import {execFileSync} from 'node:child_process'
import {NodeIO} from '@gltf-transform/core'
import {ALL_EXTENSIONS} from '@gltf-transform/extensions'
import {prune,meshopt,textureCompress} from '@gltf-transform/functions'
import {MeshoptDecoder,MeshoptEncoder} from 'meshoptimizer'
import sharp from 'sharp'
import assert from 'node:assert/strict'
import {sha256} from './art-pack.mjs'

const exe=resolve('.local/blender-4.5.17-windows-x64/blender.exe')
execFileSync(process.env.BLENDER_PATH||(existsSync(exe)?exe:'blender'),[
  '--background','--factory-startup','--disable-autoexec','--python-exit-code','1',
  '--python',resolve('scripts/mascot.py')],{stdio:'inherit',windowsHide:true})
await Promise.all([MeshoptEncoder.ready,MeshoptDecoder.ready])
const path='.local/wp2/rig/lucky'
const io=new NodeIO().registerExtensions(ALL_EXTENSIONS).registerDependencies({
  'meshopt.encoder':MeshoptEncoder,'meshopt.decoder':MeshoptDecoder})
const doc=await io.read(path+'.glb')
await doc.transform(prune({keepLeaves:true}),
  textureCompress({encoder:sharp,targetFormat:'webp',quality:96}),
  meshopt({encoder:MeshoptEncoder,level:'medium',quantizePosition:16,quantizeNormal:14,quantizeTexcoord:16}))
const buffer=await io.writeBinary(doc)
const decoded=(await io.readBinary(buffer)).getRoot()
const joints=decoded.listSkins()[0].listJoints().map(j=>j.getName())
assert.deepEqual(joints,['Base','Torso','Head'])
const triangles=decoded.listMeshes()[0].listPrimitives().reduce((s,p)=>s+p.getIndices().getCount()/3,0)
assert.ok(triangles>=110000)
writeFileSync(path+'.meshopt.glb',buffer)
writeFileSync(path+'.json',JSON.stringify({joints,triangles,bytes:buffer.byteLength,
  modelSha256:sha256(path+'.meshopt.glb'),source:JSON.parse(readFileSync('.local/wp2/fit/lucky.json'))},null,2))
