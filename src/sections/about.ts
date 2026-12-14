import {content} from '../content'
import {language} from '../i18n'
export function playerCard(side:boolean){
  const p=content.profile,c=language.copy.about,tr=language.text
  const stats=[[c.height,p.heightCm+' cm'],[c.weight,p.weightKg+' kg'],[c.hand,tr(p.hand)],[c.position,p.position]]
  return `<div class="player-frame">
  <div class="player-card${side?' back':''}">
    <div class="player-face card-front" ${side?'inert':''}>
      <div class="card-art"><b>0</b><img src="/img/razer.webp" alt="${c.portrait}">
        <div><small>PF　 /　 #0</small><strong>RAZER<br>ZHANG</strong><h4>张瑞泽</h4></div>
      </div>
      <div class="card-facts">
        <h4>${tr(p.school)} · ${tr(p.major)}</h4><p>${tr(p.cohort)}　/　${c.powerForward} PF</p>
        <dl>${stats.map(([label,value],i)=>`<div><dt>${label}</dt><dd>${value}${i===0?`<sub>${p.heightImperial}</sub>`:''}</dd></div>`).join('')}</dl>
        <div class="ratings">${p.ratings.map(r=>`<div><span>${tr(r.label)}</span><b>${r.score}</b><i style="--score:${r.score}%"></i></div>`).join('')}</div>
        <q>${p.quote}</q>　— ${p.attribution}
      </div>
    </div>
    <div class="player-face card-bio" ${side?'':'inert'}>
      <h3>${c.story}</h3>${p.bio[language.locale].map(p=>`<p>${p}</p>`).join('')}
      <blockquote>“${p.quote}”<br>— ${p.attribution}</blockquote>
    </div>
  </div></div>
  <button class="action primary" data-flip aria-pressed="${side}">${side?c.front:c.flip}</button>`
}
