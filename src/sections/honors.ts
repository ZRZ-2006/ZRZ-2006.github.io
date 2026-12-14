import {language} from '../i18n'
import {content} from '../content'
import {award,crest,linkTo,text} from './shared'
export function honorsPanel(selected:string){
  const c=language.copy.honors,a=award(selected),labels=[c.scholarship,c.scholarship,c.merit,c.merit,c.excellence,c.infosec,c.crypto]
  return `<div class="museum">
    <div class="section-line"><h3>${c.collection}</h3><small>2025　—　2026</small></div>
    <div class="banners">${content.honors.map((h,i)=>`<button class="pennant" data-award="${h.id}" aria-pressed="${h.id===a.id}" title="${text(h.title)}">
      <span class="rope"></span><span class="silk">${crest}<strong>${h.date}</strong><b>${labels[i]??text(h.title)}</b>${h.project?`<span>${c.prize}</span>`:''}</span>
    </button>`).join('')}</div>
    <div class="citation" aria-live="polite">
      <span class="medal">${crest}</span><div>
      <time>${a.date}　/　${String(content.honors.indexOf(a)+1).padStart(2,'0')} · 07</time>
      <h4>${text(a.title)}</h4>${a.note?`<p>${text(a.note)}</p>`:''}
      ${a.project?linkTo('projects',a.project,c.project):''}</div>
    </div>
    <p class="more">${c.choose}</p>
    </div>`
}
