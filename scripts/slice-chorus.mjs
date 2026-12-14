import { execFileSync } from 'node:child_process'
import { existsSync, mkdirSync, readdirSync, renameSync, rmSync, writeFileSync } from 'node:fs'
import { join, resolve } from 'node:path'
import { assertChorus, cutWindow, encoder, inspect, music, root } from './audio.mjs'

const input = resolve(process.argv[2] ?? join(root, '..', '音频'))
const output = join(root, 'public', 'audio')
const entries = readdirSync(input, { withFileTypes: true }).filter(item => item.isFile() && /\.mp3$/i.test(item.name))
mkdirSync(output, { recursive: true })
const available = {}

for (const track of music.tracks) {
  const { id, title } = track
  const match = entries.filter(item => {
    const stem = item.name.slice(0, -4).replace(/^许嵩\s*-\s*/, '')
    return stem === title.zh
  })
  if (match.length > 1) throw new Error('同名 MP3 不止一份，请保留一个输入版本 ' + title.zh)
  const file = id + '-chorus.mp3'
  const target = join(output, file)
  const { start, end, duration } = cutWindow(track)
  if (match.length) {
    const source = join(input, match[0].name)
    const info = inspect(source)
    if (!info.streams.some(s => s.codec_name === 'mp3') || !(info.duration >= end)) {
      throw new Error('需要时长足够的标准 MP3 文件 ' + title.zh)
    }
    const temp = join(output, '.' + id + '-' + process.pid + '.mp3')
    const filters = [
      'atrim=start=' + start + ':end=' + end,
      'asetpts=PTS-STARTPTS',
      'afade=t=in:st=0:d=' + music.fadeIn,
      'afade=t=out:st=' + (duration - music.fadeOut) + ':d=' + music.fadeOut,
    ]
    try {
      execFileSync(encoder, [
        '-hide_banner', '-loglevel', 'error', '-nostdin', '-y', '-i', source,
        '-map', '0:a:0', '-vn', '-sn', '-dn', '-map_metadata', '-1', '-map_chapters', '-1',
        '-af', filters.join(','), '-c:a', 'libmp3lame', '-b:a', '256k', '-ar', '44100',
        '-id3v2_version', '0', '-write_id3v1', '0', temp,
      ], { windowsHide: true, stdio: 'inherit' })
      assertChorus(temp, track)
      renameSync(temp, target)
    } finally {
      rmSync(temp, { force: true })
    }
  }
  if (existsSync(target)) {
    assertChorus(target, track)
    available[id] = { src: '/audio/' + file, duration }
    console.log(title.zh, match.length ? '已切片' : '沿用已校验切片', start, '→', end, '(' + duration + ' s)')
  } else {
    console.log(title.zh, '音频待放入')
  }
}

writeFileSync(join(output, 'available.json'), JSON.stringify(available, null, 2) + '\n')
