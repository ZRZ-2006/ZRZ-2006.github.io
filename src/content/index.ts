import zh from './zh.json'
import en from './en.json'
import profile from './profile.json'
import basketball from './basketball.json'
import experience from './experience.json'
import honors from './honors.json'
import music from './music.json'
import projects from './projects.json'
import research from './research.json'
import roster from './roster.json'

export type Locale = 'zh' | 'en'
export type Translation = Readonly<Record<Locale, string>>
export type Section = keyof typeof zh.nav
export const content = { profile, basketball, experience, honors, music, projects, research, roster } as const
export const messages = { zh, en } satisfies Record<Locale, typeof zh>
export const sections = Object.keys(zh.nav) as Section[]
export const contact = {
  email: profile.email,
  mailto: 'mailto:' + profile.email,
  github: 'https://github.com/' + profile.github,
  resume: profile.resume,
  downloadName: profile.downloadName,
} as const

export type Track = (typeof music.tracks)[number]
export type Clip = { src: string; duration: number }
export type AudioIndex = Partial<Record<string, Clip>>

// A missing track has no public URL. Selecting it can still change the record label.
export async function readAudioIndex(): Promise<AudioIndex> {
  const response = await fetch('/audio/available.json', { cache: 'no-cache' })
  if (!response.ok) throw new Error('Audio catalog unavailable')
  const index: AudioIndex = await response.json()
  const clips: AudioIndex = {}
  for (const { id } of music.tracks) {
    const clip = index[id]
    if (clip?.src === '/audio/' + id + '-chorus.mp3' && clip.duration >= 30 && clip.duration <= 40) {
      clips[id] = clip
    }
  }
  return clips
}
