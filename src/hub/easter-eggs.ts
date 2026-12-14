import {language} from '../i18n'
import {random} from '../scene/build'
import type {Arena} from '../arena-ui'
import vertex from '../shaders/streamers.vert?raw'
import fragment from '../shaders/streamers.frag?raw'

function streamers(root:HTMLElement,glow:{value:number}){
  const canvas=document.createElement('canvas')
  canvas.id='streamers';canvas.setAttribute('aria-hidden','true');canvas.hidden=true
  root.append(canvas)
  const gl=canvas.getContext('webgl2',{alpha:true,antialias:true,depth:false,powerPreference:'high-performance'})!
  const program=gl.createProgram()!
  for(const [type,source] of [[gl.VERTEX_SHADER,vertex],[gl.FRAGMENT_SHADER,fragment]] as const){
    const shader=gl.createShader(type)!
    gl.shaderSource(shader,source);gl.compileShader(shader)
    if(!gl.getShaderParameter(shader,gl.COMPILE_STATUS))throw Error(gl.getShaderInfoLog(shader)!)
    gl.attachShader(program,shader);gl.deleteShader(shader)
  }
  gl.linkProgram(program)
  if(!gl.getProgramParameter(program,gl.LINK_STATUS))throw Error(gl.getProgramInfoLog(program)!)
  gl.useProgram(program)
  const time=gl.getUniformLocation(program,'clock'),aspect=gl.getUniformLocation(program,'aspect')
  let id=0,epoch=0
  function tick(now:number){
    const t=(now-epoch)*.001
    if(t>5.8){stop();return}
    if(root.classList.contains('rally')){
      glow.value=Math.max(0,Math.min(1,t*8,2.96-t))*(.71-.27*Math.cos(8*t))
    }
    if(canvas.width!==innerWidth*devicePixelRatio||canvas.height!==innerHeight*devicePixelRatio){
      canvas.width=Math.round(innerWidth*devicePixelRatio);canvas.height=Math.round(innerHeight*devicePixelRatio)
      gl.viewport(0,0,canvas.width,canvas.height)
    }
    gl.clear(gl.COLOR_BUFFER_BIT)
    gl.uniform1f(time,t);gl.uniform1f(aspect,innerWidth/innerHeight)
    gl.drawArraysInstanced(gl.TRIANGLE_STRIP,0,14,740)
    id=requestAnimationFrame(tick)
  }
  function stop(){
    cancelAnimationFrame(id);canvas.hidden=true
    glow.value=0
    root.classList.remove('rally')
  }
  return {stop,burst(){
    stop()
    epoch=performance.now()
    canvas.hidden=false
    id=requestAnimationFrame(tick)
  }}
}

