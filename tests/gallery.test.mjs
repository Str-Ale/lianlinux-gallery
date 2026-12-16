import test from 'node:test'
import assert from 'node:assert/strict'
import { existsSync, readFileSync } from 'node:fs'
import { renderCatalog } from '../catalog.mjs'

const dir = new URL('../dist/', import.meta.url)
const read = name => readFileSync(new URL(name, dir), 'utf8')
const { keys, scenes, movies } = renderCatalog()
const routes = JSON.parse(read('_routes.json')).include
const { default: worker } = await import('data:text/javascript;base64,' + Buffer.from(read('_worker.js')).toString('base64'))
const first = routes.find(path => path.endsWith('.mp4'))
const metadata = { size: 10, etag: 'original', httpEtag: '"original"' }
const source = new TextEncoder().encode('0123456789')
const MEDIA = {
  async head(key) {
    assert.equal('/' + key, first)
    return metadata
  },
  async get(key, { onlyIf, range }) {
    assert.equal('/' + key, first)
    assert.equal(onlyIf.etagMatches, metadata.etag)
    const data = range ? source.slice(range.offset, range.offset + range.length) : source
    return { ...metadata, body: new Response(data).body }
  }
}

function fetchVideo(path, headers = {}, method = 'GET', env = { MEDIA }) {
  return worker.fetch(new Request('https://example.org' + path, { headers, method }), env)
}

