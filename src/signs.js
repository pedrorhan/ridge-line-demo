// Local trail pictograms. All paths use a 48-unit grid.
const icon = (body, color = '#ffb649') =>
  `<svg aria-hidden="true" viewBox="0 0 48 48" fill="none" style="stroke:${color};stroke-width:3.2" stroke-linejoin="round" stroke-linecap="round">${body}</svg>`
const path = (d) => '<path d="' + d + '"/>'
const mirror = (body) => '<g transform="translate(48 0) scale(-1 1)">' + body + '</g>'
const key = (k) => '<kbd>' + k + '</kbd>'
const cyan = '#71dfff'
const mint = '#67efbb'
const arrow = path('M5 24H39M26 11L39 24 26 37')
const wind = path('M4 16H26a5 5 0 1 0-5-5M8 24H44M38 18L44 24 38 30M4 32H23a5 5 0 1 1-5 5')
const edge =
  '<path fill="#ff5b36" stroke="none" d="M4 7H12L8 18 13 29 9 41H4Z"/>' + path('M14 24H42M30 12L42 24 30 36')
const wheel = '<circle cx="24" cy="24" r="15"/><circle cx="24" cy="24" r="3"/>'
const crank = icon(wheel + path('M24 24L35 35H43M24 24L13 13H5'), mint)
const jump = icon(path('M4 37H12L20 28M30 37H44M12 21Q25 1 39 23M39 14V23H30'))
const up = path('M24 41V7M11 20L24 7 37 20')
const bike =
  '<g transform="rotate(-23 24 25)"><circle cx="11" cy="29" r="8"/><circle cx="37" cy="29" r="8"/>' +
  path('M11 29L18 16 23 29H11M23 29L31 16H18M37 29L29 11H34M15 16H20') +
  '</g>'
const narrow = icon(
  path('M6 42V32L16 18V6M42 42V32L32 18V6') + '<path stroke="white" stroke-dasharray="5 6" d="M24 42V6"/>',
)
const leaf = icon(
  '<path fill="#f39231" stroke="#ffca63" d="M8 34Q1 14 34 6Q34 22 26 29Q18 36 8 34Z"/><path stroke="#683714" stroke-width="2.6" d="M5 39L26 15M14 29L15 21M14 29L22 28"/><path fill="#66d7ff" stroke="#beefff" stroke-width="2" d="M36 20Q22 40 36 42Q50 40 36 20Z"/>',
)
const ice = icon(
  path(
    'M24 4V44M17 9L24 15 31 9M17 39L24 33 31 39M6 14L42 34M6 34L42 14M7 21L14 18 13 10M35 38L34 30 41 27M7 27L14 30 13 38M35 10L34 18 41 21',
  ),
  cyan,
)
const soft = icon(
  '<circle cx="24" cy="16" r="11"/>' + path('M5 26L12 27Q24 37 36 27L43 26M9 36H13M21 40H26M35 36H38'),
)
const gravel = icon(path('M5 34L9 25 17 27 19 35ZM23 37L27 28 37 25 43 35ZM15 19L21 10 29 12 32 18Z'))
const slow = icon(path('M8 9L24 22 40 9M8 25L24 38 40 25'), '#ff956d')
const wide = icon(
  '<circle cx="24" cy="24" r="15" fill="#16885d" stroke="#7dffba"/>' + path('M24 32V16M17 23L24 16 31 23'),
  'white',
)
const shortcut = icon(
  '<path fill="#ea5915" stroke="#ffc476" d="M24 4L44 24 24 44 4 24Z"/>' + path('M24 32V16M17 23L24 16 31 23'),
  'white',
)
const bend = path('M12 42V27Q12 15 24 15H41M31 5L41 15 31 25')
const signs = {
  slowL: [icon(mirror(bend),'#ff956d'), 'Sol viraj · Yavaşla'],
  slowR: [icon(bend,'#ff956d'), 'Sağ viraj · Yavaşla'],
  bendL: [icon(mirror(bend)), 'Sol viraj · Dönüş noktasına kalan mesafe'],
  bendR: [icon(bend), 'Sağ viraj · Dönüş noktasına kalan mesafe'],
  soil1: [gravel,'Çakıl · Virajdan önce yavaşla'],
  soil2: [icon(path('M6 17Q14 9 22 17T42 17M6 28Q14 20 22 28T42 28M6 39Q14 31 22 39T42 39'),'#da9854'),'Çamur · Hız kaybı'],
  soil3: [icon(path('M5 38L12 21 26 17 39 27 43 38ZM24 10L29 3 39 11 33 16Z')),'Gevşek kaya · Gidonu sabit tut'],
  soil4: [icon(path('M24 4Q11 20 11 29A13 13 0 0 0 37 29Q37 20 24 4Z'),cyan),'Islak taş · Sert fren yapma'],
  leaves: [leaf, 'Islak yapraklar'],
  narrow: [narrow, 'Dar geçit'],
  ice: [ice, 'Buzlu zemin'],
  soft: [soft, 'Yumuşak zemin'],
  left: [icon(mirror(edge), 'white'), 'Sağ kenar · Sola dön'],
  right: [icon(edge, 'white'), 'Sol kenar · Sağa dön'],
  gustR: [icon(wind, cyan), 'Sağa esen yan rüzgâr'],
  gustL: [icon(mirror(wind), cyan), 'Sola esen yan rüzgâr'],
  turn: [key('A') + icon(mirror(arrow)), 'Kısa dokunuşlarla sola dön'],
  pedal: [crank + key('W') + key('↑'), 'Pedal çevir'],
  done: [icon(path('M6 24L18 36 42 10'), mint), 'Kestirme tamamlandı'],
  impact: [
    icon(path('M5 25H43M24 7V25M13 14L24 25 35 14M9 39L15 33M24 42V34M39 39L33 33'), '#ff785c'),
    'Sert iniş · Dengeyi topla',
  ],
  lift: [key('J') + icon(up, cyan), 'Burnu kaldır'],
  lower: [key('L') + icon('<g transform="rotate(180 24 24)">' + up + '</g>', cyan), 'Burnu indir'],
  manual: [icon(bike, mint), 'Manual'],
  charge: [key('K') + icon(up, mint), 'Sıçramak için K tuşunu bırak'],
  speed: [jump + icon(path('M12 37L24 25 36 37M12 22L24 10 36 22'), '#ff785c'), 'Atlayış · Hızlan'],
  hold: [jump + icon(up, mint), 'Atlayış · Çizgini koru'],
}
for (const side of [-1, 1])
  for (const ramp of [false, true]) {
    const fast = shortcut + (ramp ? jump : '')
    const branch = side > 0 ? wide + fast : fast + wide
    signs['fork' + side + ramp] = [
      icon(mirror(arrow), 'white') + branch + icon(arrow, 'white'),
      (side > 0 ? 'Sağda ' : 'Solda ') + (ramp ? 'atlayışlı ' : '') + 'kestirme, diğer yönde geniş yol',
    ]
  }

