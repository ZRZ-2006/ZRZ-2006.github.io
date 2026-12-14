import {language} from '../i18n'
import {content} from '../content'
import {text,award,linkTo,paragraphs} from './shared'
export function experiencePanel(selected:string,milestone:number){
  const {experience}=content,c=language.copy.experience
  return `<div class="journey">
   <div class="section-line"><h3>${c.internships}</h3><small>2026</small></div>
   ${experience.internships.map(t=>`<article class="internship ${selected===t.id?'spot':''}">
    <button class="fold" data-intern="${t.id}" aria-expanded="${selected===t.id}"><span>
    <time>${text(t.dates)}　 /　 ${text(t.role)}</time><b>${text(t.org)}</b></span></button>
    <p>${text(t.description)}</p>
    ${selected===t.id?`<div class="extra">${paragraphs(t.details)}${linkTo('research',t.publication?t.publication+'-paper':'baai',t.publication?language.copy.research.showPaper+' · RMSI-Stereo':c.related+' · AI Safety')}</div>`:''}
   </article>`).join('')}
   <div class="section-line"><h3>${c.timeline}</h3><small>2024　—　2026</small></div>
   <ol class="milestones">${experience.timeline.map((m,i)=>`<li class="${milestone===i?'selected':''}">
    <button data-milestone="${i}" aria-pressed="${milestone===i}"><time>${m.date}</time>
    <span>${m.text?text(m.text):m.awards!.map(k=>text(award(k).title)).join(' · ')}</span></button>
    ${milestone===i&&m.awards?`<div>${m.awards.map(k=>linkTo('honors',k,text(award(k).note??award(k).title))).join('')}</div>`:''}
    </li>`).join('')}</ol></div>`
}
