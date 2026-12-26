import { coach, comparisonKey } from './coach.js'
import { settle } from './storm.js'
import { bikes, modelIndex, handlebars, barIndex } from './kit.js'
import { stages, mission, objective, awards, badges, complete } from './career.js'
import { garage } from './workshop.js?v=57'
import { guidance } from './guidance.js'
import { trailSigns } from './signs.js?v=63'
import { routeAtlas } from './atlas.js?v=57'
import { locations } from './locations.js'
import { order, regions } from './regions.js'
import { encounters } from './nature.js'
import { race, raceKey, medals, medal, targets, playback, readRecord } from './race.js'
import { recorder, take, montage } from './replay.js'
import { createView } from './scene.js'
import { routes, trail, rider, advance } from './trail.js'
import { sound, mix } from './audio.js'
const $ = (s) => document.querySelector(s),
  on = (s, fn) => ($(s).onclick = fn)
const storage = 'webgaming:ridge-line:'
function read(k, f) {
  try {
    return JSON.parse(localStorage.getItem(storage + k)) ?? f
  } catch {
    return f
  }
}
function save(k, v) {
  try {
    localStorage.setItem(storage + k, JSON.stringify(v))
    return true
  } catch {
    return false
  }
}
const prefs = {
  showFps: true,
  quality: 2,
  season: 1,
  rainy: true,
  period: null,
  angle: 0,
  shake: true,
  auto: false,
  ghost: true,
  sensitivity: 100,
  volume: 55,
  muted: false,
  ...read('prefs', {}),
}
if (prefs.angle === 9) prefs.angle = 0
if (!Array.isArray(prefs.kit)) prefs.kit = []
let view
try {
  view = createView($('#view'))
} catch (e) {
  $('#loading').textContent = '3B görüntü başlatılamadı. WebGL 2 desteğini kontrol et.'
  throw e
}
const panel = $('#panel'),
  keys = new Set(),
  touches = new Map()
const book=read('career1',{})
let career=false, activeGoal
let stage = 0
let state = 'menu',
  t,
  r,
  index = 0,
  best = read('best', 0),
  dirty = true,
  last = 0,
  braking = false
const pad = (n) => String(n).padStart(2, '0')
const clock = (n) => pad(Math.floor(n / 60)) + ':' + pad(Math.floor(n % 60)) + '.' + (Math.floor(n * 10) % 10)
let hopTap = false
function clear() {
  hopTap = false
  if (r) r.charge = 0
  keys.clear()
  touches.clear()
  document.querySelectorAll('.held').forEach((b) => b.classList.remove('held'))
}
function set(s) {
  sampleStart = null
  state = document.body.dataset.state = s
  clear()
  dirty = true
  showSign()
}
// Keep the original save IDs, including endless mode at 3.
const atlas = routeAtlas(choose, start)
const finalStage = order.at(-2)
let introAt = 0
function cycle(direction) {
  choose(order[(order.indexOf(index) + direction + order.length) % order.length])
}
on('#prevRoute', () => cycle(-1))
on('#nextRoute', () => cycle(1))
const bikeChoice = $('#quickBike'), barChoice = $('#quickBar')
for (const bike of bikes) bikeChoice.add(new Option(bike.name))
for (const bar of handlebars) barChoice.add(new Option(bar.name))
function syncSetup() {
  bikeChoice.selectedIndex = modelIndex(prefs.kit)
  barChoice.selectedIndex = barIndex(prefs.kit)
  bikeChoice.title = bikes[bikeChoice.selectedIndex].type
  barChoice.title = handlebars[barChoice.selectedIndex].feel
}
function saveSetup() {
  syncSetup()
  dirty = true
  const saved = save('prefs', prefs)
  $('#setupAlert').textContent = saved ? '' : 'Seçim kaydedilemedi'
  return saved
}
bikeChoice.onchange = () => {
  const kit = prefs.kit ??= []
  kit[8] = bikeChoice.selectedIndex
  saveSetup()
}
barChoice.onchange = () => {
  const kit = prefs.kit ??= []
  kit[9 + modelIndex(kit)] = barChoice.selectedIndex
  saveSetup()
}
syncSetup()
function choose(i) {
  const newRoute = !t || index !== i
  index = i
  t = trail(index, prefs.season)
  atlas.current(i, t)
  r = rider(prefs.season, prefs.rainy, prefs.kit)
  if (index !== 3) stage = index
  $('#tour').setAttribute('aria-pressed', index !== 3)
  $('#endless').setAttribute('aria-pressed', index === 3)
  const period = prefs.period ?? regions[i]?.period ?? (index === 2 ? 2 : 1)
  $('#period').selectedIndex = period
  $('#autumn').hidden = prefs.season !== 2
  $('#rain').selectedIndex = prefs.rainy ? 0 : 1
  $('#season').selectedIndex = prefs.season
  view.change(t, prefs.quality, prefs.season, period)
  dirty = true
  const place = locations[i]
  $('#coordinates').textContent = place
    ? place.lat.toFixed(5) + '° K  ·  ' + place.lon.toFixed(5) + '° D  ·  ' + place.alt + ' m'
    : ''
  if (newRoute)
    introAt = place && !matchMedia('(prefers-reduced-motion: reduce)').matches ? performance.now() : 0
  const [name, end, diff] = routes[index]
  $('h1').textContent = name
  $('#stage').textContent =
    index === 3
      ? 'SONSUZ MOD'
      : 'ETAP ' +
        pad(order.indexOf(i) + 1) +
        ' / ' +
        (order.length - 1) +
        (place ? ' · ' + regions[i].place.toLocaleUpperCase('tr') : '')
  const pb = record()
  $('#info').innerHTML =
    '<svg><use href="#flag"/></svg>' +
    (index === 3
      ? 'Rekor ' +
        best +
        ' m <i></i> ' +
        (pb ? seasonName(t.season) + ' ' + pb.distance + ' m' : 'Rekor için yön ver')
      : end + ' m <i></i> ' + diff + (pb ? ' <i></i> ' + seasonName(t.season) + ' ' + duration(pb.time) : ''))
  $('#geography').hidden = !place
  $('#track').hidden = index === 3
}
function atmosphere(shuffle) {
  if (shuffle) {
    const current = $('#season').selectedIndex * 4 + $('#period').selectedIndex
    const next = (current + 1 + Math.floor(Math.random() * 15)) % 16
    $('#season').selectedIndex = Math.floor(next / 4)
    $('#period').selectedIndex = next % 4
  }
  prefs.season = $('#season').selectedIndex
  prefs.rainy = $('#rain').selectedIndex === 0
  prefs.period = $('#period').selectedIndex
  save('prefs', prefs)
  choose(index)
}
$('#rain').onchange = $('#season').onchange = $('#period').onchange = () => atmosphere(false)
on('#shuffle', () => atmosphere(true))
const tape = recorder()
let film = null,
  returnState
