import test from 'node:test'
import assert from 'node:assert/strict'
import { execFileSync } from 'node:child_process'
import { copyFileSync, mkdirSync, mkdtempSync, readFileSync, realpathSync, rmSync, writeFileSync } from 'node:fs'
import { dirname, join } from 'node:path'
import { cutWindow, encoder, music, root } from '../scripts/audio.mjs'

function decode(file) {
  const data = execFileSync(encoder, [
    '-v', 'error', '-i', file, '-f', 'f32le', '-ac', '1', '-ar', '44100', '-',
  ], { maxBuffer: 10_000_000, windowsHide: true })
  return new Float32Array(data.buffer, data.byteOffset, data.byteLength / 4)
}

function rms(samples, time, width = .02) {
  const s = samples.subarray(Math.round(time * 44100), Math.round((time + width) * 44100))
  return Math.sqrt(s.reduce((acc, x) => acc + x * x, 0) / s.length)
}

test('four frozen windows are retained with minimum extra material', () => {
  assert.deepEqual(music.tracks.map(t => [t.id, t.start, t.end]), [
    ['nsy', 111.5, 141], ['sd', 59.5, 86.5], ['rgds', 74, 112], ['sszj', 86.5, 115.5],
  ])
  assert.deepEqual(music.tracks.map(cutWindow), [
    { start:111.3, end:141.3, duration:30 }, { start:58.3, end:88.3, duration:30 },
    { start:74, end:112, duration:38 }, { start:86.1, end:116.1, duration:30 },
  ])
  assert.equal(music.defaultTrack, 'nsy')
  assert.equal(music.fadeIn, 1.2)
  assert.equal(music.fadeOut, 1.8)
})

test('opening excerpt decodes to 30 seconds with quiet edges', () => {
  const samples = decode(join(root, 'public/audio/nsy-chorus.mp3'))
  assert.ok(Math.abs(samples.length / 44100 - 30) < .02)
  const center = rms(samples, 2, 26)
  assert.ok(center > .01)
  assert.ok(rms(samples, 0) < center * .08)
  assert.ok(rms(samples, 29.98) < center * .08)
})

test('batch slicing ignores NCM and adds clips when MP3s arrive', t => {
  // Use isolated inputs and script copies so fixtures can never replace the real clips.
  const base = realpathSync(root)
  const temp = mkdtempSync(join(base, '.audio-test-'))
  t.after(() => {
    if (dirname(realpathSync(temp)) === base) rmSync(temp, { recursive:true, force:true })
  })
  const input = join(temp, 'inputs')
  const entry = join(temp, 'scripts/slice-chorus.mjs')
  const readIndex = () => JSON.parse(readFileSync(join(temp, 'public/audio/available.json'), 'utf8'))
  const run = () => execFileSync(process.execPath, [entry, input], { windowsHide:true })
  for (const path of ['scripts/audio.mjs','scripts/slice-chorus.mjs','src/content/music.json']) {
    mkdirSync(dirname(join(temp, path)), { recursive:true })
    copyFileSync(join(root, path), join(temp, path))
  }
  mkdirSync(input)
  for (const { title } of music.tracks) writeFileSync(join(input, title.zh + '.ncm'), 'ignored')
  run()
  assert.deepEqual(readIndex(), {})
  const tone = join(temp, 'tone.mp3')
  execFileSync(encoder, [
    '-v', 'error', '-f', 'lavfi', '-i', 'sine=frequency=440:duration=145',
    '-metadata', 'title=private', '-b:a', '64k', tone,
  ], { windowsHide:true })
  for (const [i, { title }] of music.tracks.entries()) {
    copyFileSync(tone, join(input, (i % 2 ? '' : '许嵩 - ') + title.zh + '.mp3'))
  }
  run()
  const clips = readIndex()
  assert.deepEqual(Object.keys(clips), music.tracks.map(t => t.id))
  for (const { src, duration } of Object.values(clips)) {
    const samples = decode(join(temp, 'public', src))
    assert.ok(Math.abs(samples.length / 44100 - duration) < .02)
    const peak = rms(samples, 3, .5)
    assert.ok(peak > .01)
    assert.ok(Math.abs(rms(samples, .59) / peak - .5) < .04)
    assert.ok(Math.abs(rms(samples, duration - .91) / peak - .5) < .04)
  }
})
