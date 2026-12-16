import assert from 'node:assert/strict'
import { randomUUID } from 'node:crypto'
import { readFileSync } from 'node:fs'

const site = new URL(process.argv[2])
assert(site.protocol === 'https:' && site.pathname === '/' && !site.username && !site.password && !site.search && !site.hash,
  'Provide an HTTPS origin such as https://project.pages.dev')
const read = file => readFileSync(new URL('./dist/' + file, import.meta.url), 'utf8')
const routes = JSON.parse(read('_routes.json')).include.filter(path => path.endsWith('.mp4'))
async function request(path, headers = {}) {
  const url = new URL(path, site)
  assert.equal(url.origin, site.origin)
  url.searchParams.set('gallery-test', randomUUID())
  return fetch(url, { headers, redirect: 'error', signal: AbortSignal.timeout(15000) })
}

const page = await request('/')
assert.equal(page.status, 200)
const html = await page.text()
const ads = 'https://pagead2.googlesyndication.com/pagead/js/adsbygoogle.js?client=ca-pub-4460389210146364'
assert.equal(html.split(ads).length, 2, 'Expected one AdSense loader')
const nonce = page.headers.get('content-security-policy')?.match(/'nonce-([A-Za-z0-9+/]{24})'/)?.[1]
assert(nonce && html.includes(`<script nonce="${nonce}" async src="${ads}" crossorigin="anonymous"></script>`),
  'AdSense loader is missing its matching nonce')
assert(html.includes(`<script nonce="${nonce}" src="gallery.js?`), 'Gallery player is missing its matching nonce')
const missing = await request('/gallery-missing-page')
assert.equal(missing.status, 404)
assert(!(await missing.text()).includes('adsbygoogle.js'), 'Unexpected ads on the 404')
for (const file of ['site.css','gallery.js']) {
  const ref = read('index.html').split('"' + file + '?v=')[1].split('"')[0]
  assert.match(ref, /^[a-f0-9]{12}$/)
  assert(html.includes(file + '?v=' + ref), 'Wrong deployment of ' + file)
  const response = await request('/' + file + '?v=' + ref)
  assert.equal(response.status, 200)
  assert.equal(await response.text() === read(file), true, 'Unexpected ' + file)
}
for (const route of routes) {
  for (const range of ['0-31', '-32']) {
    const response = await request(route, {Range: 'bytes=' + range})
    try {
      assert.equal(response.status, 206, route + ' returned ' + response.status + ' for bytes=' + range)
      assert(!['HIT','STALE','UPDATING'].includes(response.headers.get('cf-cache-status')), 'Cached response for ' + route)
      assert.equal(response.headers.get('content-type'), 'video/mp4')
      const [, start, end, size] = /^bytes (\d+)-(\d+)\/(\d+)$/.exec(response.headers.get('content-range')) || []
      assert(Number(size) > 32 && Number(end) - Number(start) === 31, 'Invalid range on ' + route)
      assert.equal(Number(start), range === '-32' ? Number(size) - 32 : 0)
      const bytes = Buffer.from(await response.arrayBuffer())
      assert.equal(bytes.length, 32)
      if (range === '0-31') assert.equal(bytes.toString('ascii', 4, 8), 'ftyp')
    } finally {
      if (!response.bodyUsed) await response.body?.cancel()
    }
  }
  console.log('Verified', route)
}
console.log('Verified site version and', routes.length, 'fresh video previews.')
