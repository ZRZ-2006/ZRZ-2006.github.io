import {test,after} from 'node:test'
import assert from 'node:assert/strict'
import {createServer} from 'vite'
const vite=await createServer({configFile:false,cacheDir:'.local/section-tests',
  server:{middlewareMode:true,watch:null,hmr:false,ws:false},optimizeDeps:{noDiscovery:true,include:[]}})
globalThis.document={documentElement:{},querySelector:()=>null}
after(async()=>{await vite.close();delete globalThis.document})
const get=(file)=>vite.ssrLoadModule('/src/'+file+'.ts')
const {language}=await get('i18n')
const {content}=await get('content/index')
const [{researchPanel},{projectPanel},{honorsPanel},{experiencePanel},{basketballPanel},{resumePanel},{playerCard}]=
  await Promise.all(['research','projects','honors','experience','basketball','resume-locker','about'].map(name=>get('sections/'+name)))
for(const lang of ['zh','en']){
  test(lang+' • every award has a selectable banner and matching cross-link',()=>{
    language.set(lang)
    for(const a of content.honors){
      const markup=honorsPanel(a.id)
      assert.equal(markup.match(/data-award=/g).length,7)
      assert.equal(markup.match(/aria-pressed="true"/g).length,1)
      assert.ok(markup.includes(a.title[lang]))
      if(a.project){
        assert.ok(markup.includes('data-ref="'+a.project+'"'))
        const project=projectPanel(a.project)
        assert.ok(project.includes('data-ref="'+a.id+'"'))
        assert.doesNotMatch(project,/null|undefined|NaN/)
      }
    }
    for(const [i,m] of content.experience.timeline.entries()){
      const html=experiencePanel('shanghai',i)
      for(const id of m.awards??[])assert.ok(html.includes('data-ref="'+id+'"'))
      assert.ok(html.includes('data-ref="rmsi-paper"'))
    }
  })
  test(lang+' • both tactics, bio, gallery and résumé actions retain the locked data',()=>{
    language.set(lang)
    for(let lane=0;lane<2;lane++){
      const h=researchPanel('routing',lane)
      assert.ok(h.includes('data-lane="'+lane+'" aria-pressed="true"'))
      assert.equal(h.match(/<article/g).length,5)
      assert.match(h,/ICASSP 2027 · Under Review/)
      assert.doesNotMatch(h,/审稿打分|review score/i)
    }
    const b=basketballPanel()
    assert.equal(b.match(/data-photo=/g).length,4)
    assert.ok(b.includes(language.copy.basketball.moments))
    for(const side of [true,false]){
      const front=playerCard(side)
      assert.ok(front.includes(content.profile.bio[lang][0]))
      assert.doesNotMatch(front,/badge|OVR|总评|徽章/)
      const kit=resumePanel(side)
      assert.ok(kit.includes('download="简历-张瑞泽.pdf"'))
      assert.ok(kit.includes(side?language.copy.resume.close:language.copy.resume.open))
    }
  })
}
