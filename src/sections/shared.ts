import {content,type Translation} from '../content'
import {language} from '../i18n'
export const award=(id:string)=>content.honors.find(h=>h.id===id)!
export const {text}=language
export type Copy=Translation|string
export const local=(s:Copy)=>typeof s==='string'?s:text(s)
export const paragraphs=(items:Copy[])=>items.map(x=>`<p>${local(x)}</p>`).join('')
export const illustration=(src:string,alt:string)=>`<img class="diagram" alt="${alt}" src="${src}">`
export const crest=`<svg class="crest" width="38" height="38" viewBox="0 0 100 100" aria-hidden="true"><path fill="currentColor" d="M47 55C41 63 18 82 12 68C-5 66 3 38 29 44C18 7 45 2 50 14C62 -1 83 17 68 44C95 38 105 61 90 67C82 87 59 67 54 55Q54 77 69 88L54 96Q47 82 47 55"/></svg>`
export const linkTo=(id:string,ref:string,caption:string)=>`<button class="jump" data-destination="${id}" data-ref="${ref}">${caption}　↗</button>`