test('gallery cards, posters, links and routed videos agree', async () => {
  const html = read('index.html')
  const ids = [...html.matchAll(/\sid="([^"]+)"/g)].map(match => match[1])
  assert.equal(new Set(ids).size, ids.length)
  assert(!html.includes('{{'))
  for (const [, hash] of html.matchAll(/href="#([\w-]+)"/g)) assert(ids.includes(hash), hash)
  assert.deepEqual(routes, ['/', ...keys.map(id => '/media/' + id + '.mp4').sort()])
  for (const { id, play } of scenes) {
    assert(existsSync(new URL('media/' + id + '.webp', dir)))
    assert(keys.includes(play))
  }
  for (const id of keys) {
    const route = '/media/' + id + '.mp4'
    assert(html.includes('href="' + route.slice(1) + '" data-play="' + id + '"'))
    assert(existsSync(new URL('media/' + id + '.webp', dir)))
    assert(!existsSync(new URL(route.slice(1), dir)))
    assert.match(movies[id][2], /^https:\/\/github\.com\/Str-Ale\/(lian-li-linux|lianlinux-gallery)\/releases\/download\//)
    const bucket = {head: async key => '/' + key === route ? metadata : null}
    const response = await fetchVideo(route + '?v=1', {}, 'HEAD', { MEDIA: bucket })
    assert.equal(response.status, 200)
    assert.equal(response.headers.get('content-type'), 'video/mp4')
    assert.equal(response.headers.get('content-length'), '10')
    assert.equal(response.body, null)
  }
})

test('the gallery loads AdSense once with fresh script nonces and keeps error pages ad-free', async () => {
  const ads = 'https://pagead2.googlesyndication.com/pagead/js/adsbygoogle.js?client=ca-pub-4460389210146364'
  const env = { ASSETS: {
    fetch(req) {
      for (const key of ['If-None-Match', 'Range']) assert(!req.headers.has(key))
      const ok = new URL(req.url).pathname === '/'
      const body = req.method === 'HEAD' ? null : read(ok ? 'index.html' : '404.html')
      return new Response(body, { status: ok ? 200 : 404, headers: {
        'Content-Type': 'text/html; charset=utf-8', 'ETag': '"static"', 'Content-Security-Policy': "default-src 'self'"
      } })
    }
  } }
  const seen = new Set()
  for (const method of ['GET', 'GET', 'HEAD']) {
    const response = await fetchVideo('/?view=film', {'If-None-Match': '"static"', Range: 'bytes=0-100'}, method, env)
    assert.equal(response.status, 200)
    const csp = response.headers.get('content-security-policy')
    const nonce = csp.match(/script-src 'nonce-([A-Za-z0-9+/]{24})' 'strict-dynamic'/)?.[1]
    assert(nonce && !seen.has(nonce))
    seen.add(nonce)
    assert.match(csp, /frame-ancestors 'none'/)
    assert.match(response.headers.get('cache-control'), /no-store/)
    assert(!response.headers.has('etag'))
    if (method === 'HEAD') { assert.equal(response.body, null); continue }
    const html = await response.text()
    const head = html.split('</head>')[0]
    assert.equal(html.split(ads).length, 2)
    assert(head.includes(`<script nonce="${nonce}" async src="${ads}" crossorigin="anonymous"></script>`))
    assert(head.includes(`<script nonce="${nonce}" src="gallery.js?`))
    assert(!html.includes('data-csp-nonce'))
  }
  const missing = await fetchVideo('/missing', {}, 'GET', env)
  assert.equal(missing.status, 404)
  assert(!(await missing.text()).includes('adsbygoogle.js'))
})

test('Around the bend cards link to the correct gallery releases and files', () => {
  const html = read('index.html')
  const repo = 'https://github.com/Str-Ale/lianlinux-gallery/releases'
  for (const title of ['Omen', 'Pelagia', 'Apogee', 'Papillon', 'Moongate', 'Slipwake']) {
    const id = title.toLowerCase()
    const tag = id + '-1'
    const prefix = `${repo}/download/${tag}/`
    const start = html.indexOf(`<article id="${id}">`)
    assert(start >= 0, id)
    const card = html.slice(start, html.indexOf('</article>', start))
    assert(card.includes(`href="${repo}/tag/${tag}"`))
    for (const file of [title + '-HS2.tar.gz', 'Install-' + title + '.sh', title + '-score.flac']) {
      assert(card.includes(`href="${prefix}${file}"`), file)
    }
    for (const [key, file] of [[id, title + '.mp4'], [id + '-rgb', title + '-Stage.mp4']]) {
      assert(card.includes(`data-play="${key}"`), key)
      assert.equal(movies[key][2], prefix + file)
    }
  }
  assert(!/Private-Master|-source\.tar\.gz|-View\.html/.test(html))
})

test('car editions distinguish installable packs from the standalone RX-7 stream', () => {
  const html = read('index.html')
  for (const [id, name] of [['hanami', 'Hanami'], ['yurei-fit', 'Yurei-Fit'], ['hanami-rx7', 'Hanami-RX7']]) {
    const start = html.indexOf(`<article id="${id}">`)
    assert(start >= 0)
    const card = html.slice(start, html.indexOf('</article>', start))
    const prefix = `https://github.com/Str-Ale/lianlinux-gallery/releases/download/${id}-1/`
    assert(card.includes(`/releases/tag/${id}-1"`))
    if (id === 'hanami-rx7') {
      assert.equal(movies[id][2], prefix + 'Hanami-RX7.h264')
      assert(card.includes(movies[id][2]))
      assert(!card.includes('Installer') && !card.includes('Lighting preview'))
    } else {
      assert.equal(movies[id][2], prefix + name + '-Desktop-4K.mp4')
      assert.equal(movies[id + '-rgb'][2], prefix + name + '-Stage.mp4')
      assert(card.includes(prefix + name + '-HS2.tar.gz'))
      assert(card.includes(prefix + 'Install-' + name + '.sh'))
    }
  }
  assert(html.includes('Blue3D') && html.includes('Dogan Ulus') && html.includes('danok98'))
})

test('Yūrei has two silent previews, matched downloads and vehicle credit', () => {
  const html = read('index.html')
  const prefix = 'https://github.com/Str-Ale/lianlinux-gallery/releases/'
  const card = html.match(/<article id="yurei">[\s\S]*?<\/article>/)?.[0]
  assert(card?.includes(prefix + 'tag/yurei-1'))
  assert(!card.includes('.flac'))
  for (const file of ['Yurei-HS2.tar.gz', 'Install-Yurei.sh']) {
    assert(card.includes(prefix + 'download/yurei-1/' + file))
  }
  for (const [key, file] of [['yurei', 'Yurei-Desktop-4K.mp4'], ['yurei-rgb', 'Yurei-Stage.mp4']]) {
    assert(card.includes('data-play="' + key + '"'))
    assert.match(movies[key][1], /Silent · Contains flashes · 0:48/)
    assert.equal(movies[key][2], prefix + 'download/yurei-1/' + file)
  }
  assert(html.includes('danok98') && html.includes('creativecommons.org/licenses/by/4.0/'))
})

test('only the catalog can read the bucket, and failures do not get cached', async () => {
  let reads = 0
  const bucket = {head: async () => { reads++; return null }}
  const env = { MEDIA: bucket, ASSETS: {fetch: () => new Response('page')} }
  assert.equal((await fetchVideo('/media/unlisted.mp4', {}, 'GET', env)).status, 404)
  assert.equal((await fetchVideo(first, {}, 'PUT', env)).status, 405)
  assert.equal(await (await fetchVideo('/', {}, 'GET', env)).text(), 'page')
  assert.equal(reads, 0)
  assert.equal((await fetchVideo(first, {}, 'GET', env)).status, 404)
  for (const binding of [{}, { MEDIA: { ...MEDIA, get: async () => metadata } }]) {
    const result = await fetchVideo(first, {}, 'GET', binding)
    assert.equal(result.status, 503)
    assert.equal(result.headers.get('cache-control'), 'no-store')
  }
})

test('seeking returns actual requested bytes and honors validators', async () => {
  for (const [range, expected, bounds] of [
    ['0-1', '01', '0-1'], ['4-', '456789', '4-9'], ['-3', '789', '7-9'], ['8-50', '89', '8-9']
  ]) {
    const response = await fetchVideo(first, {Range: 'bytes=' + range, 'If-Range': metadata.httpEtag})
    assert.equal(response.status, 206)
    assert.equal(response.headers.get('content-range'), 'bytes ' + bounds + '/10')
    assert.equal(await response.text(), expected)
  }
  const stale = await fetchVideo(first, {Range: 'bytes=1-4', 'If-Range': '"old"'})
  assert.equal(stale.status, 200)
  assert.equal(await stale.text(), '0123456789')
  assert.equal((await fetchVideo(first, {'If-None-Match': metadata.httpEtag})).status, 304)
  for (const range of ['10-', '5-2', '-0', '0-1,8-9']) {
    const response = await fetchVideo(first, {Range: 'bytes=' + range})
    assert.equal(response.status, 416)
    assert.equal(response.headers.get('content-range'), 'bytes */10')
  }
})
