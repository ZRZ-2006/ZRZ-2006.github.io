import test from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync, readdirSync } from 'node:fs'

const dir = new URL('../src/content/', import.meta.url)
const load = name => JSON.parse(readFileSync(new URL(name + '.json', dir), 'utf8'))
const zh = load('zh'), en = load('en')
const profile = load('profile'), research = load('research')
const projects = load('projects'), honors = load('honors'), experience = load('experience')

test('all interface strings and localized data have both languages', () => {
  function parallel(a, b) {
    if (typeof a === 'string') {
      assert.ok(a.trim() && typeof b === 'string' && b.trim())
      return
    }
    assert.deepEqual(Object.keys(a).sort(), Object.keys(b).sort())
    for (const k of Object.keys(a)) parallel(a[k], b[k])
  }
  parallel(zh, en)
  for (const file of readdirSync(dir).filter(x => x.endsWith('.json'))) {
    JSON.parse(readFileSync(new URL(file, dir)), (_, val) => {
      if (val && typeof val === 'object' && ('zh' in val || 'en' in val)) parallel(val.zh, val.en)
      return val
    })
  }
})

test('navigation labels, tunnel positions, and team banners match the baseline', () => {
  assert.deepEqual(Object.values(zh.nav), ['关于我','科研','竞赛项目','获奖情况','实习经历','关于音乐','关于篮球','简历'])
  assert.deepEqual(Object.values(en.nav), ['ABOUT ME','RESEARCH','PROJECTS','HONORS','EXPERIENCE','MUSIC','BASKETBALL','RESUME'])
  assert.deepEqual(load('roster').map(p => [p.number, p.side, p.offset, p.star]), [
    [9,1,7.5,false],[11,-1,11.4,false],[30,1,15.3,false],[88,-1,19.2,false],[13,-1,23.8,true],[0,1,27.6,true],
  ])
  const basketball = load('basketball')
  assert.equal(basketball.gallery.length, 4)
  assert.equal(new Set(basketball.championships).size, 18)
  assert.equal(basketball.championships.at(-1), 2024)
})

test('player details, six attributes and public contact fields stay fixed', () => {
  assert.deepEqual([profile.number,profile.position,profile.heightCm,profile.heightImperial,profile.weightKg,profile.hand.en], [0,'PF',184,"6'0½\"",76,'Right'])
  assert.deepEqual(profile.ratings.map(r => [r.label.zh, r.label.en, r.score]), [
    ['幽默感','Humor',94],['抗压心态','Composure',91],['好奇心','Curiosity',96],
    ['执行力','Hustle',92],['熬夜续航','Night Stamina',97],['学习速度','Learning IQ',93],
  ])
  assert.doesNotMatch(JSON.stringify(profile), /ovr|overall|badge|徽章|总评|phone|mobile/i)
  assert.equal(profile.email, 'ruizezhang@hust.edu.cn')
  assert.equal(profile.github, 'ZRZ-2006')
  assert.equal(profile.resume, '/resume.pdf')
  assert.equal(profile.downloadName, '简历-张瑞泽.pdf')
})

test('seven honors link to the correct two projects and the timeline', () => {
  assert.equal(honors.length, 7)
  assert.equal(new Set(honors.map(item => item.id)).size, 7)
  assert.equal(projects.length, 2)
  for (const project of projects) {
    const award = honors.find(item => item.id === project.award)
    assert.equal(award.project, project.id)
  }
  assert.equal(experience.internships.length, 2)
  assert.deepEqual(experience.timeline.flatMap(item => item.awards ?? []).sort(), honors.map(item => item.id).sort())
})

test('academic status is explicit, with only the approved publication fields', () => {
  assert.equal(research.topics.length, 3)
  assert.deepEqual(research.publications, [
    { id:'rmsi', title:'RMSI-Stereo: Reliability-Aware Monocular-Stereo Interaction for Generalizable Stereo Matching',
      role:{ zh:'第一作者', en:'First Author' }, venue:'ICASSP 2027', status:'Under Review' },
    { id:'dllm', title:'DLLM Alignment Paper', venue:'ACL 2027', status:'In Preparation' },
  ])
})
