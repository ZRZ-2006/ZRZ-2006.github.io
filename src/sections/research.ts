import {language} from '../i18n'
import {content} from '../content'
import {text,illustration,paragraphs,linkTo} from './shared'

function routes(path:number){
  const c=language.copy.research
  return `<div class="route-board" data-lane="${path}">
    <svg viewBox="0 0 660 182" aria-hidden="true">
      <g fill="none" stroke="currentColor" stroke-width="2">
        <path d="M20 0V182M640 0V182M330 0V182M20 36H96V146H20M640 36H564V146H640"/>
        <circle cx="330" cy="91" r="62"/><circle cx="95" cy="91" r="54"/><circle cx="565" cy="91" r="54"/>
        <path d="M20 10H80C294 6 294 178 80 172H20M640 10H580C366 6 366 178 580 172H640"/>
      </g>
      <g fill="none" stroke-width="3" stroke-dasharray="7 6" stroke-linecap="round">
        <path d="M91 91H263" stroke="#fae7b0"/>
        <path d="M263 91 C361 91 364 42 502 42" class="path-a"/>
        <path d="M263 91 C361 91 364 140 502 140" class="path-b"/>
      </g>
      <circle class="play-ball" r="9" fill="#ffca65" stroke="#fff7d3" stroke-width="3">
        <animateMotion dur="2.35s" repeatCount="indefinite" path="M91 91H263 C361 91 364 ${path?140:42} 502 ${path?140:42}"/>
      </circle>
    </svg>
    <b>${c.query}</b><b>${c.route}</b>
    <button data-lane="0" aria-pressed="${!path}">${c.reference}</button>
    <button data-lane="1" aria-pressed="${!!path}">${c.alternate}</button>
  </div><div class="route-note"><small>${c.play}</small><span>${path?c.alt:c.ref}</span></div>`
}
export function researchPanel(selected:string,lane:number){
  const {research:r}=content,c=language.copy.research
  return `<div class="lab">
    <div class="section-line"><h3>${c.topics}</h3><small>AI SAFETY</small></div>
    ${r.topics.map((t,i)=>`<article class="lab-topic" data-topic="${t.id}">
      <button class="fold" data-topic-id="${t.id}" aria-expanded="${selected===t.id}"><em>0${i+1}</em><span><small>${text(t.status)}</small><b>${text(t.title)}</b></span></button>
      <div class="fold-body" ${selected===t.id?'':'hidden'}>
        <p>${text(t.summary)}</p>
        ${i===0?routes(lane):i===2?linkTo('experience','baai',language.copy.nav.experience):''}
        ${t.diagram?illustration(t.diagram,text(t.title)):''}${paragraphs(t.equations)}${paragraphs(t.results)}
      </div></article>`).join('')}
    <div class="section-line"><h3>${c.publications}</h3></div>
    ${r.publications.map(p=>`<article class="paper ${selected===p.id+'-paper'?'spot':''}" data-paper="${p.id}"><small>${p.venue} · ${p.status}${p.role?' · '+text(p.role):''}</small>
      <h4>${p.title}</h4></article>`).join('')}
    <p class="more">${c.more}</p></div>`
}
