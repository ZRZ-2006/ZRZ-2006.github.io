import {language} from '../i18n'
import {content} from '../content'
import {thumbnails} from './gallery'
import {crest,text} from './shared'
export function basketballPanel(){
  const c=language.copy.basketball,{basketball:b}=content
  return `<div class="courtside-story">
   <h3>${c.story}</h3><p>${text(b.story)}</p>
   <div class="championship"><div class="banner18">${crest}<b>18</b><span>2024</span></div>
    <div><h4>${c.banner}</h4><p>${text(b.banner18)}</p>
    <button class="action primary" data-celebrate>${c.celebrate}　✦</button></div>
   </div>
   <div class="section-line"><h3>${c.gallery}</h3><small>JAYSON TATUM　 /　 #0</small></div>
   ${thumbnails()}
   <div class="section-line"><h3>${c.moments}</h3><small>${b.moments.length?c.momentSlot:c.collect}</small></div>
   ${b.moments.length?thumbnails('moments'):''}
   </div>`
}
