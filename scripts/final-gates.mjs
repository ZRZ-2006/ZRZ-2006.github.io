import assert from 'node:assert/strict'
import {createHash} from 'node:crypto'
import {readdirSync,readFileSync} from 'node:fs'

export const frames={tunnel:'起步背影',george:'乔治击掌',tatum:'塔图姆击掌',exit:'出通道广角',hub:'主导航全景',ui:'球员卡与唱片机'}
export const sha=data=>createHash('sha256').update(data).digest('hex')
export const read=path=>JSON.parse(readFileSync(path,'utf8'))
export const hashFile=path=>sha(readFileSync(path))
export function fingerprint(...paths){
  const files=paths.flatMap(path=>path.endsWith('/')?readdirSync(path,{recursive:true,withFileTypes:true})
    .filter(entry=>entry.isFile()).map(entry=>entry.parentPath.replaceAll('\\','/').replace(/\/$/,'')+'/'+entry.name):[path])
  return sha(JSON.stringify(files.sort().map(name=>[name,hashFile(name)])))
}
export const sourceHash=()=>fingerprint('index.html','src/','public/','package.json','package-lock.json','tsconfig.json')
export function measure(trace){
  assert.ok(trace.length>0&&trace.every(n=>Number.isFinite(n)&&n>0),'Missing or invalid frame interval')
  const sorted=trace.toSorted((a,b)=>a-b),frames=trace.length
  return {frames,fps:frames*1000/trace.reduce((sum,d)=>sum+d,0),p95:sorted[Math.ceil(.95*frames)-1],
    max:sorted.at(-1),long:trace.filter(d=>d>33.4).length}
}
export function budget(name,m,min){
  assert.ok(m.frames>=min&&Number.isFinite(m.fps)&&m.fps>=59.9&&m.p95>0&&m.p95<=16.8,
    name+' missed frame budget '+JSON.stringify(m))
}
export function reviewFrames(shots,notes){
  const seen=new Set()
  for(const id of Object.keys(frames)){
    const entry=notes[id]
    assert.ok(entry?.pass===true&&entry.note?.trim()&&!seen.has(entry.note.trim()),id+' requires a visual inspection')
    seen.add(entry.note.trim())
    assert.match(entry.sha256,/^[a-f0-9]{64}$/)
    assert.equal(entry.sha256,shots[id].sha256,id+' image changed after review')
  }
}
