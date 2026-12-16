import { createHash } from 'node:crypto'
import { lstatSync, mkdirSync, readFileSync, readdirSync, rmSync, writeFileSync } from 'node:fs'
import { fileURLToPath } from 'node:url'
import { renderCatalog } from './catalog.mjs'

const base = fileURLToPath(new URL('.', import.meta.url))
const version = data => createHash('sha256').update(data).digest('hex').slice(0, 12)
const escape = text => text.replaceAll('&', '&amp;').replaceAll('"', '&quot;')
  .replaceAll('<', '&lt;').replaceAll('>', '&gt;')
const text = path => readFileSync(base + path, 'utf8')
const { library, scenes, movies, keys } = renderCatalog()
const first = scenes[0]
if (!first || !keys.length || keys.length > 99) throw Error('Expected a featured scene and 1–99 video routes plus the homepage')

const images = new Set(['icon.webp', 'inkfall-collection.jpg', 'curve-collection.jpg', 'yurei-share.jpg'])
for (const id of [...keys, ...scenes.map(scene => scene.id)]) {
  if (!/^[a-z0-9]+(-[a-z0-9]+)*$/.test(id)) throw Error('Invalid media name')
  images.add(id + '.webp')
}
const links = [...library.matchAll(/href="media\/([^"]+)\.mp4" data-play="([^"]+)"/g)]
if (links.some(([, id, play]) => id !== play || !keys.includes(id))) throw Error('Mismatched preview link')
for (const id of keys) {
  if (!movies[id] || !links.some(([, key]) => key === id)) throw Error('Unlinked preview ' + id)
}

const css = text('site/site.css')
const script = 'const scenes = ' + JSON.stringify(scenes) + '\nconst movies = ' + JSON.stringify(movies) + '\n' + text('site/gallery.js')
const fields = {
  library, css: version(css), js: version(script),
  accent: first.mono ? ' mono' : first.play === 'scarlet' ? ' scarlet' : '',
  id: first.id, title: escape(first.title), heading: escape(first.heading),
  alt: escape(first.alt), lines: first.lines.map(escape).join('<br>'),
  release: escape(first.release), play: first.play, format: escape(first.format),
  download: escape(movies[first.play][2])
}
const page = text('site/index.html').replace(/\{\{(\w+)\}\}/g, (_, key) => {
  if (!Object.hasOwn(fields, key)) throw Error('Unknown page field ' + key)
  return fields[key]
})
const paths = keys.map(id => '/media/' + id + '.mp4').sort()
const routes = ['/', ...paths]
const worker = 'const PREVIEW_PATHS = ' + JSON.stringify(paths) + '\n' + text('worker.js')
const assets = new Map([
  ['index.html', page], ['gallery.js', script], ['site.css', css],
  ['404.html', text('site/404.html')], ['_headers', text('site/_headers')],
  ['_worker.js', worker], ['_routes.json', JSON.stringify({version: 1, include: routes, exclude: []}, null, 2) + '\n']
])
const media = base + 'site/media'
if (!lstatSync(media).isDirectory()) throw Error('Expected a media directory')
for (const image of images) {
  const file = media + '/' + image
  const stat = lstatSync(file)
  if (!stat.isFile() || stat.size > 25 * 1024 ** 2) throw Error('Unexpected image ' + image)
  assets.set('media/' + image, readFileSync(file))
}
for (const name of readdirSync(media)) {
  if (!images.has(name)) throw Error('Unreferenced media file ' + name)
}

const out = base + 'dist/'
rmSync(base + 'dist', { recursive: true, force: true })
mkdirSync(out + 'media', { recursive: true })
for (const [name, contents] of assets) writeFileSync(out + name, contents)
console.log('Built', assets.size, 'files with', scenes.length, 'scenes and', keys.length, 'R2 previews.')
