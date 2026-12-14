import { mkdirSync, readFileSync, writeFileSync, readdirSync } from 'node:fs'
import assert from 'node:assert/strict'
import { createHash } from 'node:crypto'
import sharp from 'sharp'

export const source = '.local/wp2/images'
export const material = '.local/wp2/materials'
export const review = 'artifacts/wp2'
export const covers = { nsy:'nsy-v2', sd:'sd', rgds:'rgds', sszj:'sszj-v2' }
export const songs = JSON.parse(readFileSync('src/content/music.json', 'utf8')).tracks
export const sha256 = file => createHash('sha256').update(readFileSync(file)).digest('hex')
export function ensureFolders() {
  for (const folder of [material, review, 'public/img/records']) mkdirSync(folder, {recursive:true})
}
export async function exportArt() {
  ensureFolders()
  const prompts = []
  for (const f of readdirSync(source).filter(s => s.endsWith('.json')).sort()) {
    const record = JSON.parse(readFileSync(source+'/'+f, 'utf8'))
    const input = source+'/'+record.id+'.png'
    assert.equal(record.sha256,sha256(input), 'Changed artwork '+input)
    const meta = await sharp(input).metadata()
    assert.equal(meta.width, record.width)
    assert.equal(meta.height, record.height)
    prompts.push(record)
  }
  for (const {id,cover} of songs) {
    assert.equal(cover,'/img/records/'+id+'.webp')
    const input = source+'/'+covers[id]+'.png'
    const {width,height} = await sharp(input).metadata()
    assert.ok(width === height && width >= 1024)
    await sharp(input).resize(1024,1024).webp({quality:96,smartSubsample:true,effort:6})
      .toFile('public'+cover)
  }
  writeFileSync(review+'/prompts.json',JSON.stringify({covers,prompts}, null, 2)+'\n')
  console.log(prompts.length,'source images verified,',songs.length,'record covers packed')
}

export function rgb(pixels,size) {
  return sharp(pixels,{raw:{width:size,height:size,channels:3}})
}
export const clamp = value => Math.max(0, Math.min(255, Math.round(value)))
// Tangent +Y points up, raster rows go down. Wrap both axes before taking
// derivatives, including for texels either side of the repeating tile.
export function normalMap(field, size, strength) {
  assert.equal(field.length,size*size)
  const pixels = Buffer.alloc(field.length*3)
  for (let y=0; y<size; ++y) {
    const prev=((y+size-1)%size)*size, next=((y+1)%size)*size
    for (let x=0; x<size; ++x) {
      const p=y*size+x
      const nx=(field[p+(x===0 ? size-1 : -1)]-field[p+(x===size-1 ? 1-size : 1)])*strength
      const ny=(field[next+x]-field[prev+x])*strength
      const scale=127.5/Math.sqrt(1+nx*nx+ny*ny)
      pixels[3*p]=clamp(127.5+nx*scale)
      pixels[3*p+1]=clamp(127.5+ny*scale)
      pixels[3*p+2]=clamp(127.5+scale)
    }
  }
  return rgb(pixels,size)
}