const cameras = ['Takip', 'Drone', 'Yakın plan', 'Yönetmen', 'Parkur kenarı', 'Tekerlek', 'Önden', 'Kablo', 'Telefoto']
let reel, activeChapter
function watch(jump, summary=false) {
  returnState = state
  film = summary ? montage(reel) : take(jump ? tape.jump : tape.recent(), jump)
  panel.close()
  set('film')
  $('#cinema').hidden = false
  $('#cinema').classList.remove('clean')
  $('#seek').max = film.duration
  $('#chapters').replaceChildren()
  $('#chapters').hidden = !film.chapters
  for (const [i,part] of (film.chapters ?? []).entries()) {
    const button=document.createElement('button')
    button.textContent=(i+1)+' · '+part.event
    button.onclick=()=>seek(part.focus)
    $('#chapters').append(button)
  }
  updateChapter()
  controls()
}
function updateChapter() {
  activeChapter=film.chapter
  const cue = $('#cue')
  cue.hidden = !film.plan.event
  cue.textContent = film.plan.event ? film.plan.event + ' · E' : ''
  cue.title = 'Olay anına git · E'
  $('#cueMark').hidden = cue.hidden
  $('#cueMark').style.left = (3+94*film.plan.focus/film.duration)+'%'
  $('#camera').title = 'Kamera değiştir · C'
  $('#rate').title = 'Oynatma hızı · V'
  $('#play').title = 'Oynat veya duraklat · Boşluk'
  $('#takeName').textContent = (film.chapters ? 'Etap özeti' : film.jump ? 'Sıçrama' : 'Sinematik tekrar') + ' · ' + routes[index][0]
  if (activeChapter) {
    const current=film.chapters.indexOf(activeChapter)
    Array.from($('#chapters').children).forEach((button,i)=>button.setAttribute('aria-current',String(i===current)))
  }
}
function controls() {
  $('#play').textContent = film.at >= film.duration ? 'Başa dön' : film.paused ? 'Oynat' : 'Duraklat'
  $('#camera').textContent = cameras[film.angle] + ' ↻'
  $('#rate').textContent = film.rate ? String(film.rate).replace('.', ',') + '×' : 'Oto hız'
  dirty = true
}
function leave() {
  film = null
  $('#cinema').hidden = true
  set(returnState)
  modal('result')
  $('#again').focus({preventScroll:true})
}
$('#cinema').addEventListener('pointerdown', e => {
  if (e.target === $('#cinema')) $('#cinema').classList.remove('clean')
})
on('#highlights', () => watch(false,true))
on('#watch', () => watch(false))
on('#jump', () => watch(true))
on('#leave', leave)
on('#play', () => {
  if (film.at >= film.duration) {
    film.at = 0
    film.paused = false
  } else film.paused = !film.paused
  controls()
})
on('#camera', () => {
  film.angle = (film.angle + 1) % cameras.length
  controls()
})
on('#rate', () => {
  const speeds = [0, 0.35, 0.7, 1]
  film.rate = speeds[(speeds.indexOf(film.rate) + 1) % speeds.length]
  controls()
})
$('#seek').oninput = e => seek(Number(e.target.value))
on('#cue', () => seek(film.plan.focus))
function seek(at) {
  film.at = Math.max(0,Math.min(film.duration,at))
  film.paused = true
  controls()
}
let encounter,
  rideCount = 0
