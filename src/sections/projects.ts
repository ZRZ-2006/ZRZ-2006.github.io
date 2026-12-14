import {language} from '../i18n'
import {content} from '../content'
import {award,text,linkTo,local,illustration,paragraphs} from './shared'
type Project=(typeof content.projects)[number]
function sketch(project:Project){
  const video=project.id==='jianlan'
  return `<svg class="sketch" aria-hidden="true" viewBox="0 0 214 164">
   <g stroke="currentColor" fill="none" stroke-linecap="round" stroke-width="1.7">
    ${video?`<rect x="30" y="33" width="118" height="78" rx="8"/><rect x="42" y="45" width="118" height="78" rx="8" fill="#055435"/>
      <rect x="54" y="57" width="118" height="78" rx="8" fill="#0c3027"/>
      <path d="M103 76l29 18-29 19Z" fill="#ffdf9b" stroke="#ffdf9b"/>
      <path d="M75 124h75m-67-6v12m83-104v44m-22-22h44"/>
      <circle cx="166" cy="48" r="15" stroke="#ffe09a"/>`:
     Array.from({length:4},(_,i)=>Array.from({length:3},(_,j)=>{
       const x=32+j*50,y=32+i*33
       return `<path opacity=".84" d="M${x} ${y}h50 M${x} ${y}L${x+50} ${32+(i^(j===1?2:1))*33}"/>
        <circle cx="${x}" cy="${y}" r="5" fill="#f5d380" stroke="none"/>${j===2?`<circle cx="182" cy="${y}" r="5" fill="#f5d380" stroke="none"/>`:''}`
     }).join('')).join('')}
   </g></svg>`
}
export function projectPanel(selected:string){
  const c=language.copy.projects,p=content.projects.find(p=>p.id===selected)
  if(!p)return `<div class="plays">${content.projects.map((t,i)=>{
    const a=award(t.award)
    return `<article class="play">
      <div class="cover">${sketch(t)}<em>0${i+1}</em></div>
      <div><time>${a.date}　 /　 ${language.copy.honors.prize}</time><h4>${text(t.title)}</h4>
      <p>${text(t.summary)}</p>
      <button class="action" data-project="${t.id}">${c.details}　→</button>
      ${linkTo('honors',t.award,c.awards)}</div></article>`
  }).join('')}</div>`
  const a=award(p.award),extra=(['hardware','software','speedup'] as const)
  return `<div class="play-detail">
    <button class="jump" data-project="">←　${c.list}</button>
    <div class="cover">${sketch(p)}<div>${p.id==='jianlan'?c.video+'　→　'+c.signal+'　→　'+c.detection:c.butterfly+'　→　'+c.speed}</div></div>
    <h3>${text(p.title)}</h3><p>${text(p.summary)}</p>
    ${p.images.map(src=>illustration(src,text(p.title))).join('')}${paragraphs(p.details)}
    ${extra.map(key=>p[key]!=null?`<h4>${c[key]}</h4><p>${local(p[key])}</p>`:'').join('')}
    <article><time>${c.competition}　 /　 ${a.date}</time><h4>${text(a.title)}</h4>
    ${linkTo('honors',a.id,c.awards)}</article>
    </div>`
}
