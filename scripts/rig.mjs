import { NodeIO } from '@gltf-transform/core'
import { ALL_EXTENSIONS } from '@gltf-transform/extensions'
import { meshopt, prune, resample, textureCompress } from '@gltf-transform/functions'
import sharp from 'sharp'
import { createHash } from 'node:crypto'
import { MeshoptDecoder, MeshoptEncoder } from 'meshoptimizer'
import assert from 'node:assert/strict'
import { execFileSync } from 'node:child_process'
import { existsSync, readFileSync, statSync, writeFileSync } from 'node:fs'
import { join, resolve } from 'node:path'
import { fileURLToPath } from 'node:url'

const root = fileURLToPath(new URL('../', import.meta.url))
const portable = join(root, '.local/blender-4.5.17-windows-x64/blender.exe')
const blender = process.env.BLENDER_PATH || (existsSync(portable) ? portable : 'blender')
const args = process.argv.slice(2)
assert.ok(!args.length || (args.length === 2 && args[0] === '--sample'), 'Usage: npm run rig [-- --sample <FBX>]')
const sample = args.length ? resolve(args[1]) : undefined
const folder = join(root, '.local', sample ? 'validation' : 'rig')
const path = join(folder, 'library.glb')

execFileSync(blender, [
  '--background', '--factory-startup', '--disable-autoexec', '--python-exit-code', '1',
  '--python', join(root, 'scripts/blender-pipeline.py'), '--',
  ...(sample ? ['--sample', sample] : []),
], { stdio: 'inherit', windowsHide: true })

const audit = JSON.parse(readFileSync(join(folder, 'audit.json'), 'utf8'))
assert.equal(audit.validationOnly, Boolean(sample))
assert.equal(new Set(audit.weightedFingerJoints).size, 30)
if (!sample) {
  assert.deepEqual(audit.clips.map(c => c.name), [
    'swagger-walk', 'high-five-left', 'high-five-right', 'star-dap',
    'crowd-cheer', 'clapping', 'turnaround-fist-pump', 'tunnel-jog',
  ])
  assert.deepEqual(new Set(audit.clips.flatMap(c => c.sources)), new Set(Object.keys(audit.sources)))
}
await Promise.all([MeshoptEncoder.ready, MeshoptDecoder.ready])
const io = new NodeIO().registerExtensions(ALL_EXTENSIONS).registerDependencies({
  'meshopt.encoder': MeshoptEncoder, 'meshopt.decoder': MeshoptDecoder,
})
const document = await io.read(path)
if (!sample) {
  for (const mat of document.getRoot().listMaterials()) {
    // Non-PBR FBX defaults wrongly mark skin and cloth as half metal, and
    // the body normal map doesn't share the hair atlas' UV layout.
    mat.setMetallicFactor(0)
    const specular = mat.getExtension('KHR_materials_specular')
    specular?.setSpecularFactor(.18).setSpecularColorFactor([1,1,1])
    if (mat.getName().endsWith('_Hair')) {
      mat.setNormalTexture(null).setAlphaMode('MASK').setAlphaCutoff(.42).setRoughnessFactor(.76)
    } else {
      mat.getNormalTexture() && mat.setNormalScale(.75)
    }
  }
  await document.transform(
    resample({ tolerance: 1e-6 }),
    textureCompress({ encoder:sharp, targetFormat:'webp', slots:/baseColorTexture/, quality:95 }),
    textureCompress({ encoder:sharp, targetFormat:'webp', slots:/metallicRoughnessTexture/, lossless:true }),
  )
}
await document.transform(meshopt({
  // Quantize vertex attributes but keep animation floats. Meshopt's FILTER
  // method would truncate hip translations to a 12-bit mantissa.
  encoder: MeshoptEncoder, level:'medium', quantizePosition:16, quantizeWeights:12, quantizeNormal:12,
}))

const packed = await io.writeBinary(document)
// Read the compressed buffers back, including skin influence indices, before saving.
const gltf = (await io.readBinary(packed)).getRoot()
assert.ok(gltf.listExtensionsRequired().some(ext => ext.extensionName === 'EXT_meshopt_compression'))
const weighted = new Set()
const influence = Object.fromEntries(audit.weightedFingerJoints.map(name => [name, 0]))
for (const node of gltf.listNodes()) {
  if (!node.getSkin() || !node.getMesh()) continue
  const joints = node.getSkin().listJoints()
  for (const prim of node.getMesh().listPrimitives()) {
    const ids = prim.getAttribute('JOINTS_0')
    const weights = prim.getAttribute('WEIGHTS_0')
    const indices = [], values = []
    for (let i=0; i<ids.getCount(); i++) {
      ids.getElement(i, indices)
      weights.getElement(i, values)
      for (let k=0; k<4; k++) {
        const joint = joints[indices[k]].getName()
        if (values[k] > 0) weighted.add(joint)
        if (values[k] > .5 && Object.hasOwn(influence, joint)) influence[joint]++
      }
    }
  }
}
assert.deepEqual(audit.weightedFingerJoints.filter(joint => !weighted.has(joint)), [])
if (!sample) assert.ok(Object.values(influence).every(count => count > 0), 'Weak finger weights after compression')
const animations = gltf.listAnimations()
assert.equal(animations.length, audit.clips.length)
for (const clip of audit.clips) {
  const animation = animations.find(a => a.getName() === clip.name)
  assert.ok(animation?.listChannels().length, 'Missing clip ' + clip.name)
  const duration = Math.max(...animation.listSamplers().map(s => s.getInput().getMax([])[0]))
  assert.ok(Math.abs(duration - clip.duration) < .001, 'Incorrect duration for ' + clip.name)
}
writeFileSync(join(folder, 'library.meshopt.glb'), packed)
audit.dominantVerticesPerFingerJoint = influence
audit.packedBytes = packed.byteLength
audit.packedSha256 = createHash('sha256').update(packed).digest('hex')
if (!sample) {
  // Reusable clip library. Keep the entire joint hierarchy, remove avatar
  // geometry, skin and texture data. The dressed rig above is for local QA.
  for (const node of document.getRoot().listNodes()) if (node.getMesh()) node.dispose()
  for (const ext of document.getRoot().listExtensionsUsed()) {
    if (ext.extensionName !== 'EXT_meshopt_compression') ext.dispose()
  }
  for (const texture of document.getRoot().listTextures()) texture.dispose()
  await document.transform(prune({ keepLeaves:true }))
  const motionBytes = await io.writeBinary(document)
  const check = (await io.readBinary(motionBytes)).getRoot()
  assert.equal(check.listTextures().length + check.listMeshes().length + check.listSkins().length, 0)
  assert.deepEqual(check.listAnimations().map(a => a.getName()), animations.map(a => a.getName()))
  assert.equal(check.listNodes().filter(n => n.getName().includes('mixamorig:')).length, audit.jointCount)
  writeFileSync(join(folder, 'motions.meshopt.glb'), motionBytes)
  audit.motionBytes = motionBytes.byteLength
  audit.motionSha256 = createHash('sha256').update(motionBytes).digest('hex')
}
writeFileSync(join(folder, 'audit.json'), JSON.stringify(audit, null, 2))
console.log('Meshopt verified', statSync(path).size, '→', packed.byteLength, 'bytes,',
  animations.length, 'clip(s),', audit.weightedFingerJoints.length, 'weighted finger joints')