export function trailSigns(el, legend) {
  for (const [picture, title] of Object.values(signs)) {
    const row = document.createElement('div')
    row.innerHTML = '<span>' + picture + '</span>' + title
    legend.append(row)
  }
  let last, distance, secondary
  return cue => {
    if (!cue) {
      if (!last) return
      if (el.firstChild) el.replaceChildren()
      el.removeAttribute('aria-label')
      el.classList.remove('braking')
      last = null
      return
    }
    const {id,value,target,next,surface,meters} = cue
    if (last && last.id===id && last.value===value && last.target===target &&
        last.next===next && last.surface===surface && last.meters===meters) return
    const [picture,title] = signs[id]
    const following = next && (next>0 ? 'bendR' : 'bendL')
    if (!last || last.id!==id || (last.value==null)!==(value==null) ||
        (last.target==null)!==(target==null) || last.next!==next || last.surface!==surface) {
      const after = following ? '<span class="following">'+signs[following][0]+'</span>' : ''
      const amount = id==='charge' ? '<meter min="0" max="100"></meter>' :
        value!=null ? '<b class="remaining"></b>' : ''
      const advisory = target!=null ? '<span class="slow">'+slow+'</span>' : ''
      const risk = surface ? '<span class="surface">'+signs[surface][0]+'<b></b></span>' : ''
      el.classList.toggle('braking',target!=null)
      el.innerHTML = advisory + picture + amount + after + risk
      distance = el.querySelector('.remaining,meter')
      secondary = el.querySelector('.surface b')
    }
    last = cue
    const amount = value==null ? '' : value+(id==='charge' ? '%' : ' m')
    const remaining = meters==null ? '' : meters+' m'
    if (id==='charge') distance.value = value
    else if (distance && distance.textContent!==amount) distance.textContent = amount
    if (secondary && secondary.textContent!==remaining) secondary.textContent = remaining
    const label = [title,amount,following && (next>0 ? 'sonra sağ' : 'sonra sol'),
      target!=null && 'Önerilen hız yaklaşık '+target+' km/sa',
      surface && signs[surface][1],remaining].filter(Boolean).join(', ')
    if (el.getAttribute('aria-label')!==label) el.setAttribute('aria-label',label)
  }
}
