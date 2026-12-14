import {test} from 'node:test'
import assert from 'node:assert/strict'
import {budget,measure,reviewFrames} from '../scripts/final-gates.mjs'

test('WP7 rejects missed P95 even at high average FPS and preserves stalls',()=>{
  const trace=Array(420).fill(10)
  trace.fill(18.1,0,22)
  trace[0]=151.4
  const m=measure(trace)
  assert.ok(m.fps>60)
  assert.equal(m.p95,18.1)
  assert.equal(m.long,1)
  assert.equal(m.max,151.4)
  assert.throws(()=>budget('map',m,420),/map/)
  assert.throws(()=>budget('short',measure(Array(420).fill(16.75)),420),/short/)
  assert.throws(()=>budget('card',measure([12]),420),/card/)
  assert.throws(()=>measure([]))
  assert.throws(()=>measure([12,0,NaN]))
  budget('music',measure(Array(420).fill(1000/60)),420)
})

test('WP7 requires a distinct visual finding bound to each of the six current frames',()=>{
  const ids=['tunnel','george','tatum','exit','hub','ui']
  const shots=Object.fromEntries(ids.map((id,i)=>[id,{sha256:String(i).repeat(64)}]))
  const notes=Object.fromEntries(ids.map(id=>[id,{...shots[id],pass:true,note:'Visual inspection of '+id}]))
  reviewFrames(shots,notes)
  assert.throws(()=>reviewFrames(shots,{...notes,ui:undefined}))
  assert.throws(()=>reviewFrames(shots,{...notes,tatum:notes.george}))
  assert.throws(()=>reviewFrames(shots,{...notes,hub:{...notes.hub,note:''}}))
  assert.throws(()=>reviewFrames(shots,{...notes,exit:{...notes.exit,pass:false}}))
})
