import type {Shot} from './tunnel-timeline'
import {announcement} from './announcement'

const get=(s:string)=>document.querySelector<HTMLElement>(s)!
export function scoreboard(){
  const clock=get('#clock')
  const digits=get('#digits'),ticks=get('#ticks')
  const segment=['9,1 52,1 58,7 51,13 10,13 3,7','54,15 60,9 66,15 66,47 60,53 54,47',
    '54,62 60,56 66,62 66,94 60,100 54,94','10,96 51,96 58,102 52,108 9,108 3,102',
    '-4,62 2,56 8,62 8,94 2,100 -4,94','-4,15 2,9 8,15 8,47 2,53 -4,47','10,49 51,49 57,55 51,61 10,61 4,55']
  const shapes=['abcdef','bc','abged','abgcd','fbgc','afgcd','afgecd','abc','abcdefg','abcfgd']
  digits.innerHTML=[0,1].map(i=>`<g transform="translate(${i*78},0) scale(1,.86)">${segment.map(p=>`<polygon points="${p}"/>`).join('')}</g>`).join('')
  ticks.innerHTML=Array.from({length:24},(_,i)=>`<use href="#tick" transform="rotate(${i*15} 160 160)"/>`).join('')
  let left=24
  function display(){
    const str=String(left).padStart(2,'0')
    digits.querySelectorAll('polygon').forEach((el,i)=>{
      const shape=shapes[Number(str[Math.floor(i/7)])]!
      el.classList.toggle('on',shape.includes('abcdefg'[i%7]!))
    })
    ticks.querySelectorAll('use').forEach((el,i)=>el.classList.toggle('on',i<24-left))
    clock.setAttribute('aria-valuenow',String(24-left))
    clock.dataset.remaining=String(left)
  }
  display()
  return ()=>{if(left>0){left--;display()}}
}

export function broadcast(){
  const movie=get('#movie'),cinema=get('#cinema')
  const tag=get('#roster-tag'),sub=get('#subtitle'),lineup=get('#lineup')
  const number=tag.querySelector('b')!,name=tag.querySelector('span')!
  const line2=announcement[0].length,line3=line2+announcement[1].length
  const first=document.createTextNode(''),second=document.createTextNode(''),ending=document.createElement('strong')
  sub.replaceChildren(first,document.createElement('br'),second,ending)
  let previous=''
  // Exercise the translucent, shadowed text pass under the opaque loading
  // screen. A fully opaque caption takes a different compositor path in
  // Chrome and leaves a first-use stall when the announcement fades in.
  async function warm(){
    try{
      for(let i=0;i<16;i++){
        if(i%3===0)first.data=announcement[0].slice(0,1+i/3)
        lineup.style.opacity=String(.2+i/24)
        await new Promise(requestAnimationFrame)
      }
    }finally{
      lineup.style.opacity='0'
      first.data=''
    }
  }
  function frame(s:Shot){
    movie.dataset.flash=String(s.flash)
    cinema.style.setProperty('--scale',String(1-s.rise))
    const show=s.cue&&s.shoulder>.075
    tag.hidden=!show
    if(show&&s.cue){
      if(previous!==s.cue.id){
        previous=s.cue.id
        number.textContent='#'+s.cue.number
        name.textContent=s.cue.name.en.toUpperCase()
        tag.classList.toggle('star',s.star)
      }
      tag.style.opacity=String(Math.min(1,s.shoulder*1.5))
      tag.style.transform=`translateX(${(s.shoulder-1)*1.95}em)`
    }
    lineup.style.opacity=String(s.caption)
    if(s.caption>0){
      const text=s.subtitle
      // Fixed line starts keep the already-announced words in place.
      if(sub.dataset.letters!==String(text.length)){
        first.data=text.slice(0,line2)
        second.data=text.slice(line2,line3)
        ending.textContent=text.slice(line3)
        sub.dataset.letters=String(text.length)
      }
    }
  }
  return {frame,warm,show:()=>{movie.inert=false;movie.hidden=false},hide:()=>{movie.inert=true;movie.hidden=true}}
}
