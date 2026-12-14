import {content,type AudioIndex,type Track} from '../content'
import {language} from '../i18n'

export function turntable(body:HTMLElement,clips:AudioIndex|null,record:(track?:Track)=>void){
  const {tracks,defaultTrack,artist}=content.music
  const first=tracks.find(t=>t.id===defaultTrack)!
  let track=first,visible=false,blocked=false,failed=false
  let audio:HTMLAudioElement|undefined,context:AudioContext|undefined,analyser:AnalyserNode|undefined
  const spectrum=new Uint8Array(128)
  const mini=document.createElement('button')
  mini.id='mini-player';mini.type='button';mini.hidden=true
  document.getElementById('panel-heading')!.append(mini)
  mini.onclick=()=>{if(audio){audio.muted=!audio.muted;sync()}}
  let raf=0,pass=0
  function playing(){return !!audio&&!audio.paused&&!blocked&&!failed}
  function sync(){
    if(!visible)return
    const deck=body.querySelector<HTMLElement>('.turntable')
    const control=body.querySelector<HTMLButtonElement>('[data-play]')
    if(!control||!deck)return
    const c=language.copy.music,available=!!clips?.[track.id]
    mini.hidden=!available||failed
    mini.ariaPressed=String(!!audio?.muted)
    mini.textContent=audio?.muted?c.unmute:c.mute
    deck.classList.toggle('spinning',playing())
    control.disabled=!available
    control.textContent=!clips||failed?c.error:!available?c.pending:playing()?c.pause:blocked?c.blocked:c.resume
    control.ariaPressed=String(playing())
  }
  function ripple(t:number){
    const ink=body.querySelector('canvas')?.getContext('2d')
    if(ink){
      const tau=Math.PI*2
      ink.clearRect(0,0,920,490)
      for(let n=0;n<6;n++){
        ink.beginPath()
        const amp=(spectrum[n*4+2]??0)/255
        for(let k=0;k<=120;k++){
          const a=k/120*tau
          const r=212+n*16+amp*(4+9*Math.sin(a*12+t*2+n))+3*Math.sin(5*a+t)
          ink.lineTo(369+Math.cos(a)*r,245+Math.sin(a)*r)
        }
        ink.strokeStyle=`rgba(23,95,67,${.125+amp*.16})`
        ink.lineWidth=1+amp*2;ink.closePath();ink.stroke()
      }
      for(let i=0;i<37;i++){
        const a=t*.35+i*2.44,r=243+i*4
        ink.fillStyle='rgba(237,189,78,.94)'
        ink.beginPath();ink.arc(369+Math.sin(a)*r,245+Math.cos(a)*r,1+spectrum[i]!/80,0,tau);ink.fill()
      }
    }
  }
  function tick(){
    if(!visible)return
    if(playing()&&audio){
      const bar=body.querySelector('progress')
      if(bar){
        bar.value=audio.currentTime/(audio.duration||30)
        const seconds=Math.floor(audio.currentTime)
        const n=body.querySelector('output')
        if(n&&n.dataset.at!==String(seconds)){
          n.dataset.at=String(seconds)
          n.textContent='0:'+String(seconds).padStart(2,'0')+' / 0:'+Math.round(audio.duration||clips?.[track.id]?.duration||30)
          body.querySelector<HTMLElement>('.turntable')?.style.setProperty('--groove',String(9+bar.value*12)+'deg')
        }
      }
      analyser?.getByteFrequencyData(spectrum)
      ripple(audio.currentTime)
    }
    raf=requestAnimationFrame(tick)
  }
  function render(){
    const {text,copy}=language,c=copy.music
    // Preserve the media clock, tonearm and current record angle on locale changes.
    const existing=body.querySelector<HTMLElement>('.music')
    if(existing?.dataset.track===track.id){
      existing.querySelector('.song-row small')!.textContent=text(artist)+'　/　'+c.chorus
      existing.querySelector('h3')!.textContent=text(track.title)
      existing.querySelector('.verse')!.textContent=text(track.excerpt)
      existing.querySelector('progress')!.ariaLabel=c.progress
      for(const b of existing.querySelectorAll<HTMLElement>('[data-song]')){
        const song=tracks.find(t=>t.id===b.dataset.song)!
        b.querySelector('b')!.textContent=text(song.title)
        b.querySelector('small')!.textContent=clips?.[song.id]?c.change:c.pending
      }
      sync()
      return
    }
    body.innerHTML=`<div class="music" data-track="${track.id}">
      <div class="turntable" style="--cover:url('${track.cover}')">
        <canvas width="920" height="490" aria-hidden="true"></canvas>
        <div class="vinyl"><div class="sleeve"></div></div>
        <svg viewBox="0 0 920 490" aria-hidden="true">
          <defs>
            <linearGradient id="brass" x2="1" y2=".25"><stop stop-color="#73532a"/><stop offset=".35" stop-color="#f8d286"/><stop offset=".58" stop-color="#fff5c7"/><stop offset=".82" stop-color="#b18843"/><stop offset="1" stop-color="#60492b"/></linearGradient>
          </defs>
          <g fill="#0b6047" opacity=".59">
            <path d="M0 420q16-10 32-31l14 4 6 4 23-34 7-2 14-26 21 15 16-3 17-13 47 35 27-9 18 109H0Z"/>
            <path d="M0 463l25-29 13-8 22 9 16-4 31-12 22 2 18 14 59 9 13 47H0Z" fill="#033925"/>
            <path d="M920 440l-29-36-20-17-28 16-38-41-5-12-15-7-13-19-24 20-8 1-25 17-73 66-84 62h362Z" opacity=".53"/>
          </g>
          <path d="M48 65q41-27 81-13M52 78q36-17 57-10m-29 23 63-4" stroke="#387455" stroke-width="3" fill="none"/>
          <circle cx="757" cy="108" r="52" fill="#153627" stroke="#f1c877" stroke-width="5"/>
          <circle cx="757" cy="108" r="43" fill="url(#brass)"/>
          <g class="tonearm">
            <path d="M787 44L678 291q-10 22-41 31l-67 18" stroke="#352e22" stroke-width="23" fill="none"/>
            <path d="M787 44L678 291q-10 22-41 31l-67 18" stroke="url(#brass)" stroke-width="15" fill="none"/>
            <path d="M765 29l49 22-18 38-48-21Z" fill="#172920" stroke="#dbb56c" stroke-width="4"/>
            <circle cx="757" cy="108" r="20" fill="#0d3f30" stroke="url(#brass)" stroke-width="6"/>
            <path d="M604 310l9 40-69 22-10-43Z" fill="#123127" stroke="#ddb573" stroke-width="5"/>
            <path d="M588 319l7 33m-17-30 6 33" stroke="#e6c87f" stroke-width="3"/>
          </g>
        </svg>
      </div>
      <div class="song-row"><div><small>${text(artist)}　/　${c.chorus}</small><h3>${text(track.title)}</h3></div><button class="action primary" data-play></button></div>
      <div class="duration"><progress max="1" value="0" aria-label="${c.progress}"></progress><output aria-live="off">${clips?.[track.id]?'0:00 / 0:'+Math.round(clips[track.id]!.duration):'—'}</output></div>
      <p class="verse">${text(track.excerpt)}</p>
      <div class="songs">${tracks.filter(t=>t!==track).map(t=>`<button data-song="${t.id}"><img src="${t.cover}" alt=""><b>${text(t.title)}</b><small>${clips?.[t.id]?c.change:c.pending}</small></button>`).join('')}</div></div>`
    if(visible&&audio&&!audio.paused)body.querySelector('.tonearm')?.getBoundingClientRect()
    sync()
  }
  function ensurePlayer(){
    if(audio)return audio
    audio=new Audio()
    audio.loop=true
    audio.onplay=sync;audio.onpause=sync
    audio.onerror=()=>{if(visible&&audio?.hasAttribute('src')){failed=true;sync()}}
    context??=new AudioContext()
    analyser=context.createAnalyser()
    analyser.fftSize=256
    context.createMediaElementSource(audio).connect(analyser).connect(context.destination)
    return audio
  }
  function resume(){
    const token=++pass
    blocked=false
    const player=ensurePlayer()
    void Promise.all([context!.resume(),player.play()]).then(sync,()=>{
      if(token===pass){blocked=true;player.pause();sync()}
    })
    sync()
  }
  function select(t:Track){
    record(t)
    pass++;track=t;failed=false;blocked=false
    audio?.pause()
    const clip=clips?.[t.id]
    if(clip){
      const player=ensurePlayer()
      player.src=clip.src
      resume()
    }
  }
  body.addEventListener('click',e=>{
    if(!visible)return
    const b=(e.target as Element).closest('button')
    if(!b)return
    if(b.dataset.song){
      select(tracks.find(t=>t.id===b.dataset.song)!)
      render()
    }else if(b.hasAttribute('data-play')){
      if(failed){select(track);sync()}
      else if(playing()){audio!.pause();sync()}else resume()
    }
  })
  function start(){visible=true;select(first)}
  // Playback follows the original click. Wait to paint until the drawer
  // moves onscreen, then read the live media clock on the first frame.
  function reveal(){if(visible&&!raf)raf=requestAnimationFrame(tick)}
  function stop(){
    mini.hidden=true
    record()
    pass++;visible=false;cancelAnimationFrame(raf);raf=0
    if(audio){audio.pause();audio.removeAttribute('src');audio.load();audio.muted=false}
    void context?.suspend()
  }
  async function warm(){
    // Initialize the audio device separately from the player. No source,
    // media request or playback until the visitor selects Music.
    if(clips?.[first.id]&&window.AudioContext){
      try{
        context=new AudioContext()
        await context.suspend()
      }catch{context=undefined}
    }
    body.querySelector('.turntable')?.classList.add('spinning')
    const bar=body.querySelector('progress')
    if(bar)bar.value=.05
    const paint=(t:number)=>{
      ripple(t*.001)
      raf=requestAnimationFrame(paint)
    }
    raf=requestAnimationFrame(paint)
  }
  return {start,reveal,stop,render,warm}
}
