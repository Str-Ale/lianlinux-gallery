import { readdirSync, readFileSync } from 'node:fs'

const themes = new URL('./themes/', import.meta.url)
const fork = 'https://github.com/Str-Ale/lian-li-linux/blob/main/'
const terms = `<a href="${fork}MEDIA-TERMS.md">Media terms</a>`

function text(value) {
  if (typeof value !== 'string' || !value.trim() || /[\x00-\x1f\x7f]/.test(value)) {
    throw new Error('Expected nonempty, single-line text')
  }
  return value
}

function html(value) {
  return text(value).replaceAll('&', '&amp;').replaceAll('<', '&lt;').replaceAll('>', '&gt;')
    .replaceAll('"', '&quot;').replaceAll("'", '&#39;')
}

function slug(value) {
  if (!/^[a-z0-9]+(-[a-z0-9]+)*$/.test(text(value))) throw new Error(`Invalid media ID: ${value}`)
  return value
}

function filename(value) {
  if (!/^[A-Za-z0-9][A-Za-z0-9_.-]*$/.test(text(value))) throw new Error(`Invalid file or tag: ${value}`)
  return value
}

function readRelease(entry) {
  if (!entry.isFile()) throw new Error(`Invalid catalog file: ${entry.name}`)
  const id = slug(entry.name.slice(0, -5))
  const data = JSON.parse(readFileSync(new URL(entry.name, themes), 'utf8'))
  if (!['lian-li-linux', 'lianlinux-gallery'].includes(data.repo)) throw new Error('Unknown release repository')
  if (!Number.isSafeInteger(data.order) || !Number.isSafeInteger(data.seconds) || data.seconds < 1) {
    throw new Error('Expected an integer order and a positive duration in seconds')
  }
  if (!Array.isArray(data.cards) || !data.cards.length) throw new Error('Missing theme cards')
  for (const key of ['flashes', 'includesTracks']) {
    if (key in data && typeof data[key] !== 'boolean') throw new Error(`Expected a boolean for ${key}`)
  }
  const root = `https://github.com/Str-Ale/${data.repo}/releases`
  const url = `${root}/tag/${filename(data.tag)}`
  const download = (name, tag = data.tag) => `${root}/download/${filename(tag)}/${filename(name)}`
  const duration = `${Math.floor(data.seconds / 60)}:${String(data.seconds % 60).padStart(2, '0')}`
  return { ...data, id, url, download, duration }
}

function icon(name) {
  return `<svg aria-hidden="true"><use href="#${name}"/></svg>`
}

function player(id) {
  return `href="media/${id}.mp4" data-play="${id}"`
}

function poster(id, info, width, height) {
  return `<a class="poster" ${player(id)} aria-label="${html(info.playLabel)}">
  <img src="media/${id}.webp" width="${width}" height="${height}" alt="${html(info.alt)}">
  <span>${icon('play')}</span>
</a>`
}

function collectionCard(release, card) {
  const { title, preview, lighting, alternate } = card
  const options = []
  if (lighting) options.push(`<a ${player(lighting.id)}>${icon('play')}Lighting preview</a>`)
  if (alternate) options.push(`<a ${player(alternate.id)}>${html(alternate.action)}</a>`)
  if (card.soundtrack) {
    options.push(`<a href="${release.download(card.soundtrack)}" aria-label="Download ${html(title)} score as FLAC">${icon('audio')}Score</a>`)
  }
  const standalone = !release.collection
  const name = standalone
    ? `<a href="${release.url}" aria-label="${html(title)} release and all downloads">${html(title)} ${icon('external')}</a>`
    : html(title)
  return `<article${standalone ? ` id="${preview.id}"` : ''}>
  ${poster(preview.id, card, 1600, 756)}
  <div class="detail">
    <h3>${name}</h3>
    <p>${html(card.description)}</p>
    ${options.length ? `<div class="options">${options.join('\n')}</div>` : ''}
    ${card.raw ? `<a class="get" href="${release.download(preview.file)}">${icon('download')}Raw H.264</a>` : `<div class="theme-files">
      <a class="get" href="${release.download(card.pack)}" aria-label="Download ${html(title)} theme pack">${icon('download')}Theme pack</a>
      <a class="get" href="${release.download(card.installer)}" aria-label="Download ${html(title)} installer">Installer</a>
    </div>`}
  </div>
</article>`
}

