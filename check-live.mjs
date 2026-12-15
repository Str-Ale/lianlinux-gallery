import assert from 'node:assert/strict'
import { randomUUID } from 'node:crypto'
import { readFileSync } from 'node:fs'

const site = new URL(process.argv[2])
assert(site.protocol === 'https:' && site.pathname === '/' && !site.username && !site.password && !site.search && !site.hash,
  'Provide an HTTPS origin such as https://project.pages.dev')
const read = file => readFileSync(new URL('./dist/' + file, import.meta.url), 'utf8')
const routes = JSON.parse(read('_routes.json')).include
async function request(path, headers = {}) {
  const url = new URL(path, site)
  assert.equal(url.origin, site.origin)
  url.searchParams.set('gallery-test', randomUUID())
  return fetch(url, { headers, redirect: 'error', signal: AbortSignal.timeout(15000) })
}

const page = await request('/')
assert.equal(page.status, 200)
const html = await page.text()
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
