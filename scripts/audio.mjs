import { execFileSync } from 'node:child_process'
import { readFileSync } from 'node:fs'
import { fileURLToPath } from 'node:url'
import ffmpeg from '@ffmpeg-installer/ffmpeg'
import ffprobe from '@ffprobe-installer/ffprobe'

export const root = fileURLToPath(new URL('../', import.meta.url))
export const music = JSON.parse(readFileSync(new URL('../src/content/music.json', import.meta.url), 'utf8'))
export const encoder = process.env.FFMPEG_PATH || ffmpeg.path

export function inspect(file) {
  const data = execFileSync(process.env.FFPROBE_PATH || ffprobe.path, [
    '-v', 'error', '-of', 'json', '-show_entries',
    'stream=codec_name,codec_type,sample_rate,channels:format=duration:format_tags', file,
  ], { windowsHide: true })
  const { streams, format } = JSON.parse(data)
  return { duration: Number(format.duration), streams, tags: format.tags ?? {} }
}

// Preserve the entire requested interval. Distribute only the missing time in
// the same proportion as the fade lengths, with no tempo or pitch change.
export function cutWindow({ start, end }) {
  if (!(start >= 0 && end > start && end - start <= 40)) throw new Error('Invalid chorus interval')
  const extra = Math.max(0, 30 - (end - start))
  const lead = Math.min(start, extra * music.fadeIn / (music.fadeIn + music.fadeOut))
  const round = n => Math.round(n * 1000) / 1000
  return { start: round(start - lead), end: round(end + extra - lead), duration: round(end - start + extra) }
}

export function assertChorus(file, track) {
  const data = inspect(file)
  if (data.streams.length !== 1 || data.streams[0].codec_name !== 'mp3' ||
      !Number.isFinite(data.duration) || Math.abs(data.duration - cutWindow(track).duration) > 0.08 ||
      Object.keys(data.tags).some(k => k.toLowerCase() !== 'encoder')) {
    throw new Error('Invalid audio, duration or metadata in ' + track.id)
  }
  return data
}