function collection(release) {
  const { id, url, collection: info } = release
  return `<section class="collection" id="${id}" aria-labelledby="${id}-heading">
  <div class="section-title">
    <h2 id="${id}-heading">${html(info.title)}</h2>
    <a href="${url}">All downloads ${icon('external')}</a>
  </div>
  <p class="mono-intro">${html(info.intro)}</p>
  <div class="cards monochrome">
    ${release.cards.map(card => collectionCard(release, card)).join('\n')}
  </div>
  <p class="note">Download both files for your theme. The <a href="${url}">release page</a> includes ${html(info.extras)}.<br>
    ${terms} · Enjoy the films at home, make local edits and share noncommercial videos of your setup. Ask before rehosting, redistributing or using the media commercially.</p>
</section>`
}

function themeCard(release, card) {
  const { preview, alternate, download } = card
  const href = download.file ? release.download(download.file) : release.url
  const watch = alternate ? `<a id="${alternate.id}" class="watch" ${player(alternate.id)}>${html(alternate.action)}</a>` : ''
  return `<article id="${preview.id}">
  ${poster(preview.id, card, 960, 454)}
  <div class="detail">
    <h3>${html(card.title)}</h3><p class="spec">${html(card.spec)} <i></i> ${release.duration}</p>
    <p>${html(card.description)}</p>
    ${watch}
    <a class="get" href="${href}">${html(download.label)} ${icon(download.file ? 'download' : 'external')}</a>
  </div>
</article>`
}

function music(release, card, film) {
  const { score, title } = card
  return `<div class="music">
  ${icon('audio')}
  <div><h3>${html(title)} original score</h3><p>${html(score.description)}</p></div>
  <a class="button" href="${release.download(score.file)}">${icon('download')}FLAC</a>
  <a class="button" href="${film}">${icon('download')}${html(score.filmLabel)}</a>
</div>`
}

function heroScenes(release, card, play) {
  const { hero, title, alt, preview } = card
  if (!hero) return []
  if ('mono' in hero && typeof hero.mono !== 'boolean') throw new Error('Expected a boolean for mono')
  if (!Array.isArray(hero.lines) || hero.lines.length !== 2) throw new Error('Expected two hero lines')
  const slides = hero.scenes ?? [{ id: preview.id, title, alt }]
  if (!Array.isArray(slides) || !slides.length) throw new Error('Missing hero slides')
  const format = `${release.seconds} seconds · ${text(hero.format)}${release.flashes ? ' · Contains flashes' : ''}`
  return slides.map(slide => ({
    id: slug(slide.id), title: text(slide.title), alt: text(slide.alt),
    heading: text(title), lines: hero.lines.map(text), format, release: release.url, play, mono: hero.mono === true
  }))
}

