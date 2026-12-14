import assert from 'node:assert/strict'
import { existsSync, readdirSync, readFileSync, statSync } from 'node:fs'
import { join, relative, resolve } from 'node:path'
import sharp from 'sharp'
import { assertChorus, cutWindow, music, root } from './audio.mjs'

const dir = resolve(root, process.argv[2] ?? 'public')
const json = path => JSON.parse(readFileSync(path, 'utf8'))
const clips = json(join(dir, 'audio/available.json'))
const gallery = json(join(root, 'src/content/basketball.json')).gallery
const allowed = new Set(['/audio/available.json'])
assert.ok(clips[music.defaultTrack], 'Missing opening track')
for (const [id, clip] of Object.entries(clips)) {
  const track = music.tracks.find(item => item.id === id)
  assert.ok(track, 'Unexpected track')
  assert.equal(clip.src, '/audio/' + id + '-chorus.mp3')
  assert.equal(clip.duration, cutWindow(track).duration)
  const file = join(dir, clip.src)
  assertChorus(file, track)
  assert.ok(statSync(file).size < 1_300_000, 'Chorus file too large')
  allowed.add(clip.src)
}

const cv = readFileSync(join(dir, 'resume.pdf'))
assert.equal(cv.subarray(0, 5).toString(), '%PDF-')
assert.ok(cv.subarray(-512).includes('%%EOF'))
if (dir !== join(root, 'public')) {
  assert.ok(cv.equals(readFileSync(join(root, 'public/resume.pdf'))), 'PDF was modified in build')
}
for (const image of gallery) {
  const bytes = readFileSync(join(dir, image))
  assert.equal(bytes.readUInt16BE(0), 0xffd8, image)
}
const covers = new Set()
for (const {id,cover} of music.tracks) {
  assert.equal(cover, '/img/records/' + id + '.webp')
  const image = await sharp(join(dir,cover)).metadata()
  assert.deepEqual([image.format,image.width,image.height,image.hasAlpha],['webp',1024,1024,false])
  assert.ok(!image.exif && !image.xmp && !image.iptc, cover)
  covers.add(cover)
}
assert.equal(covers.size,4)
const cutout = await sharp(join(dir,'img/razer.webp')).metadata()
assert.deepEqual([cutout.format,cutout.width,cutout.height,cutout.hasAlpha],['webp',1650,3245,true])
assert.ok(!cutout.exif && !cutout.xmp && !cutout.iptc)
for (const name of ['maple-albedo.webp','maple-normal.webp','maple-roughness.png','crowd-face.webp','crowd-strands.png']) {
  const image = await sharp(join(dir, 'textures', name)).metadata()
  const size = name === 'crowd-face.webp' ? [1560,660] : name === 'crowd-strands.png' ? [2048,2048] : [4096,4096]
  assert.deepEqual([image.width, image.height], size, name)
  assert.ok(!image.exif && !image.xmp && !image.iptc, name)
}
const fans = readFileSync(join(dir, 'textures/supporters.bin'))
assert.equal(JSON.parse(fans.subarray(4, 4+fans.readUInt32LE())).flat().length, 24)
const mobile = /(?<!\d)(?:\+?86[- ]?)?1[3-9]\d[- ]?\d{4}[- ]?\d{4}(?!\d)/
const disallowed = [mobile, /\btel:/i, /(?:审稿|评审)(?:打分|分数)|review(?:er)?[ _-]?scores?/i, /(?:[a-z]:[\\/]+University[\\/]|file:\/\/)/i]
function check(path, code = readFileSync(path, 'utf8')) {
  for (const pattern of disallowed) {
    if (pattern.test(code)) throw new Error('Privacy check failed in ' + relative(root, path))
  }
  for (const match of code.matchAll(/[\w.+-]+@[\w.-]+\.[a-z]{2,}/ig)) {
    if (match[0] !== 'ruizezhang@hust.edu.cn') throw new Error('Unexpected contact in ' + relative(root, path))
  }
}
// Only ship the compressed, self-contained runtime cast. Parse the GLB JSON
// block without decoding digital image and floating-point data as text.
const models = new Set(['razer', 'lucky', 'motions', ...json(join(root, 'src/content/roster.json')).map(p => p.id)])
for (const id of models) {
  const path = join(dir, 'models', id + '.glb')
  const file = readFileSync(path)
  assert.equal(file.subarray(0, 4).toString(), 'glTF')
  assert.equal(file.readUInt32LE(4), 2)
  assert.equal(file.readUInt32LE(8), file.length)
  assert.equal(file.subarray(16, 20).toString(), 'JSON')
  const header = JSON.parse(file.subarray(20, 20 + file.readUInt32LE(12)))
  assert.ok(header.extensionsRequired.includes('EXT_meshopt_compression'), id)
  assert.ok(header.buffers.every(b => !b.uri), id)
  // Check decoded strings, including escaped path separators, not numeric data.
  JSON.stringify(header, (_, value) => {
    if (typeof value === 'string') check(path, value)
    return value
  })
  if (id !== 'lucky') assert.equal(header.nodes.filter(n => n.name?.startsWith('mixamorig:')).length, 65, id)
  if (id === 'motions') {
    assert.equal(header.meshes?.length ?? 0, 0)
    assert.deepEqual(header.animations.map(c => c.name).sort(), [
      'clapping', 'crowd-cheer', 'high-five-left', 'high-five-right',
      'star-dap', 'swagger-walk', 'tunnel-jog', 'turnaround-fist-pump',
    ])
    continue
  }
  assert.ok(header.skins.length > 0 && header.skins.every(s => s.joints.length === (id === 'lucky' ? 3 : 65)), id)
  assert.ok(header.images.length > 0 && header.images.every(i =>
    !i.uri && Number.isInteger(i.bufferView) && i.mimeType === 'image/webp'), id)
  assert.equal(header.nodes.some(n => n.name === 'CowboyHat'), id === 'razer')
}
check(join(root, 'index.html'))
for (const folder of [join(root, 'src'), dir]) {
  for (const entry of readdirSync(folder, { recursive: true, withFileTypes: true })) {
    if (entry.isDirectory()) continue
    const path = join(entry.parentPath, entry.name)
    const name = '/' + relative(folder, path).replaceAll('\\', '/')
    assert.ok(!/^\/(?:\.local|artifacts|scripts|prototypes)\//i.test(name),'Unexpected source in web build '+name)
    assert.ok(!/\/(?:prompts|portrait|kits|parquet|audit)\.json$/i.test(name),'Private work file '+name)
    assert.ok(entry.isFile(), 'Symbolic link in web files')
    if (name.startsWith('/audio/')) assert.ok(allowed.has(name), 'Unlisted audio asset')
    if (name.endsWith('.bin')) assert.equal(name,'/textures/supporters.bin')
    if (/\.glb$/i.test(name)) assert.ok([...models].some(id => name === '/models/' + id + '.glb'), 'Unexpected model ' + name)
    if (/\.(mp3|wav|ogg|m4a|flac|ncm|aac|opus|fbx|blend|pdf|map|env|zip)$/i.test(name)) {
      assert.ok(name === '/resume.pdf' || allowed.has(name), 'Unexpected file ' + name)
    }
    if (/\.(?:[cm]?[jt]sx?|css|html?|json|glsl|vert|frag|svg)$/i.test(name)) check(path)
  }
}
assert.ok(existsSync(join(dir, 'clover.svg')))
console.log('Privacy and assets OK', relative(root, dir), Object.keys(clips).length, 'audio clip(s)')