let run,
  analysis,
  rival,
  noticeUntil = 0
const seasonName = (i) => $('#season').options[i].text
const duration = (seconds) => {
  const ms = Math.round(seconds * 1000)
  return (
    pad(Math.floor(ms / 60000)) +
    ':' +
    pad(Math.floor(ms / 1000) % 60) +
    ',' +
    String(ms % 1000).padStart(3, '0')
  )
}
const secondsText = n => Math.abs(n).toFixed(3).replace('.', ',') + ' sn'
const gap = n => !n ? 'aynı süre' : Math.abs(n)<.0005 ? '1 ms altı' : (n > 0 ? '+' : '−') + secondsText(n)
// Existing autumn runs keep their original key. Dry runs have different grip.
function recordKey(season, rainy = prefs.rainy) {
  return raceKey(index, season) + (season === 2 && !rainy ? '.dry' : '')
}
function record(season = prefs.season, rainy = prefs.rainy) {
  return readRecord(read(recordKey(season, rainy), null))
}
function recordSetup(pb) {
  return pb.kit ? bikes[modelIndex(pb.kit)].name + ' · ' + handlebars[barIndex(pb.kit)].name : 'Donanım bilinmiyor'
}
// Small all-season scores stay independent of the seasonal ghost paths.
const conditions = [[0,true],[1,true],[2,true],[2,false],[3,true]]
function modelScores() {
  const saved = read('models1.' + index, [])
  return bikes.map((_, i) => Number.isFinite(saved?.[i]) && saved[i] > 0 ? saved[i] : 0)
}
function improve(scores, model, value) {
  if (!(value > 0 && Number.isFinite(value))) return false
  if (scores[model] && (index === 3 ? value <= scores[model] : value >= scores[model])) return false
  scores[model] = value
  return true
}
function includePrevious(scores, pb) {
  if (Array.isArray(pb?.kit)) improve(scores, modelIndex(pb.kit), index === 3 ? pb.distance : pb.time)
}
function storeRun() {
  if (index === 3 && !r.controlled) return ''
  const scores = modelScores()
  // Import older bests before replacing any seasonal ghost.
  if (!scores.some(Boolean)) {
    for (const [season, rainy] of conditions) includePrevious(scores, record(season, rainy))
  }
  const model = r.bike.model
  const better = improve(scores, model, index === 3 ? Math.floor(r.s) : r.time)
  const stored = save('models1.' + index, scores)
  if (state === 'won' || state === 'lost') {
    const value = index === 3 ? scores[model] + ' m' : duration(scores[model])
    const title = bikes[model].name + (better && stored ? ' · Yeni model rekoru' : ' · Model rekoru')
    line($('#performance'), title, stored ? value : 'Kaydedilemedi')
  }
  const pb = run.finish(r)
  if (!pb) return ''
  pb.kit = run.kit
  const key = run.key
  if (save(key, pb)) return run.previous ? 'Yeni kişisel rekor' : 'İlk kişisel rekor'
  delete pb.motion
  if (save(key, pb)) return 'Rekor kaydedildi · Temel hayalet'
  delete pb.path
  return save(key, pb)
    ? 'Rekor kaydedildi · Hayalet için yer yok'
    : 'Rekor kaydedilemedi · Tarayıcı depolamasını kontrol et'
}
function endFreeRide() {
  if (index === 3 && run && (state === 'ride' || state === 'pause')) storeRun()
}
addEventListener('pagehide', endFreeRide)
function line(parent, ...labels) {
  const row = document.createElement('div')
  for (const text of labels) {
    const el = document.createElement('span')
    el.textContent = text
    row.append(el)
  }
  parent.append(row)
  return row
}
on('#scores', showScores)
function showScores() {
  const endless = index === 3,
    list = $('#seasons')
  list.replaceChildren()
  const scores = modelScores()
  $('#records .eyebrow').textContent = routes[index][0]
  $('#challenge').textContent = seasonName(prefs.season) + ' · Sürüşe başla'
  const results = [endless ? best : read('time' + index, 0)]
  let selectedRecord
  for (const [i, rainy] of conditions) {
    const pb = record(i, rainy)
    includePrevious(scores, pb)
    if (pb) results.push(endless ? pb.distance : pb.time)
    const row = line(
      list,
      seasonName(i) + (i === 2 ? (rainy ? ' · Yağmur' : ' · Kuru') : ''),
      pb ? (endless ? pb.distance + ' m' : duration(pb.time)) : '—',
      pb && !endless ? medal(index, i, pb.time) : '',
    )
    const button = document.createElement('button')
    button.append(...row.children)
    row.replaceWith(button)
    const selected = i === prefs.season && (i !== 2 || rainy === prefs.rainy)
    if (selected) selectedRecord = pb
    button.setAttribute('aria-pressed', selected)
    button.onclick = () => {
      if (selected) return
      $('#season').selectedIndex = i
      if (i === 2) $('#rain').selectedIndex = rainy ? 0 : 1
      atmosphere(false)
      showScores()
      $('#seasons [aria-pressed=true]').focus()
    }
  }
  const valid = results.concat(scores).filter(value => Number.isFinite(value) && value > 0)
  const all = valid.length && (endless ? Math.max(...valid) : Math.min(...valid))
  $('#overall').textContent =
    'Tüm mevsimler · ' + (all ? (endless ? all + ' m' : duration(all)) : 'Henüz derece yok')
  const board = $('#modelRecords')
  board.replaceChildren()
  bikes.forEach(({name}, i) => {
    const value = scores[i]
    const cell = line(board, name, value ? (endless ? value + ' m' : duration(value)) : '—')
    cell.classList.toggle('current', i === modelIndex(prefs.kit))
  })
  const goals = $('#targets')
  goals.replaceChildren()
  targets(index, prefs.season).forEach((limit, i) => line(goals, medals[i], clock(limit).split('.')[0]))
  $('#guide').textContent =
    seasonName(prefs.season) +
    ' · ' +
    (endless
      ? 'En uzun sürüşünle yarış. Kayıt için en az bir kez yön ver.'
      : 'En hızlı bitirişinle yarış. Her çeyrekte ara zamanını gör.') +
    (selectedRecord?.path ? ' Hayalet (G) · ' + recordSetup(selectedRecord)
      : selectedRecord ? ' Bu rekorun hayalet kaydı yok.' : ' Hayalet sürücü için G tuşunu kullan.')
  modal('records')
}
on('#challenge', start)
on('#retry', start)
function showTiming() {
  rival = prefs.ghost && !r.fall ? playback(run.previous?.path, r.time, run.previous?.motion, t) : null
  if (rival && Array.isArray(run.previous.kit)) rival.kit = run.previous.kit
  const split = run.split,
    badge = $('#timing b')
  let note = ''
  if (performance.now() < noticeUntil)
    note = !prefs.ghost ? 'Hayalet kapalı' : run.previous?.path ? 'Hayalet açık' : 'Hayalet kaydı yok'
  else if (split && r.time - split.at < 3.5) {
    note =
      Math.round(split.distance) + ' m · ' + (split.delta == null ? duration(split.at) : 'Rekor ' + gap(split.delta))
  } else if (!r.time)
    note = run.previous?.path
      ? 'G · ' + (prefs.ghost ? 'Hayalet · ' + recordSetup(run.previous) : 'Hayalet kapalı')
      : index === 3
        ? 'Rekor için yön ver'
        : run.previous ? 'Hayalet için rekorunu geç' : 'Hayalet için etabı bitir'
  else if (rival) {
    const lead = Math.round(rival.s - r.s)
    note = lead === 0 ? 'Baş başa' : Math.abs(lead) + ' m ' + (lead > 0 ? 'geridesin' : 'öndesin')
  }
  if (activeGoal) updateLabel(goalLabel, activeGoal.progress(r, run.stats, clock))
  const timer = $('#timing span'),
    text = clock(r.time)
  if (timer.textContent !== text) timer.textContent = text
  if (badge.textContent !== note) badge.textContent = note
}
function showAnalysis(mode) {
  const panel = $('#analysis')
  panel.hidden = mode === 'pause'
  panel.open = false
  if (panel.hidden) return
  const eligible = index !== 3 || r.controlled
  const key = comparisonKey(run.key, run.kit)
  const data = analysis.report(r, eligible ? read(key, null) : null)
  const box = $('#breakdown')
  box.replaceChildren()
  $('#advice').textContent = data.tip
  const { change, times, turns, clean, landings, smooth, slides, saves, brake } = data
  const delta = n => !n ? 'aynı süre' : secondsText(n) + (n<0 ? ' hızlı' : ' yavaş')
  $('#comparison').textContent = change ?
    'Aynı donanımla önceki denemeye göre ilk ' + change.total.to + ' m · ' + delta(change.total.delta) : ''
  if (change) {
    for (const part of [change.best,change.worst]) {
      if (part && change.total.to>50)
        line(box, part.from + '–' + part.to + ' m', delta(part.delta)).className = part.delta<0 ? 'gain' : 'loss'
    }
  } else line(box, !eligible ? 'Karşılaştırma için en az bir kez yön ver.'
    : 'Aynı bisiklet ve gidonla iki denemede de ilk 50 m’yi tamamla.')
  line(box,'Temiz viraj', turns ? clean + ' / ' + turns : '—')
  line(box,'Dengeli iniş', landings ? smooth + ' / ' + landings : '—')
  line(box,'Kontrollü kayma', slides)
  line(box,'Kenardan toparlanma', saves)
  line(box,'Frenle geçen süre', '%' + brake)
  if (eligible && times.length && !save(key,times)) line(box,'Ara süreler kaydedilemedi.')
}
function performanceSummary(mode) {
  const box = $('#performance'),
    won = mode === 'won'
  box.replaceChildren()
  $('#retry').hidden = !won || index === finalStage
  if (career) {
    const goal=mission(index).title
    if (won) {
      const result=complete(book,index,t.season,r,run.stats)
      line(box,goal,result.passed?'✓ Tamamlandı':'Tekrar dene')
      for(const badge of result.unlocks) line(box,'Başarım',badge).className='honor'
      if(!save('career1',book)) line(box,'Kariyer kaydedilemedi')
    } else line(box,'Görev',goal)
  }
  if (mode === 'pause') return
  const award = won ? medal(index, t.season, r.time) : ''
  const message = won || index === 3 ? storeRun() : ''
  if (message || award) line(box, message, award).className = 'honor'
  if (won && run.previous)
    line(box, 'Önceki rekor · ' + recordSetup(run.previous), duration(run.previous.time), gap(r.time - run.previous.time))
  if (won && award !== 'Altın') {
    const limits = targets(index, t.season)
    const i = limits.findLastIndex((limit) => r.time > limit)
    if (i >= 0) line(box, medals[i] + ' için', gap(limits[i] - r.time))
  }
  const { speed, air, jump } = run.stats
  const num = (n) => n.toFixed(1).replace('.', ',')
  if (r.shortcuts) line(box, 'Geçilen kestirme', r.shortcuts)
  line(box, 'En yüksek hız', num(speed) + ' km/sa')
  line(box, 'Havada geçen süre', num(air) + ' sn')
  line(box, 'En uzun sıçrama', num(jump) + ' m')
}
function start() {
  endFreeRide()
  sound()
  panel.close()
  r = rider(prefs.season, prefs.rainy, prefs.kit)
  r.wild = Math.random() < 0.57
  encounter = encounters(t, $('#period').selectedIndex === 3, r.wild)
  r.balloons = Math.random() < 0.52
  film = null
  $('#cinema').hidden = true
  run = race(t, r, record())
  run.key = recordKey(t.season)
  run.kit = prefs.kit.slice(0,12)
  run.kit[8] = r.bike.model
  run.kit[9 + r.bike.model] = barIndex(prefs.kit)
  reel = activeChapter = null
  analysis = coach(t)
  activeGoal = career ? objective(index, t.season) : null
  goalLabel.hidden = !activeGoal
  noticeUntil = 0
  rival = null
  tape.reset()
  r.marks = tape.marks
  r.film = rideCount++ % 2 === 0
  set('ride')
  last = performance.now()
}
function modal(id) {
  panel.scrollTop = 0
  clear()
  for (const el of panel.querySelectorAll(':scope > div')) el.hidden = el.id !== id
  panel.querySelector('form').hidden = id === 'result' && state !== 'pause'
  if (!panel.open) panel.showModal()
}
function result(mode) {
  set(mode)
  $('#summary').textContent = routes[index][0].toLocaleUpperCase('tr')
  $('#result h2').textContent = {
    pause: 'Mola',
    lost: r.missedJump ? 'Sıçrama kısa kaldı' : r.dir < 0 ? 'Sol kenardan taştın' : 'Sağ kenardan taştın',
    won: 'Etap tamamlandı',
  }[mode]
  $('#pauseSettings').hidden = mode !== 'pause'
  $('#runKit').textContent = recordSetup(run) + ' gidon · ' + seasonName(t.season)
  $('#result p').textContent =
    Math.floor(r.s) +
    ' m  ·  ' +
    (mode === 'won' ? duration(r.time) : clock(r.time)) +
    (index === 3 ? '  ·  Rekor ' + best + ' m' : '')
  if (index !== 3 && mode !== 'pause') {
    const key = 'distance' + index
    const distance = Math.max(read(key, 0), Math.floor(r.s))
    save(key, distance)
    if (mode === 'lost') $('#result p').append(document.createElement('br'), 'En iyi: ' + distance + ' m')
  }
  if (index === 3 && !r.controlled && mode === 'lost') {
    $('#result p').append(document.createElement('br'), 'Rekor için sürüşte en az bir kez yön ver.')
  }
  performanceSummary(mode)
  showAnalysis(mode)
  $('#again').textContent =
    mode === 'pause' ? 'Devam et' : mode === 'won' && index !== finalStage ? 'Sonraki etap' : 'Tekrar sür'
  reel = mode==='pause' ? null : tape.summary(mode==='won')
  $('#highlights').hidden = !reel || reel.length<2
  $('#clips').hidden = !tape.ready
  $('#jump').hidden = !tape.jump
  $('#watch').textContent = r.time + r.fall < 4.95 ? '▶ Sürüşü izle' : '▶ Son 5 saniye'
  modal('result')
  $('#again').focus({preventScroll:true})
}
function pause() {
  if (state === 'ride' && !panel.open) result('pause')
}
function resume() {
  panel.close()
  last = performance.now()
  set('ride')
}
on('#again', () => {
  if (state === 'pause') return resume()
  if (state === 'won' && index !== finalStage) cycle(1)
  start()
})
on('#home', () => {
  endFreeRide()
  panel.close()
  career=false
  set('menu')
  choose(index)
})
function backToParent() {
  if (!$('#instructions').hidden && fromSettings) {
    settings(fromPause)
    return true
  }
  if (!$('#prefs').hidden && fromPause) {
    result('pause')
    return true
  }
  return false
}
panel.querySelector('form').onsubmit = e => {
  if (backToParent()) e.preventDefault()
}
panel.oncancel = (e) => {
  if (backToParent()) e.preventDefault()
  if (state === 'won' || state === 'lost') e.preventDefault()
}
panel.onclose = () => {
  if (state === 'pause' && !panel.open) resume()
}
on('#career', () => {
  const list=$('#missions'), achievements=$('#achievements')
  list.replaceChildren()
  achievements.replaceChildren()
  const earned=awards(book)
  const finished = stages.filter(id => book[id]).length
  const done = stages.filter(id => book[id]?.done).length
  $('#careerCount').textContent = finished + ' / ' + stages.length + ' etap · ' + done + ' görev'
  $('#careerMeter').max = stages.length
  $('#careerMeter').value = finished
  const next = stages.find(id => !book[id]) ?? stages.find(id => !book[id]?.done)
  $('#continueTour').hidden = next == null
  if (next != null) {
    $('#continueTour').textContent = (finished ? 'Devam et · ' : 'Başla · ') + routes[next][0]
    $('#continueTour').onclick = () => { career=true; choose(next); start() }
  }
  badges.forEach((label,j)=>line(achievements,earned[j]?'✓':'○',label))
  stages.forEach((id,j)=>{
    const entry=book[id], locked=j>0 && !book[stages[j-1]]
    const b=document.createElement('button')
    b.disabled=locked
    if (locked) b.title = routes[stages[j-1]][0] + ' etabını bitir'
    if (id === next) b.className='nextMission'
    const title=document.createElement('strong'), task=document.createElement('small')
    title.textContent=pad(j+1)+'  '+routes[id][0]+'  ·  '+(locked?'Kilitli':entry?.medal || (entry?'Bitti':'Başla'))
    task.textContent=(entry?.done?'✓ ':'○ ')+mission(id).title
    b.append(title,task)
    b.onclick=()=>{ career=true; choose(id); start() }
    list.append(b)
  })
  modal('journey')
})
on('#tour', () => atlas.open(index === 3 ? stage : index))
on('#endless', () => choose(3))
on('#start', start)
on('#restart', start)
on('#stop', pause)
on('#browse', () => atlas.open(index))
let fromPause = false, fromSettings = false
function settings(paused) {
  fromPause = paused
  $('#settingsDone').textContent = paused ? 'Molaya dön' : 'Bitti'
  modal('prefs')
  $('#quality').focus({preventScroll:true})
}
on('#settings', () => settings(false))
on('#pauseSettings', () => settings(true))
on('#settingsDone', () => fromPause ? result('pause') : panel.close())
on('#workshop', () => {
  modal('garage')
  garage(prefs.kit ??= [], awards(book), prefs.quality, saveSetup)
})
function instructions(nested) {
  fromSettings = nested
  $('#got').textContent = nested ? 'Ayarlara dön' : 'Anladım'
  $('#got').onclick = () => nested ? settings(fromPause) : panel.close()
  modal('instructions')
  $('#got').focus({preventScroll:true})
}
on('#help', () => instructions(false))
on('#how', () => instructions(true))
function speaker() {
  const value = $('#volume').previousElementSibling
  if (value?.tagName === 'OUTPUT') value.value = prefs.muted || !prefs.volume ? 'Sessiz' : '%' + prefs.volume
  $('#audio use').setAttribute('href', prefs.muted || !prefs.volume ? '#mute' : '#speaker')
  $('#audio').title = prefs.muted || !prefs.volume ? 'Sesi aç' : 'Sesi kapat'
}
on('#audio', () => {
  sound()
  prefs.muted = !prefs.muted && prefs.volume > 0
  if (!prefs.volume) $('#volume').value = prefs.volume = 55
  save('prefs', prefs)
  speaker()
})
$('#expand').hidden = !document.fullscreenEnabled
on('#expand', () => {
  ;(document.fullscreenElement
    ? document.exitFullscreen()
    : document.documentElement.requestFullscreen()
  ).catch(() => {})
})
$('#fps').hidden = !prefs.showFps
for (const k of ['showFps', 'quality', 'angle', 'shake', 'auto', 'ghost', 'sensitivity', 'volume']) {
  const el = $('#' + k)
  if (!el) continue
  const check = el.type === 'checkbox'
  el[check ? 'checked' : 'value'] = prefs[k]
  const output = el.type === 'range' ? document.createElement('output') : null
  if (output) {
    output.htmlFor.add(k)
    el.before(output)
    output.value = '%' + el.value
  }
  el.oninput = () => {
    if (output) output.value = '%' + el.value
    prefs[k] = check ? el.checked : +el.value
    if (k === 'volume') {
      prefs.muted = false
      sound()
      speaker()
    }
    if (k === 'showFps') $('#fps').hidden = !prefs.showFps
    if (k === 'quality') view.configure(prefs.quality)
    dirty = true
    save('prefs', prefs)
  }
}
const codes = {
  KeyJ: 'back',
  KeyK: 'hop',
  KeyL: 'forward',
  KeyW: 'gas',
  ArrowUp: 'gas',
  KeyS: 'brake',
  ArrowDown: 'brake',
  Space: 'front',
  KeyA: 'left',
  ArrowLeft: 'left',
  KeyD: 'right',
  ArrowRight: 'right',
}
addEventListener('keydown', (e) => {
  if (atlas.visible()) return
  if (e.code === 'KeyR' && state !== 'menu' && !e.repeat && !e.metaKey && !e.ctrlKey) {
    start()
    return
  }
  if (film) {
    if (e.code==='KeyH') {
      if (!e.repeat) $('#cinema').classList.toggle('clean')
      return
    }
    if (e.code==='ArrowLeft' || e.code==='ArrowRight') {
      e.preventDefault()
      seek(film.at + (e.code==='ArrowRight' ? 1 : -1)/30)
      return
    }
    if (e.code==='KeyE' && film.plan.event) {
      seek(film.plan.focus)
      return
    }
    const key = { Escape: '#leave', Space: '#play', KeyC: '#camera', KeyV: '#rate' }[e.code]
    if (key) {
      e.preventDefault()
      if (!e.repeat) $(key).click()
    }
    return
  }
  if (panel.open) {
    // Resume before the next keydown. The native dialog close event is queued
    // and could otherwise clear a brake pressed immediately after Escape.
    if (state === 'pause' && e.code === 'Escape' && !$('#result').hidden) {
      e.preventDefault()
      if (!e.repeat) resume()
    }
    return
  }
  if (state === 'menu') {
    if (e.repeat || e.target.tagName === 'SELECT') return
    if (e.code === 'Enter' && document.activeElement === document.body) start()
    if (e.code === 'ArrowLeft' || e.code === 'ArrowRight') {
      e.preventDefault()
      cycle(e.code === 'ArrowLeft' ? -1 : 1)
      $('#start').focus()
    }
    return
  }
  if (e.code === 'KeyG' && !e.repeat && !e.ctrlKey && !e.metaKey) {
    $('#ghost').checked = prefs.ghost = !prefs.ghost
    noticeUntil = performance.now() + 1500
    showTiming()
    save('prefs', prefs)
    return
  }
  if (e.code === 'Escape') {
    e.preventDefault()
    if (!e.repeat) pause()
    return
  }
  if (codes[e.code]) {
    e.preventDefault()
    if (e.code === 'KeyK' && !e.repeat && !r.air) hopTap = true
    keys.add(e.code)
  }
})
addEventListener('keyup', (e) => keys.delete(e.code))
if (navigator.maxTouchPoints) document.body.classList.add('mobile')
addEventListener('pointerdown', (e) => {
  if (e.pointerType === 'touch') document.body.classList.add('mobile')
})
for (const b of document.querySelectorAll('[data-key]')) {
  b.onpointerdown = (e) => {
    e.preventDefault()
    b.setPointerCapture(e.pointerId)
    touches.set(e.pointerId, b.dataset.key)
    b.classList.add('held')
  }
  b.onpointermove = (e) => {
    if (!touches.has(e.pointerId)) return
    const target = document.elementFromPoint(e.clientX, e.clientY)?.closest('[data-key]')
    if (target && target.parentElement === b.parentElement) {
      touches.set(e.pointerId, target.dataset.key)
      highlight()
    }
  }
  b.onlostpointercapture =
    b.onpointercancel =
    b.onpointerup =
      (e) => {
        touches.delete(e.pointerId)
        highlight()
      }
}
function highlight() {
  const pressed = new Set(touches.values())
  for (const el of document.querySelectorAll('[data-key]'))
    el.classList.toggle('held', pressed.has(el.dataset.key))
}
const down = (k) => [...keys].some((c) => codes[c] === k) || [...touches.values()].includes(k)
addEventListener('blur', () => {
  clear()
  pause()
})
document.onvisibilitychange = () => {
  if (document.hidden) {
    pause()
    mix(0, r, false, false)
  }
}
$('#view').addEventListener('webglcontextlost', (e) => {
  e.preventDefault()
  pause()
})
$('#view').addEventListener('webglcontextrestored', () => {
  view.configure(prefs.quality)
  dirty = true
})
addEventListener('resize', () => {
  view.configure(prefs.quality)
  dirty = true
})
// Count completed ride frames using wall time, independent of the simulation cap.
const fps = $('#fps'), goalLabel = $('#objective')
const speedLabel = $('#speed'),
  distanceLabel = $('#meters'),
  showSign = trailSigns($('#warning'), $('#signs'))
