import {contact,content,readAudioIndex,type Section,type Track} from '../content'
import {language} from '../i18n'
import {playerCard} from '../sections/about'
import {turntable} from '../sections/music-turntable'
import {photoViewer} from '../sections/gallery'
import {basketballPanel} from '../sections/basketball'
import {experiencePanel} from '../sections/experience'
import {honorsPanel} from '../sections/honors'
import {projectPanel} from '../sections/projects'
import {researchPanel} from '../sections/research'
import {resumePanel} from '../sections/resume-locker'
import './panels.css'
import '../sections/wings.css'
import '../sections/sections.css'

type Sections={
  travel:(id:Section,ref?:string)=>void
  record:(track?:Track)=>void
  celebrate:()=>void
  locker:{open:boolean,set:(open:boolean)=>void}
}
export async function panelHost(panel:HTMLElement,{travel,record,celebrate,locker}:Sections){
  const clips=await readAudioIndex().catch(()=>null)
  const heading=panel.querySelector('#panel-name')!
  const scroll=panel.querySelector<HTMLElement>('#panel-scroll')!
  const body=panel.querySelector<HTMLElement>('#panel-body')!
  const music=turntable(body,clips,record)
  const viewer=photoViewer(body)
  let current:Section|null=null,side=false,selected='',milestone=0,lane=1
  function render(){
    if(!current)return
    const saved=scroll.scrollTop
    heading.textContent=language.copy.nav[current]
    switch(current){
      case 'about': body.innerHTML=playerCard(side);break
      case 'music': music.render();break
      case 'research':body.innerHTML=researchPanel(selected,lane);break
      case 'projects':body.innerHTML=projectPanel(selected);break
      case 'honors':body.innerHTML=honorsPanel(selected);break
      case 'experience':body.innerHTML=experiencePanel(selected,milestone);break
      case 'basketball':body.innerHTML=basketballPanel();break
      case 'resume':body.innerHTML=resumePanel(locker.open);break
    }
    scroll.scrollTop=saved
  }
  language.subscribe(render)
  function refresh(selector:string,top=false){
    const keyboard=document.activeElement?.matches(':focus-visible')
    render()
    if(top)scroll.scrollTop=0
    const target=body.querySelector<HTMLElement>(selector)
    if(keyboard)target?.focus({preventScroll:true})
    if(!top)target?.scrollIntoView({block:'nearest',behavior:'instant'})
  }
  function door(){
    if(current!=='resume')return
    locker.set(!locker.open);refresh('[data-door]')
  }
  function flip(){
    side=!side
    body.querySelector('.player-card')!.classList.toggle('back',side)
    body.querySelectorAll<HTMLElement>('.player-face').forEach((face,i)=>face.inert=side!==(i===1))
    const b=body.querySelector('[data-flip]')!
    b.setAttribute('aria-pressed',String(side))
    b.textContent=side?language.copy.about.front:language.copy.about.flip
  }
  body.addEventListener('pointermove',e=>{
    if(current!=='about')return
    const surface=(e.target as Element).closest<HTMLElement>('.player-frame')
    if(!surface)return
    const rect=surface.getBoundingClientRect()
    const x=(e.clientX-rect.x)/rect.width-.5,y=(e.clientY-rect.y)/rect.height-.5
    surface.style.setProperty('--lean',`rotateY(${x*8}deg) rotateX(${-y*7}deg)`)
    surface.style.setProperty('--shine',String(50+x*91)+'%')
  })
  body.addEventListener('pointerout',e=>{
    const surface=(e.target as Element).closest<HTMLElement>('.player-frame')
    if(surface&&!surface.contains(e.relatedTarget as Node))surface.removeAttribute('style')
  })
  body.addEventListener('click',async e=>{
    if(!current)return
    const target=e.target as Element,b=target.closest('button')
    if(current==='about'&&target.closest('.player-frame')&&!window.getSelection()?.toString()){flip();return}
    if(!b)return
    const d=b.dataset
    if(d.destination){travel(d.destination as Section,d.ref);return}
    if('flip' in d)flip()
    if('celebrate' in d)celebrate()
    if('door' in d)door()
    if(d.topicId){
      selected=d.topicId===selected?'':d.topicId
      refresh(`[data-topic-id="${d.topicId}"]`)
    }
    if(d.lane){lane=Number(d.lane);refresh(`button[data-lane="${lane}"]`)}
    if(d.project!==undefined){
      const old=selected;selected=d.project
      refresh(`[data-project="${selected?'':old}"]`,true)
    }
    if(d.award){selected=d.award;refresh(`[data-award="${selected}"]`)}
    if(d.intern){selected=selected===d.intern?'':d.intern;refresh(`[data-intern="${d.intern}"]`)}
    if(d.milestone){
      milestone=Number(d.milestone)
      refresh(`[data-milestone="${milestone}"]`)
      body.querySelector('.milestones .selected')?.scrollIntoView({block:'nearest'})
    }
    if('copy' in d){
      try{await navigator.clipboard.writeText(contact.email);b.textContent=language.copy.resume.copied}
      catch{b.textContent=language.copy.resume.copyError}
    }
  })
  function defaults(id:Section){
    return id==='honors'?content.honors[0]!.id:id==='research'?'routing':id==='experience'?'baai':''
  }
  function mount(id:Section,ref?:string){
    current=id;side=false;selected=ref||defaults(id);milestone=0;lane=1
    panel.dataset.section=id
    panel.hidden=false;panel.inert=true
    if(id==='music')music.start()
    render()
    scroll.scrollTop=0
    if(id==='research'&&ref?.endsWith('-paper'))scroll.scrollTop=scroll.scrollHeight
  }
  function close(){
    if(viewer.open)viewer.close()
    if(current==='music')music.stop()
    if(current==='resume')locker.set(false)
    current=null
    panel.inert=true;panel.classList.remove('shown')
  }
  function key(){
    if(current==='projects'&&selected){
      const old=selected;selected=''
      refresh(`[data-project="${old}"]`,true)
      return true
    }
    return false
  }
  function clear(){
    panel.hidden=true;body.replaceChildren();delete panel.dataset.section
    heading.textContent=''
  }
  async function warm(){
    // Rasterize each illustrated panel behind the scoreboard. Wait for
    // WebGL warmup first so its shader work cannot skip the moving tiles.
    const paint=()=>new Promise(requestAnimationFrame)
    panel.classList.add('preflight')
    panel.hidden=false
    panel.inert=true
    for(const id of ['honors','resume','basketball','about','music'] as const){
      current=id;selected=defaults(id);render()
      panel.dataset.section=id
      if(id==='music')await music.warm()
      await Promise.all([...body.querySelectorAll('img')].map(i=>i.decode().catch(()=>{})))
      await document.fonts.ready
      await paint();await paint()
      panel.classList.add('shown')
      await paint()
      await Promise.allSettled(panel.getAnimations().map(a=>a.finished))
      await paint();await paint()
      panel.classList.remove('shown')
      await paint()
    }
    await paint()
    close();clear()
    panel.classList.remove('preflight')
  }
  return {mount,close,clear,warm,door,key,
    approach(){
      if(!panel.classList.contains('shown')){
        panel.classList.add('shown')
        if(current==='music')music.reveal()
      }
    },
    reveal(){panel.classList.add('shown');panel.inert=false}}
}
