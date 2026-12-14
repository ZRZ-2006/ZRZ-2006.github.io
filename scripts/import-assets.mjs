import { copyFileSync, mkdirSync, readFileSync, readdirSync } from 'node:fs'
import { dirname, join, resolve } from 'node:path'
import { fileURLToPath } from 'node:url'
import { createHash } from 'node:crypto'

const root = fileURLToPath(new URL('../', import.meta.url))
const input = resolve(process.argv[2] ?? join(root, '..'))
const cv = resolve(process.argv[3] ?? join(input, '..', '简历', '简历-张瑞泽.pdf'))
const assets = [
  [join(input, '个人照', '个人照.jpg'), '.local/references/razer.jpg'],
  [cv, 'public/resume.pdf'],
]

function collect(folder, extension, count, prefix) {
  const entries = readdirSync(join(input, folder), { withFileTypes: true })
    .filter(entry => entry.isFile() && entry.name.toLowerCase().endsWith(extension))
    .map(entry => entry.name).sort()
  if (entries.length !== count) throw new Error(folder + ' 应有 ' + count + ' 张参考图，请检查输入目录。')
  entries.forEach((file, i) => {
    assets.push([join(input, folder, file), prefix + (i + 1) + extension])
  })
}

collect('个人照卡通', '.png', 5, '.local/references/razer-')
collect('塔图姆照片', '.jpg', 4, 'public/img/tatum-')

const digest = file => createHash('sha256').update(readFileSync(file)).digest('hex')
for (const [from, to] of assets) {
  const dest = join(root, to)
  mkdirSync(dirname(dest), { recursive: true })
  copyFileSync(from, dest)
  if (digest(from) !== digest(dest)) throw new Error('校验失败 ' + to)
  console.log('SHA-256 OK', to)
}