export function renderCatalog() {
  const releases = readdirSync(themes, { withFileTypes: true })
    .filter(entry => entry.name.endsWith('.json'))
    .map(entry => {
      try {
        return readRelease(entry)
      } catch (error) {
        throw new Error(`${entry.name}: ${error.message}`)
      }
    })
    .sort((a, b) => a.order - b.order || a.id.localeCompare(b.id, 'en'))

  const movies = {}
  const scenes = []
  const curve = []
  const collections = []
  const cards = []
  const lights = []
  const scores = []
  const flashes = []
  for (const release of releases) {
    for (const card of release.cards) {
      const play = card.hero?.play ?? card.preview.id
      if (![card.preview.id, card.alternate?.id].includes(play)) throw new Error(`Unknown hero video: ${play}`)
      for (const video of [card.preview, card.alternate, card.lighting]) {
        if (!video) continue
        const id = slug(video.id)
        if (Object.hasOwn(movies, id)) throw new Error(`Duplicate preview: ${id}`)
        if (id.endsWith('-rgb') !== (video === card.lighting)) throw new Error(`Reserve -rgb for lighting: ${id}`)
        movies[id] = [
          text(video.title ?? card.title), `${text(video.caption)} · ${release.duration}`,
          release.download(video.file, video.release), text(video.label)
        ]
      }
      scenes.push(...heroScenes(release, card, play))
      if (release.flashes) flashes.push(html(card.title))
      if (card.score) scores.push(music(release, card, movies[play][2]))
      if (!release.collection) {
        if (card.pack || card.raw) curve.push(collectionCard(release, card))
        else cards.push(themeCard(release, card))
        if (card.lighting) {
          const { id } = card.lighting
          lights.push(`<article id="${id}">\n${poster(id, card.lighting, 960, 540)}\n<h3>${html(card.title)}</h3>\n</article>`)
        }
      }
    }
    if (release.collection) collections.push(collection(release))
  }
  if (!scenes.length || new Set(scenes.map(scene => scene.id)).size !== scenes.length) throw new Error('Missing or duplicate scene')

  const titles = new Intl.ListFormat('en').format(flashes)
  const warning = titles ? ` ${titles} ${flashes.length === 1 ? 'contains' : 'contain'} flashes.` : ''
  const tracks = releases.find(release => release.includesTracks)
  const showcase = curve.length ? `<section class="collection" id="curve" aria-labelledby="curve-title">
  <div class="section-title">
    <h2 id="curve-title">Around the bend</h2>
    <a href="https://github.com/Str-Ale/lianlinux-gallery/releases">All releases ${icon('external')}</a>
  </div>
  <p class="mono-intro">Select a film to play it. Choose Lighting preview to see it on the curved panel with matching fans.</p>
  <div class="cards curve">
    ${curve.join('\n')}
  </div>
  <p class="note">Save the theme pack and installer together for optional lighting. Hanami · RX-7 Edition is a raw video download without an installer. Open any title for its release notes and credits. <a href="https://github.com/Str-Ale/lianlinux-gallery/blob/main/MEDIA-TERMS.md">Media terms</a></p>
</section>` : ''
  const library = `${showcase}
${collections.join('\n')}
<div class="section-title">
  <h2 id="library-title">More OLED themes</h2>
  <a href="#install">${icon('book')}Installation guide</a>
</div>
<div class="cards">
  ${cards.join('\n')}
</div>
<p class="note">All themes play silently on the panel. Gauge previews use simulated readings.${warning}<br>
  ${terms} · Personal use, local edits and noncommercial videos of your setup are welcome. Ask before rehosting, redistributing or using the media commercially. Counterflow keeps its <a href="${fork}LICENSE">MIT license</a>.</p>
<div class="section-title" id="lighting">
  <h2>Theme lighting</h2>
  ${tracks ? `<a href="${tracks.url}">Scarlet Oath &amp; Sundiver tracks ${icon('external')}</a>` : ''}
</div>
<div class="cards lights">
  ${lights.join('\n')}
</div>
<p class="note">The ring follows each transition. Wired SL-Infinity fans change at scene boundaries. Find the Inkfall lighting previews <a href="#inkfall">with the collection</a>.<br>
  The editable RGB tracks are <a href="${fork}LICENSE">MIT-licensed</a>. Our films, lighting previews, artwork and music follow the <a href="${fork}MEDIA-TERMS.md">media terms</a>.</p>
${scores.join('\n')}`
  return { library, scenes, movies, keys: Object.keys(movies) }
}
