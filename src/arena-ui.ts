import { language } from './i18n'
import type {View} from './scene/arena'
import {scoreboard,broadcast} from './intro/presentation'
export type Arena=Awaited<ReturnType<typeof import('./scene/arena').createArena>>
export let stadium:Arena
export let seekPreview: (time:number)=>ReturnType<Arena['intro']>
const seen='razer.entered.v1'
export async function startArena(){
  const $=<E extends HTMLElement=HTMLElement>(selector:string)=>document.querySelector<E>(selector)!
  const canvas=$<HTMLCanvasElement>('#arena'),nav=$('#cameras')
  const angles=$('#angles'),chooser=$<HTMLButtonElement>('#camera')
  const params=new URLSearchParams(location.search)
  const proof=import.meta.env.DEV&&params.has('proof')
  const filmProof=proof&&params.get('proof')==='intro'
  const arenaProof=proof&&!filmProof
  const inspect=proof||params.get('inspect')==='1'||(params.has('view')&&params.get('view')!=='hub')
  if(inspect)document.documentElement.dataset.inspect='true'
  if(arenaProof)document.documentElement.dataset.proof='true'
  const loadStep=scoreboard(),movie=broadcast(),root=$('#garden')
  const enter=$<HTMLButtonElement>('#enter'),replay=$<HTMLButtonElement>('#replay'),skip=$<HTMLButtonElement>('#skip')
  let state:'loading'|'ready'|'playing'|'hub'='loading'
  let failed=false
  const names:View[]=['hub','floor','parquet','basket','hero','face','tunnel','george','tatum','exit','crowd','rafters']
  const buttons=names.map(view=>{
    const b=document.createElement('button')
    b.type='button'
    b.dataset.angle=view
    b.onclick=()=>{show(view);chooser.focus()}
    angles.appendChild(b)
    return b
  })
  language.subscribe((locale,c)=>{
    $('#opening span').textContent=failed?c.loadError:c.loading
    $('#retry').textContent=c.retry
    $('#clock').ariaLabel=c.intro.clock
    $('#enter span').textContent=c.enter
    $('#replay span').textContent=c.replay
    skip.ariaLabel=c.skip
    $('#skip span').textContent=locale==='zh'?'跳过  /  SKIP':'SKIP'
    $('#movie').ariaLabel=c.intro.film
    nav.ariaLabel=locale==='zh'?'切换球馆视角':'Arena cameras'
    chooser.title=locale==='zh'?'切换机位 · 拖动旋转 · 滚轮缩放':'Switch view · Drag to rotate · Scroll to zoom'
    $('#prev').ariaLabel=locale==='zh'?'上个机位':'Previous camera'
    $('#next').ariaLabel=locale==='zh'?'下个机位':'Next camera'
    $('#camera span').textContent=c.views[stadium?.view??'hub']
    buttons.forEach((b,i)=>b.textContent=c.views[names[i]!])
  })
  function toggle(open:boolean){
    angles.hidden=!open
    chooser.setAttribute('aria-expanded',String(open))
  }
  function cycle(by:number){show(names[(names.indexOf(stadium.view)+by+names.length)%names.length]!)}
  chooser.onclick=()=>toggle(angles.hidden)
  $('#prev').onclick=()=>cycle(-1)
  $('#next').onclick=()=>cycle(1)
  document.addEventListener('pointerdown',e=>{if(!nav.contains(e.target as Node))toggle(false)})
  let start=0,sceneOffset=0
  function show(view:View){
    toggle(false)
    start=performance.now()
    sceneOffset=0
    stadium.select(view,view==='george'||view==='tatum'?1.54:0)
    $('#camera span').textContent=language.copy.views[view]
    $('#camera small').textContent=String(names.indexOf(view)+1).padStart(2,'0')+'  /  '+names.length
    buttons.forEach((b,i)=>b.setAttribute('aria-pressed',String(view===names[i])))
  }
  try {
    const [{createArena},{sourceTime,duration,shortDuration,sceneTime},{mountHub}]=await Promise.all([
      import('./scene/arena'),import('./intro/tunnel-timeline'),import('./hub/guide-ui')])
    loadStep()
    const live=await createArena(canvas,loadStep)
    stadium=live
    // Decoded player bitmaps are released on upload. A restored context
    // needs a fresh copy of the original compressed models.
    canvas.addEventListener('webglcontextrestored',()=>location.reload(),{once:true})
    const navigation=await mountHub(live,root,inspect)
    window.addEventListener('pagehide',event=>{
      // Leave a back/forward-cache entry resumable. On a real unload,
      // release the HDR buffers and textures before the next page loads.
      if(event.persisted)return
      live.renderer.setAnimationLoop(null)
      live.renderer.dispose()
      live.renderer.forceContextLoss()
      $<HTMLCanvasElement>('#streamers').getContext('webgl2')?.getExtension('WEBGL_lose_context')?.loseContext()
    })
    let short=false,elapsed=0,last:number|undefined
    function hub(first:View='hub'){
      const previous=state==='playing'?sceneTime(sourceTime(elapsed,short)):0
      state='hub';root.dataset.mode=state
      root.classList.add('live')
      movie.hide();replay.hidden=false
      show(first)
      navigation.setVisible(first==='hub')
      sceneOffset=previous
      if(previous)live.select(first,previous)
    }
    function film(time:number,dt=1/60){
      const result=live.intro(time,dt)
      movie.frame(result.beat)
      return result
    }
    function play(brief:boolean){
      navigation.setVisible(false)
      short=brief;elapsed=0;last=undefined
      state='playing';root.dataset.mode=state
      toggle(false);replay.hidden=true
      root.classList.add('live')
      movie.show()
      film(sourceTime(0,short))
      try{localStorage.setItem(seen,'1')}catch{/* Private browsing. */}
    }
    // Warm both the full arena and the skinned close-up materials, including
    // their reflected variants, before enabling the first interactive frame.
    live.select('hub')
    live.actors.cowboy(true)
    live.locker.set(true)
    live.guides.group.visible=true
    live.draw(0,1)
    live.locker.set(false)
    live.locker.update(1)
    live.actors.cowboy(false)
    live.guides.group.visible=false
    loadStep()
    await new Promise(requestAnimationFrame)
    live.intro(8.53)
    live.intro(13.33)
    live.intro(0)
    if(!inspect){
      // Preparing the five sliding panels takes a few seconds. Keep the
      // exit, centre-court and crane passes resident during that same work.
      // The returning visitor starts with the most expensive crowd shot.
      let preparing=true
      async function primeReturn(){
        const begin=performance.now()
        while(preparing){
          const now=await new Promise<number>(requestAnimationFrame)
          const t=Math.min(shortDuration,Math.max(0,(now-begin)*.0025))
          live.intro(sourceTime(t,true))
        }
      }
      await Promise.all([navigation.warm().finally(()=>{preparing=false}),primeReturn(),movie.warm()])
    }
    // Prime the compositor and the opening camera across actual frame
    // boundaries before the scoreboard reaches zero. Leave the first pose
    // on screen behind the loading panel until the visitor clicks.
    for(let i=6;i>=0;i--){
      await new Promise(requestAnimationFrame)
      live.intro(i/120)
    }
    await new Promise(requestAnimationFrame)
    loadStep()
    if($('#clock').dataset.remaining!=='0')throw Error('Incomplete scene preparation')
    state='ready';root.dataset.mode=state
    $('#opening > span').hidden=true
    enter.hidden=false
    if(proof){
      if(filmProof){
        root.classList.add('live');movie.show()
        root.dataset.mode='playing'
        seekPreview=film
        film(0)
      }else hub()
      return
    }
    const first=params.get('view') as View
    if(names.includes(first))hub(first)
    enter.onclick=()=>{
      let returning=false
      try{returning=localStorage.getItem(seen)==='1'}catch{/* Play full intro. */}
      play(returning)
    }
    replay.onclick=()=>play(false)
    skip.onclick=()=>hub()
    document.addEventListener('visibilitychange',()=>{last=undefined})
    window.addEventListener('resize',()=>live.resize())
    if(inspect){
    canvas.onpointerdown=e=>{if(state==='hub')canvas.setPointerCapture(e.pointerId)}
    canvas.onpointermove=e=>{
      if(state==='hub'&&canvas.hasPointerCapture(e.pointerId))live.adjust(-e.movementX*.002,-e.movementY*.0018,1)
    }
    canvas.onwheel=e=>{e.preventDefault();if(state==='hub')live.adjust(0,0,Math.exp(e.deltaY*.00065))}
    canvas.ondblclick=()=>{if(state==='hub')show(live.view)}
    }
    window.addEventListener('keydown',e=>{
      if(state==='playing'&&e.key==='Escape'){hub();return}
      if(state!=='hub')return
      if(navigation.key(e))return
      if(e.key==='ArrowRight'||e.key==='ArrowLeft'){
        cycle(e.key==='ArrowRight'?1:-1)
      }else if(e.key==='Escape'){
        if(angles.hidden)show('hub')
        else {toggle(false);chooser.focus()}
      }
    })
    live.renderer.setAnimationLoop(now=>{
      if(document.hidden)return
      const dt=last===undefined?0:Math.max(0,(now-last)*.001)
      last=now
      if(state==='playing'){
        elapsed+=dt
        if(elapsed<(short?shortDuration:duration)){
          film(sourceTime(elapsed,short),dt)
          return
        }
        hub()
      }
      if(state==='hub'){
        live.draw(sceneOffset+Math.max(0,(now-start)*.001),dt)
        navigation.frame()
      }
    })
  }catch(error){
    failed=true;console.error(error)
    $('#opening > span').hidden=false;enter.hidden=true
    $('#opening span').textContent=language.copy.loadError
    const retry=$('#retry')
    retry.hidden=false;retry.onclick=()=>location.reload()
  }
}