// A brief synthetic crowd swell. Several bands and delayed sections of
// applause model the upper bowl and lower rows without loading a media clip.
function stands(){
  let context:AudioContext|undefined,recording:AudioBuffer|undefined
  let playing:AudioBufferSourceNode|undefined
  const rng=random(1806)
  function stop(){
    if(!playing)return
    playing.stop()
    playing=undefined
    void context?.suspend()
  }
  function shout(){
    if(!context||!recording)return
    playing?.stop()
    const ctx=context
    const source=playing=ctx.createBufferSource()
    source.buffer=recording
    source.connect(ctx.destination)
    source.onended=()=>{
      source.disconnect()
      if(playing===source){playing=undefined;void ctx.suspend()}
    }
    void ctx.resume().catch(()=>{})
    source.start()
  }
  async function warm(){
    if(!window.AudioContext)return
    const ctx=new OfflineAudioContext(2,44100*4.5,44100)
    const t=0
    const master=ctx.createGain();master.connect(ctx.destination)
    master.gain.setValueAtTime(.0001,t)
    master.gain.linearRampToValueAtTime(.43,t+.27)
    master.gain.linearRampToValueAtTime(.29,t+1.62)
    master.gain.exponentialRampToValueAtTime(.0001,t+4.35)
    const buf=ctx.createBuffer(1,ctx.sampleRate*2,ctx.sampleRate)
    const data=buf.getChannelData(0)
    for(let i=0;i<data.length;i++)data[i]=2*rng()-1
    for(const [freq,q,loud] of [[470,4,.59],[790,6,.72],[1230,3,.36],[2450,1.5,.18]] as const){
      const source=ctx.createBufferSource(),filter=ctx.createBiquadFilter(),vol=ctx.createGain()
      source.buffer=buf;source.loop=true
      filter.type='bandpass';filter.Q.value=q
      filter.frequency.setValueAtTime(freq*.82,t)
      filter.frequency.linearRampToValueAtTime(freq*1.24,t+.61)
      filter.frequency.linearRampToValueAtTime(freq*.93,t+2.85)
      vol.gain.value=loud;source.connect(filter).connect(vol).connect(master)
      source.start(t+rng()*.12,rng());source.stop(t+4.45)
    }
    for(let i=0;i<34;i++){
      const voice=ctx.createOscillator(),vol=ctx.createGain(),pan=ctx.createStereoPanner()
      const pitch=126+rng()*230,start=t+rng()*.49
      pan.pan.value=2*rng()-1;voice.type='triangle'
      voice.frequency.setValueAtTime(pitch,start)
      voice.frequency.exponentialRampToValueAtTime(pitch*1.48,start+.29)
      voice.frequency.linearRampToValueAtTime(pitch*1.17,start+1.45)
      vol.gain.setValueAtTime(.0001,start);vol.gain.linearRampToValueAtTime(.019,start+.22)
      vol.gain.exponentialRampToValueAtTime(.0001,start+2.1)
      voice.connect(vol).connect(pan).connect(master)
      voice.start(start);voice.stop(start+2.16)
    }
    for(let i=0;i<112;i++){
      const noise=ctx.createBufferSource(),vol=ctx.createGain()
      noise.buffer=buf
      const start=t+.08+rng()*3.7
      vol.gain.setValueAtTime(.07+rng()*.105,start)
      vol.gain.exponentialRampToValueAtTime(.0001,start+.078)
      noise.connect(vol).connect(master)
      noise.start(start,rng(),.089)
    }
    recording=await ctx.startRendering()
    context=new AudioContext()
    await context.suspend()
  }
  return {stop,shout,warm}
}
export function easterEggs(arena:Arena,root:HTMLElement,enter:()=>void){
  const paper=streamers(root,arena.fx.rally),crowd=stands()
  let letters='',typed=0,timer=0,count=0,hat=false,notice=0
  const toast=document.createElement('div')
  toast.id='cheer';toast.role='status';toast.hidden=true;root.append(toast)
  let line:'hat'|'cheer'='cheer'
  function announce(key:'hat'|'cheer'){
    line=key;clearTimeout(notice);toast.hidden=false
    toast.textContent=language.copy.basketball[line]
    notice=window.setTimeout(()=>{toast.hidden=true},2150)
  }
  language.subscribe(()=>{toast.textContent=language.copy.basketball[line]})
  function cancel(){
    count=0;clearTimeout(timer)
  }
  function stop(){
    cancel()
    letters='';paper.stop();crowd.stop();toast.hidden=true
  }
  function key(e:KeyboardEvent){
    if(e.repeat||e.isComposing||e.ctrlKey||e.metaKey||e.altKey||e.key.length!==1)return
    if((e.target as Element)?.closest?.('input,textarea,[contenteditable=true]'))return
    const now=performance.now()
    letters=((now-typed<1400?letters:'')+e.key.toLowerCase()).slice(-6);typed=now
    if(letters==='beatla'){
      letters='';paper.burst();crowd.shout()
      root.classList.add('rally')
      announce('cheer')
    }
  }
  function tap(){
    clearTimeout(timer)
    if(++count===5){
      cancel();hat=true
      arena.actors.cowboy(true)
      announce('hat')
      enter()
    }else timer=window.setTimeout(()=>{cancel();enter()},count===1?350:540)
  }
  function enable(on:boolean){
    stop()
    arena.actors.cowboy(on&&hat)
  }
  return {tap,key,stop,cancel,enable,celebrate:paper.burst,warm:crowd.warm}
}
