const previews = new Set(PREVIEW_PATHS)

function byteRange(value, size) {
  const match = /^bytes=(\d*)-(\d*)$/i.exec(value.trim())
  if (!match || (!match[1] && !match[2])) return null
  const start = match[1] ? Number(match[1]) : Math.max(0, size - Number(match[2]))
  const end = match[1] && match[2] ? Math.min(size - 1, Number(match[2])) : size - 1
  if (start > end || start >= size) return null
  return { offset: start, length: end - start + 1 }
}

function error(status, extra = {}) {
  return new Response(null, {
    status,
    headers: { 'Cache-Control': 'no-store', 'X-Content-Type-Options': 'nosniff', ...extra }
  })
}

async function streamPreview(request, bucket, key) {
  const info = await bucket.head(key)
  if (!info) return error(404)
  const headers = new Headers({
    'Accept-Ranges': 'bytes',
    'Content-Type': 'video/mp4',
    'X-Content-Type-Options': 'nosniff',
    'Cache-Control': 'public, max-age=3600',
    'ETag': info.httpEtag
  })
  const validators = request.headers.get('If-None-Match') || ''
  if (validators.split(',').some(v => v.trim() === '*' || v.trim().replace(/^W\//, '') === info.httpEtag)) {
    return new Response(null, { status: 304, headers })
  }

  const value = request.headers.get('Range')
  const ifRange = request.headers.get('If-Range')
  const options = { onlyIf: { etagMatches: info.etag } }
  if (value && (!ifRange || ifRange === info.httpEtag)) {
    const range = byteRange(value, info.size)
    if (!range) return error(416, { 'Content-Range': 'bytes */' + info.size })
    options.range = range
    headers.set('Content-Range', 'bytes ' + range.offset + '-' + (range.offset + range.length - 1) + '/' + info.size)
  }
  headers.set('Content-Length', String(options.range?.length ?? info.size))
  const status = options.range ? 206 : 200
  if (request.method === 'HEAD') return new Response(null, { status, headers })
  const object = await bucket.get(key, options)
  if (!object) return error(404)
  if (!object.body) return error(503, { 'Retry-After': '1' })
  return new Response(object.body, { status, headers })
}

export default {
  async fetch(request, env) {
    const { pathname } = new URL(request.url)
    if (!previews.has(pathname)) {
      if (pathname.endsWith('.mp4')) return error(404)
      return env.ASSETS.fetch(request)
    }
    if (request.method !== 'GET' && request.method !== 'HEAD') {
      return error(405, { Allow: 'GET, HEAD' })
    }
    if (!env.MEDIA) return error(503)
    try {
      return await streamPreview(request, env.MEDIA, pathname.slice(1))
    } catch {
      return error(503, { 'Retry-After': '10' })
    }
  }
}
