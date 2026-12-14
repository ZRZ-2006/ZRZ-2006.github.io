// Private masters must be exported as GLB from the high-poly studio.
import assert from 'node:assert/strict'
import { copyFileSync,constants,existsSync,mkdirSync,readFileSync,statSync } from 'node:fs'
import { resolve } from 'node:path'
import { execFileSync } from 'node:child_process'
import { sha256 } from './art-pack.mjs'
const [part,input]=process.argv.slice(2)
const scanned=['george','white','pritchard','hauser','queta','lucky'].includes(part)
assert.ok(scanned||['razer','tatum','hat','frames','uniform'].includes(part),'Unrecognized sculpt name')
const folder='.local/wp2/masters'
const file=scanned?'.local/wp2/studio/'+part+'/shape.glb':folder+'/'+part+'.glb'
if(scanned)assert.ok(!input,'Use the recorded studio master for '+part)
mkdirSync(folder,{recursive:true})
const src=input?resolve(input):file
const data=readFileSync(src)
assert.equal(data.subarray(0,4).toString(),'glTF','Choose the extracted GLB file')
assert.equal(data.readUInt32LE(4),2)
assert.equal(data.readUInt32LE(8),data.length)
const gltf=JSON.parse(data.subarray(20,20+data.readUInt32LE(12)).toString())
assert.ok(gltf.meshes?.length && (scanned||gltf.images?.length))
assert.ok(gltf.buffers.every(b=>!b.uri) && (gltf.images??[]).every(i=>i.bufferView!==undefined),
  'Only embedded images and buffers are permitted')
console.log(part,statSync(src).size,gltf.meshes.map(m=>m.primitives.map(p=>{
  const a=gltf.accessors[p.attributes.POSITION]
  return [a.count,a.min,a.max]
})),(gltf.images??[]).map(i=>[i.mimeType,gltf.bufferViews[i.bufferView].byteLength]))
if(!existsSync(file)) copyFileSync(src,file,constants.COPYFILE_EXCL)
assert.equal(sha256(src),sha256(file),'Different master already exists. Preserve both before rebuilding.')
const blender=resolve('.local/blender-4.5.17-windows-x64/blender.exe')
execFileSync(process.env.BLENDER_PATH || (existsSync(blender)?blender:'blender'),[
  '--background','--factory-startup','--disable-autoexec','--python-exit-code','1','--python',
  resolve('scripts/sculpt-prep.py'),'--',part],{stdio:'inherit',windowsHide:true})
