import { messages, type Locale, type Translation } from './content'

type Subscriber = (language: Locale, copy: typeof messages.zh) => void
const listeners = new Set<Subscriber>()
const storageKey = 'razer.locale'
let current: Locale = 'zh'

try {
  if (localStorage.getItem(storageKey) === 'en') current = 'en'
} catch { /* Storage can be unavailable in a private window. */ }

function updateDocument() {
  document.documentElement.lang = current === 'zh' ? 'zh-CN' : 'en'
  const copy = messages[current]
  document.title = copy.title
  document.querySelector('meta[name="description"]')?.setAttribute('content', copy.description)
  for (const render of listeners) render(current, copy)
}
updateDocument()

export const language = {
  get locale() { return current },
  get copy() { return messages[current] },
  text(value: Translation) { return value[current] },
  set(next: Locale) {
    if (current === next) return
    current = next
    try { localStorage.setItem(storageKey, next) } catch { /* Keep the in-memory selection. */ }
    updateDocument()
  },
  subscribe(render: Subscriber) {
    listeners.add(render)
    render(current, messages[current])
    return () => { listeners.delete(render) }
  },
}
