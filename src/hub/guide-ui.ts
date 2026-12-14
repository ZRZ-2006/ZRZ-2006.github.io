import {sections,type Section} from '../content'
import {language} from '../i18n'
import type {Arena} from '../arena-ui'
import {panelHost} from './panel-host'
import {easterEggs} from './easter-eggs'
import './hub.css'

const icons:Record<Section,string>={
  about:'M16 7a4 4 0 1 1-8 0 4 4 0 1 1 8 0M4 21v-1a7 6 0 0 1 7-6h2a7 6 0 0 1 7 6v1z',
  research:'M21 12c0 2.6-4 4.6-9 4.6s-9-2-9-4.6 4-4.6 9-4.6 9 2 9 4.6ZM16.5 4.2c2.3 1.3 2 5.8-.5 10.1s-6.2 6.8-8.5 5.5-2-5.8.5-10.1 6.2-6.8 8.5-5.5ZM7.5 4.2c2.3-1.3 6 1.2 8.5 5.5s2.8 8.8.5 10.1-6-1.2-8.5-5.5S5.2 5.5 7.5 4.2Z',
  projects:'M3 4l4 4M7 4 3 8m13 9 4 4m0-4-4 4M8 18a2.5 2.5 0 1 1-5 0 2.5 2.5 0 1 1 5 0ZM10 16c6-1 3-8 10-11m-5-1 5 1-1 5',
  honors:'M6 3h12v5c0 4.5-2.8 7-6 7s-6-2.5-6-7ZM6 5H2q0 6 5 6m11-6h4q0 6-5 6m-5 4v5m-4 1h8',
  experience:'M4 7h16q2 0 2 2v9q0 2-2 2H4q-2 0-2-2V9q0-2 2-2ZM8 7V5a2 2 0 0 1 2-2h4a2 2 0 0 1 2 2v2M2 11q10 5 20 0M12 13v3',
  music:'M21.8 12a9.8 9.8 0 1 1-19.6 0 9.8 9.8 0 0 1 19.6 0ZM15 12a3 3 0 1 1-6 0 3 3 0 0 1 6 0Zm-9.6 0A6.6 6.6 0 0 1 12 5.4m6.6 6.6a6.6 6.6 0 0 1-6.6 6.6',
  basketball:'M22 12A10 10 0 1 1 2 12a10 10 0 0 1 20 0ZM5 5l14 14M5 19 19 5M2 11a9.5 9.5 0 0 1 11 11m-2-20a9.5 9.5 0 0 0 11 11',
  resume:'M5 2h9l5 5v15H5zM14 2v6h5M8 12h8m-8 4h6'
}
export const icon=(id:Section)=>`<svg viewBox="0 0 24 24" aria-hidden="true"><path d="${icons[id]}"/></svg>`
export async function mountHub(arena:Arena,root:HTMLElement,inspect:boolean){
  const {guides,flight,camera,renderer}=arena
  const canvas=renderer.domElement
  const el=(id:string)=>document.getElementById(id)!
  const pins=el('guides'),hint=el('hub-hint'),timeout=el('timeout')
  let pending:{id:Section,ref?:string}|null=null
  const eggs=easterEggs(arena,root,()=>open('about'))
  const panel=await panelHost(el('drawer'),{
    travel:(id,ref)=>{pending={id,ref};leave()},record:arena.roof.record,
    locker:arena.locker,celebrate:eggs.celebrate
  })
  let shown=false,down:({x:number,y:number,id:number,dragged:boolean})|null=null
  let last:Section='about',keyboard=false
  let mode:'off'|'map'|'in'|'detail'|'out'='off'
  const entries=sections.map(id=>{
    const button=document.createElement('button')
    button.type='button';button.className='pin'
    button.dataset.zone=id
    button.setAttribute('aria-controls','drawer')
    button.innerHTML=icon(id)+'<span></span>'
    const stem=document.createElement('div'),tip=document.createElement('div')
    stem.className='leader';tip.className='terminal'
    if(id==='honors'){stem.classList.add('gold');tip.classList.add('gold')}
    pins.append(stem,tip,button)
    button.onpointerenter=()=>{keyboard=false;mark(id)}
    button.onpointerleave=()=>{if(guides.active===id)mark(null)}
    button.onfocus=()=>{if(button.matches(':focus-visible')){keyboard=true;mark(id)}}
    button.onblur=()=>{if(keyboard)mark(null)}
    button.onclick=event=>{keyboard=event.detail===0;open(id)}
    return {button,stem,tip,id,text:button.lastElementChild!,point:guides.points[id]}
  })
  language.subscribe((_,c)=>{
    for(const {id,text} of entries)text.textContent=c.nav[id]
    hint.querySelector('span')!.textContent=c.arena.hint
    pins.ariaLabel=c.arena.hint
    timeout.title=c.return
    el('reset-angle').title=c.arena.reset
    el('reset-angle').ariaLabel=c.arena.reset
  })
  function mark(id:Section|null){
    if(guides.active===id)return
    guides.highlight(id)
    for(const e of entries){
      const hot=e.id===id
      for(const n of [e.button,e.stem,e.tip])n.classList.toggle('hot',hot)
    }
    canvas.classList.toggle('pointing',!!id)
  }
  function switchMode(next:typeof mode){
    const prev=mode
    mode=next;root.dataset.screen=mode
    const map=mode==='map'
    arena.mascot.enable(map)
    if(!map)canvas.classList.remove('pointing')
    if(!map){mark(null);down=null;canvas.classList.remove('orbiting')}
    guides.group.visible=map
    pins.hidden=!map;hint.hidden=!map
    timeout.hidden=map||mode==='off'||mode==='out'
    timeout.inert=timeout.hidden
    if(mode==='in')timeout.focus({preventScroll:true})
    if(mode==='detail')panel.reveal()
    if(map&&prev==='out'&&keyboard)entries.find(e=>e.id===last)!.button.focus({preventScroll:true})
  }
  function setVisible(value:boolean){
    shown=value&&!inspect
    eggs.enable(shown)
    if(!shown){pending=null;panel.close();panel.clear()}
    flight.enable(shown)
    switchMode(shown?'map':'off')
  }
  function open(id:Section,ref?:string){
    if(!shown||mode!=='map')return
    eggs.cancel()
    last=id
    flight.enter(id);panel.mount(id,ref)
    switchMode('in')
  }
  function leave(){
    if(!flight.id||flight.returning)return
    eggs.stop();flight.leave();panel.close()
    switchMode('out')
  }
  function reset(){
    eggs.cancel()
    flight.pointer.set(0,0)
    arena.select('hub')
  }
  timeout.onclick=leave
  el('reset-angle').onclick=reset
  function key(e:KeyboardEvent){
    if(!shown)return false
    eggs.key(e)
    if(e.key==='Escape'){
      e.preventDefault()
      if(mode==='detail'&&panel.key())return true
      pending=null
      if(flight.id)leave()
      else reset()
    }
    if(e.key==='Tab'||e.key==='Escape')keyboard=true
    return true
  }
  function frame(){
    if(!shown)return
    if(mode==='in'&&flight.amount>=.66)panel.approach()
    if(mode==='in'&&flight.amount===1)switchMode('detail')
    if(mode==='out'&&!flight.id){
      panel.clear()
      switchMode('map')
      if(pending){const {id,ref}=pending;pending=null;open(id,ref);return}
      guides.step(camera,performance.now()*.001,0)
    }
    if(mode!=='map')return
    const w=innerWidth,h=innerHeight,scale=Math.min(w/1920,h/1080)
    const dx=w*.5-960*scale,dy=h*.5-540*scale
    for(const {button,stem,tip,point} of entries){
      const x=point.pin.x*scale+dx,y=point.pin.y*scale+dy
      const a=point.tip.x*scale+dx,b=point.tip.y*scale+dy
      const move=`translate3d(${a.toFixed(2)}px,${b.toFixed(2)}px,0)`
      button.style.transform=`translate3d(${x.toFixed(2)}px,${y.toFixed(2)}px,0) translate(-50%,-50%)`
      tip.style.transform=move+' translate(-50%,-50%)'
      stem.style.transform=move+` rotate(${Math.atan2(y-b,x-a).toFixed(5)}rad) scaleX(${Math.hypot(x-a,y-b).toFixed(2)})`
    }
  }
  function at(e:PointerEvent){
    return guides.pick(camera,e.clientX/innerWidth,e.clientY/innerHeight)
  }
  function cabinet(e:PointerEvent){
    return arena.locker.pick(camera,e.clientX/innerWidth,e.clientY/innerHeight)
  }
  canvas.addEventListener('pointerdown',e=>{
    if(mode==='detail'&&flight.id==='resume'&&e.isPrimary&&!e.button){
      const hit=cabinet(e)
      if(hit==='door')panel.door()
      if(hit==='preview')el('drawer').querySelector<HTMLAnchorElement>('[data-preview]')?.click()
      return
    }
    if(mode!=='map'||!e.isPrimary||e.button!==0)return
    down={x:e.clientX,y:e.clientY,id:e.pointerId,dragged:false}
    canvas.setPointerCapture(e.pointerId)
  })
  canvas.addEventListener('pointermove',e=>{
    if(mode==='detail'&&flight.id==='resume'){
      canvas.classList.toggle('pointing',!!cabinet(e))
      return
    }
    if(mode!=='map'||!e.isPrimary)return
    keyboard=false
    if(down&&down.id===e.pointerId){
      if(Math.hypot(e.clientX-down.x,e.clientY-down.y)>5)down.dragged=true
      if(down.dragged){
        mark(null);canvas.classList.add('orbiting')
        arena.adjust(-e.movementX*.002,-e.movementY*.0018,1)
      }
      return
    }
    const hit=at(e)
    mark(hit)
    if(!hit)flight.pointer.set(e.clientX/innerWidth*2-1,1-e.clientY/innerHeight*2)
  })
  canvas.addEventListener('pointerup',e=>{
    if(!down||e.pointerId!==down.id)return
    const drag=down.dragged||Math.hypot(e.clientX-down.x,e.clientY-down.y)>5
    down=null;canvas.classList.remove('orbiting')
    if(mode==='map'&&!drag){
      const hit=at(e)
      if(hit==='about')eggs.tap()
      else if(hit)open(hit)
    }
  })
  canvas.addEventListener('lostpointercapture',()=>{down=null;canvas.classList.remove('orbiting')})
  canvas.addEventListener('pointerleave',()=>{if(!keyboard)mark(null)})
  canvas.addEventListener('dblclick',e=>{
    if(mode==='map'&&!guides.pick(camera,e.clientX/innerWidth,e.clientY/innerHeight))reset()
  })
  canvas.addEventListener('wheel',e=>{
    if(mode!=='map')return
    e.preventDefault()
    arena.adjust(0,0,Math.exp(e.deltaY*.00065))
    mark(null)
  },{passive:false})
  async function warm(){await Promise.all([panel.warm(),eggs.warm()])}
  return {frame,key,setVisible,warm}
}
