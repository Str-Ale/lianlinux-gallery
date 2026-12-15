const controls = document.querySelector('.scenes')
const markers = controls.querySelector('.markers')
const picture = document.querySelector('.sky img')
const hero = document.querySelector('.hero')
const filmButton = hero.querySelector('[data-play]')
const heroCopy = hero.querySelector('.intro')
let current = 0

function showScene(index) {
  current = (index + scenes.length) % scenes.length
  const scene = scenes[current]
  picture.src = 'media/' + scene.id + '.webp'
  picture.alt = scene.alt
  hero.classList.toggle('mono', scene.mono)
  hero.classList.toggle('scarlet', scene.play === 'scarlet')
  hero.querySelector('h1').textContent = scene.heading
  heroCopy.replaceChildren(scene.lines[0], document.createElement('br'), scene.lines[1])
  hero.querySelector('.format').textContent = scene.format
  hero.querySelector('.hot').href = scene.release
  filmButton.dataset.play = scene.play
  filmButton.href = 'media/' + scene.play + '.mp4'
  controls.querySelector('.scene-name').textContent = scene.title
  Array.from(markers.children).forEach((button, i) => {
    button.setAttribute('aria-pressed', String(i === current))
  })
}

scenes.forEach(({ title }, index) => {
  const button = document.createElement('button')
  button.type = 'button'
  button.setAttribute('aria-label', 'Show ' + title)
  button.setAttribute('aria-pressed', String(index === 0))
  button.addEventListener('click', () => showScene(index))
  markers.append(button)
})
const [previous, next] = controls.querySelectorAll(':scope > button')
previous.addEventListener('click', () => showScene(current - 1))
next.addEventListener('click', () => showScene(current + 1))
controls.hidden = scenes.length < 2

const dialog = document.querySelector('dialog')
const video = dialog.querySelector('video')
const caption = dialog.querySelector('p span')
const terms = dialog.querySelector('p a')
const mediaTerms = terms.href
const mitLicense = document.querySelector('footer a[href$="/LICENSE"]').href
const download = dialog.querySelector('.get')

document.querySelectorAll('[data-play]').forEach(link => {
  link.addEventListener('click', event => {
    if (!dialog.showModal || event.metaKey || event.ctrlKey || event.shiftKey || event.altKey) return
    event.preventDefault()
    const [title, description, url, label] = movies[link.dataset.play]
    dialog.querySelector('h2').textContent = title
    caption.textContent = description
    const counterflow = link.dataset.play === 'counterflow'
    terms.href = counterflow ? mitLicense : mediaTerms
    terms.textContent = counterflow ? 'MIT license' : 'Media terms'
    download.href = url
    download.firstChild.textContent = label + ' '
    video.classList.toggle('rgb', link.dataset.play.endsWith('-rgb'))
    video.poster = 'media/' + link.dataset.play + '.webp'
    video.src = link.href
    dialog.showModal()
    video.play().catch(() => {
      if (dialog.open && video.error) caption.textContent = 'Playback unavailable. Use the download link.'
    })
  })
})
dialog.querySelector('button').addEventListener('click', () => dialog.close())
dialog.addEventListener('click', event => {
  if (event.target === dialog) dialog.close()
})
dialog.addEventListener('close', () => {
  video.pause()
  video.removeAttribute('src')
  video.load()
})

const nav = document.querySelectorAll('nav a')
function updateNavigation() {
  let active = nav[0]
  for (const link of nav) {
    if (document.querySelector(link.hash).getBoundingClientRect().top < innerHeight * .4) active = link
  }
  if (scrollY + innerHeight >= document.documentElement.scrollHeight - 1) active = nav[nav.length - 1]
  for (const link of nav) {
    if (link === active) link.setAttribute('aria-current', 'location')
    else link.removeAttribute('aria-current')
  }
}
window.addEventListener('scroll', updateNavigation, { passive: true })
updateNavigation()
