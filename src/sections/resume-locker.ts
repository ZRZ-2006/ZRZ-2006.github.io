import {language} from '../i18n'
import {contact,content} from '../content'
import {text} from './shared'
export function resumePanel(open:boolean){
  const c=language.copy.resume,{profile:p}=content
  return `<section class="kit">
    <div class="resume-sheet">
      <div class="clip"></div><span class="uniform">0</span>
      <small>RAZER　 /　 PF</small><h3>${text(p.name)}</h3>
      <p>${text(p.school)} · ${text(p.major)}</p><p>${text(p.cohort)}</p>
      <div class="docs"><a class="action primary" data-preview target="_blank" rel="noopener" href="${contact.resume}">${c.preview} ↗</a>
      <a class="action" download="${contact.downloadName}" href="${contact.resume}">${c.download} ↓</a></div>
    </div>
    <div class="open-kit"><button class="action" data-door aria-expanded="${open}">${open?c.close:c.open}　${open?'↶':'↷'}</button><p>${open?c.opened:c.hint}</p></div>
    <div class="section-line"><h3>${c.contact}</h3></div>
    <div class="contact-pair"><a href="${contact.mailto}">${contact.email}</a><a href="${contact.github}" rel="noopener noreferrer" target="_blank">GitHub · ${p.github} ↗</a></div>
    <button class="action" data-copy aria-live="polite">${c.copy}</button><a class="action" href="${contact.mailto}">${c.mail} ↗</a>
  </section>`
}