const progress = $('#track div')
function updateLabel(element, value) {
  if (element.textContent !== value) element.textContent = value
}
let sampleStart, frames
function frame(now) {
  const dt = Math.max(0, Math.min(0.1, (now - last) * 0.001))
  last = now
  if (state === 'ride' && !panel.open) {
    view.pace(dt)
    const turn = +down('right') - down('left')
    const rear = down('brake'),
      front = down('front')
    braking = rear || front
    const balance = +down('forward') - down('back')
    const hop = down('hop')
    const pedal = prefs.auto || down('gas')
    const waiting = r.time === 0 && (!pedal || braking)
    if (waiting && t.season === 2 && r.intensity) {
      r.rainDelay += dt
      settle(r,t.season,dt)
    }
    const steps = waiting ? 0 : Math.ceil(dt * 100)
    for (let j = 0; j < steps; j++) {
      const from = r.s
      advance(r, t, dt / steps, turn, pedal, rear, prefs.sensitivity / 100, front, balance, hop || hopTap)
      hopTap = false
      // Stop the timer at the line, independent of the frame's remaining substeps.
      if (!r.fall && r.s > t.end && from < t.end) {
        r.time -= (dt / steps) * ((r.s - t.end) / (r.s - from))
        r.s = t.end
      }
      encounter(r)
      run.add(r)
      const event=analysis.add(r, braking)
      tape.add(r, t, view.contacts(r), event)
      if (r.s >= t.end && !r.fall) break
    }
    showTiming()
    if (index === 3 && r.controlled && Math.floor(r.s) > best) save('best', (best = Math.floor(r.s)))
    updateLabel(speedLabel, String(r.s >= t.end ? 0 : Math.round(r.v * 3.6)))
    updateLabel(
      distanceLabel,
      Math.floor(r.s) + (index === 3 ? ' m · Rekor ' + best + ' m' : ' / ' + t.end + ' m'),
    )
    if (index !== 3) progress.style.transform = 'scaleX(' + Math.min(1, r.s / t.end) + ')'
    showSign(guidance(t,r,pedal))
    if (r.fall > 1.57) result('lost')
    else if (r.s >= t.end && !r.fall) {
      r.finishSpeed = r.v
      r.arrival = 0
      r.v = 0
      r.steer = 0
      r.s = t.end
      if (r.time < read('time' + index, Infinity)) save('time' + index, r.time)
      result('won')
    }
    dirty = true
  }
  if (state === 'won' && r.arrival < 2.4) {
    r.arrival += dt
    dirty = true
  }
  const filmStep = film && !film.paused && !document.hidden ? Math.min(film.duration-film.at,dt*film.speed) : 0
  if (filmStep) {
    film.at += filmStep
    if (film.at >= film.duration) {
      film.paused = true
      controls()
    }
    dirty = true
  }
  let fly = 0
  if (introAt && state === 'menu' && !panel.open) {
    const u = Math.max(0, Math.min(1, (now - introAt) / 3200))
    fly = 1 - u * u * (3 - 2 * u)
    if (!fly) introAt = 0
    dirty = true
  } else introAt = 0
  if (dirty) {
    if (film) {
      $('#seek').value = film.at
      $('#elapsed').textContent = film.at.toFixed(2) + ' / ' + film.duration.toFixed(2) + ' sn'
      if (film.chapter!==activeChapter) updateChapter()
      view.draw(film.sample(film.at), prefs, filmStep, film.chapter?.scene ?? film)
    } else view.draw(r, prefs, dt, null, state === 'ride' ? rival : null, fly)
    if (state === 'ride' && !panel.open && !document.hidden) {
      if (sampleStart == null) {
        sampleStart = now
        frames = 0
        fps.textContent = '— FPS'
      } else {
        frames++
      }
      if (now - sampleStart >= 500) {
        fps.textContent = Math.round((frames * 1000) / (now - sampleStart)) + ' FPS'
        sampleStart = now
        frames = 0
      }
    } else sampleStart = null
    dirty = false
  }
  const audible = film?.pose ?? r
  mix(
    film?.paused || prefs.muted || (panel.open && state !== 'won') || document.hidden
      ? 0
      : prefs.volume / 100,
    audible,
    film ? audible.frontBrake > 0.25 || audible.rearBrake > 0.25 : braking,
    t.section(audible.s, audible.x).soft,
    film || (state === 'ride' && !panel.open) ? t : null,
    film ? filmStep : dt,
    r.bike.model,
    view.listener,
    film?.speed ?? 1,
  )
  requestAnimationFrame(frame)
}
speaker()
choose(order.find((i) => regions[i]?.slug === location.hash.slice(1)) ?? 0)
frame(performance.now())
$('#loading').remove()
