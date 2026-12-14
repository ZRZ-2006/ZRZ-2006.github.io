import {language} from '../i18n'
import {content} from '../content'
import './gallery.css'

type Album='gallery'|'moments'
export function thumbnails(album:Album='gallery'){
  const c=language.copy.basketball
  return `<div class="fan-wall">${content.basketball[album].map((src,i)=>`<button type="button" data-album="${album}" data-photo="${i}" aria-haspopup="dialog">
    <img alt="${album==='gallery'?c.photo:c.moments} ${i+1}" src="${src}"></button>`).join('')}</div>`
}
export function photoViewer(body:HTMLElement){
  const viewer=document.createElement('dialog')
  viewer.id='gallery-viewer'
  viewer.innerHTML=`<div class="gallery-bar"><button class="back-wall" autofocus></button>
    <strong aria-live="polite"></strong><button class="wall-locale"></button></div>
    <div class="gallery-frame"><button data-jump="-1">‹</button><img alt=""><button data-jump="1">›</button></div>
    <div class="gallery-index"></div>`
  document.body.append(viewer)
  const get=(s:string)=>viewer.querySelector<HTMLElement>(s)!
  const img=viewer.querySelector('img')!,back=get('.back-wall'),locale=get('.wall-locale')
  let album:Album='gallery',index=0
  const jump=(delta:number)=>{
    const photos=content.basketball[album],c=language.copy.basketball
    if(!photos.length)return
    index=(index+photos.length+delta)%photos.length
    const title=album==='gallery'?c.gallery:c.moments
    img.src=photos[index]!
    img.alt=(album==='gallery'?c.photo:title)+' '+(index+1)
    viewer.ariaLabel=title
    get('strong').textContent=title+'　 '+(index+1)+' / '+photos.length
    back.textContent='←　'+c.returnToWall
    locale.textContent=language.locale==='zh'?'EN':'中文'
    locale.ariaLabel=language.copy.switchLanguage
    get('[data-jump="-1"]').ariaLabel=c.previous
    get('[data-jump="1"]').ariaLabel=c.next
    get('.gallery-index').innerHTML=photos.map((src,i)=>`<button data-to="${i}" aria-pressed="${i===index}"><img src="${src}" alt="${title} ${i+1}"></button>`).join('')
  }
  language.subscribe(()=>{if(viewer.open)jump(0)})
  body.addEventListener('click',e=>{
    const b=(e.target as Element).closest<HTMLElement>('[data-photo]')
    if(!b)return
    album=b.dataset.album as Album
    index=Number(b.dataset.photo)
    jump(0)
    viewer.showModal()
    back.focus()
  })
  viewer.onclose=()=>body.querySelector<HTMLElement>(`[data-album="${album}"][data-photo="${index}"]`)?.focus({preventScroll:true})
  viewer.onclick=e=>{
    const b=(e.target as Element).closest('button')
    if(b===back||e.target===viewer||e.target===get('.gallery-frame'))viewer.close()
    else if(b===locale)language.set(language.locale==='zh'?'en':'zh')
    else if(b?.dataset.jump)jump(Number(b.dataset.jump))
    else if(b?.dataset.to!==undefined){jump(Number(b.dataset.to)-index);get('[aria-pressed="true"]').focus()}
  }
  viewer.onkeydown=e=>{
    e.stopPropagation()
    if(e.key==='Escape'){e.preventDefault();viewer.close()}
    if(e.key==='ArrowLeft'||e.key==='ArrowRight'){e.preventDefault();jump(e.key==='ArrowLeft'?-1:1)}
  }
  return viewer
}
