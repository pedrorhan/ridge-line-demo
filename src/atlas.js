import { order, regions } from './regions.js'
import { locations } from './locations.js'
import { routes, trail } from './trail.js'
import { crown, drainage, flank } from './surface.js'

const byId = (id) => document.getElementById(id)
const photo = (id) => './previews/' + id + '.jpg?v=38'
const number = (id) => (id === 3 ? '∞' : String(order.indexOf(id) + 1).padStart(2, '0'))
const span = (t) => (Number.isFinite(t.end) ? t.end : 1800)
const lengthText = (id) => (id === 3 ? 'İlk 1.800 m' : routes[id][1].toLocaleString('tr') + ' m')

// Draw the playable line directly from the physics samples. Expand the lateral
// axis to reveal bends which would collapse into a single stroke at true scale.
function projection(canvas, t, mini = false) {
  const ctx = canvas.getContext('2d'),
    W = canvas.width,
    H = canvas.height
  const pad = mini ? 10 : 32,
    L = span(t),
    n = mini ? 190 : 680
  ctx.clearRect(0, 0, W, H)
  const samples = Array.from({ length: n + 1 }, (_, i) => {
    const s = (i * L) / n,
      x = t.x(s)
    return { s, x, u: pad + ((W - 2 * pad) * i) / n, row: t.section(s) }
  })
  const range = Math.max(5, ...samples.map((p) => Math.max(Math.abs(p.x), Math.abs(p.row.split?.cut ?? 0))))
  const scale = (H * 0.36) / range
  const path = (line, color, width) => {
    ctx.beginPath()
    for (const { u, x, row } of samples) ctx.lineTo(u, H * 0.5 + scale * line(x, row))
    ctx.strokeStyle = color
    ctx.lineWidth = width
    ctx.stroke()
  }
  ctx.lineJoin = ctx.lineCap = 'round'
  if (!mini) {
    // Cross-section contours at increasing depths below the crown.
    for (const side of [-1, 1])
      for (const d of [0.6, 1.5, 3, 5, 8, 12, 17, 24, 34]) {
        const pt = {}
        ctx.beginPath()
        for (const { s, u, x, row } of samples) {
          const broad = drainage(s * 0.016 + 7) * 0.64 + drainage(s * 0.033 - 8) * 0.36
          flank(s, side, row.w, x, d, broad, crown(s, side, row.w), pt)
          ctx.lineTo(u, H * 0.5 + scale * (x + pt.x))
        }
        ctx.lineWidth = 1.6
        ctx.strokeStyle = '#82afa54d'
        ctx.stroke()
      }
    path((x, r) => r.split?.cut ?? x, '#f8d592', 4)
  }
  path((x) => x, '#081824', mini ? 8 : 14)
  path((x) => x, '#ff762e', mini ? 4 : 7)
  for (const p of [samples[0], samples[n]]) {
    ctx.beginPath()
    ctx.arc(p.u, H * 0.5 + scale * p.x, mini ? 6 : 12, 0, Math.PI * 2)
    ctx.fillStyle = p.s ? '#ff7026' : '#54e1b4'
    ctx.fill()
    ctx.lineWidth = mini ? 2 : 4
    ctx.strokeStyle = 'white'
    ctx.stroke()
  }
}
function elevation(t) {
  const canvas = byId('profile'),
    ctx = canvas.getContext('2d'),
    W = canvas.width,
    H = canvas.height
  const samples = Array.from({ length: 661 }, (_, i) => t.y((i * span(t)) / 660))
  const low = Math.min(...samples),
    high = Math.max(...samples)
  ctx.clearRect(0, 0, W, H)
  ctx.beginPath()
  samples.forEach((h, i) => ctx.lineTo((i * W) / 660, 7 + ((H - 14) * (high - h)) / (high - low)))
  ctx.strokeStyle = '#7ddfc7'
  ctx.lineWidth = 4
  ctx.stroke()
  ctx.lineTo(W, H)
  ctx.lineTo(0, H)
  const gradient = ctx.createLinearGradient(0, 0, 0, H)
  gradient.addColorStop(0, '#56dab581')
  gradient.addColorStop(1, '#56dab50a')
  ctx.fillStyle = gradient
  ctx.fill()
  byId('drop').textContent = Math.round(samples[0] - samples.at(-1)) + ' m net iniş'
}

export function routeAtlas(choose, start) {
  const modal = byId('atlas'),
    list = byId('itinerary')
  let selected
  const buttons = order.map((id) => {
    const button = document.createElement('button')
    button.innerHTML =
      '<img alt="" src="' +
      photo(id) +
      '"><span><strong>' +
      routes[id][0] +
      '</strong><small>' +
      (id === 3 ? 'Sınırsız' : lengthText(id) + ' · ' + routes[id][2]) +
      '</small></span><b>' +
      number(id) +
      '</b>'
    button.onclick = () => preview(id)
    list.append(button)
    return button
  })
  function preview(id) {
    selected = id
    const t = trail(id),
      place = locations[id]
    buttons.forEach((b, i) => b.setAttribute('aria-pressed', order[i] === id))
    byId('hero').src = photo(id)
    byId('district').textContent = (
      regions[id]?.place ?? (id === 3 ? 'Sonsuz mod' : 'Klasik etap')
    ).toLocaleUpperCase('tr')
    byId('summit').textContent = routes[id][0]
    byId('facts').textContent =
      lengthText(id) +
      '  ·  ' +
      routes[id][2] +
      (place ? '  ·  ' + place.alt.toLocaleString('tr') + ' m rakım' : '')
    byId('geoPoint').textContent = place
      ? place.lat.toFixed(5) + '° K  ·  ' + place.lon.toFixed(5) + '° D'
      : id === 3
        ? 'Rota sürüş boyunca devam eder'
        : 'Sırt Hattı · Klasik seri'
    projection(byId('plan'), t)
    elevation(t)
  }
  function confirm() {
    modal.close()
    choose(selected)
  }
  byId('confirmRoute').onclick = confirm
  byId('rideRoute').onclick = () => { confirm(); start() }
  byId('closeAtlas').onclick = () => modal.close()
  modal.onkeydown = (e) => {
    if (e.key === 'Enter' && list.contains(e.target)) {
      e.preventDefault()
      selected = order[buttons.indexOf(e.target)]
      confirm()
      return
    }
    const step = { ArrowUp: -1, ArrowLeft: -1, ArrowRight: 1, ArrowDown: 1 }[e.key]
    if (!step) return
    e.preventDefault()
    const pos = (order.indexOf(selected) + step + order.length) % order.length
    preview(order[pos])
    buttons[pos].focus()
  }
  return {
    visible: () => modal.open,
    current(id, track) {
      byId('postcard').src = photo(id)
      projection(byId('miniRoute'), track, true)
    },
    open(id) {
      preview(id)
      modal.showModal()
      const active = buttons[order.indexOf(id)]
      active.focus()
      active.scrollIntoView({ block: 'nearest' })
    },
  }
}
