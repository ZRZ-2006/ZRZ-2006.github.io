import './style.css'
import { contact, content } from './content'
import { language } from './i18n'
import { startArena } from './arena-ui'

const { profile } = content

function link(id: string, href: string, text: string) {
  const element = document.querySelector<HTMLAnchorElement>('#' + id)!
  element.href = href
  element.textContent = text
}

link('email', contact.mailto, contact.email)
link('github', contact.github, 'GitHub ↗')
const switcher = document.querySelector<HTMLButtonElement>('#locale')!
switcher.addEventListener('click', () => language.set(language.locale === 'zh' ? 'en' : 'zh'))

language.subscribe((locale, copy) => {
  switcher.textContent = locale === 'zh' ? 'EN' : '中文'
  switcher.setAttribute('aria-label', copy.switchLanguage)
  const tag = locale === 'zh' ? profile.name.zh : 'Ruize Zhang'
  document.querySelector('#position')!.textContent = [tag, copy.about.powerForward, '#0'].join('   /   ')
  document.querySelector('#education')!.textContent =
    [language.text(profile.school), language.text(profile.major), 'AI Safety'].join('   ·   ')
  link('resume', contact.resume, copy.nav.resume + ' ↗')
})

startArena()
