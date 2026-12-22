import { prints } from './prints.js'
// Keep the last five seconds and one take around the highest clean jump.
// No video capture, GPU readback or writes to browser storage.
const fields =
  'time rearShock shockSpeed forkSpeed dirt frontDirt rearDirt grit soil fall x s ground heading lean bar pitch compression terrainPitch travel rearTravel skid crank cadence v offset wet rainDelay intensity gust windTravel lightning frontBrake rearBrake frontSlip rearSlip edge landing slip bump dir'.split(
    ' ',
  )
const extras = ['x', 's', 'y', 'spin', 'impact', 'vy']
const stamp = (r) => r.time + r.fall
function copy({ point, ...a }) {
  return { ...a, air: a.air && { ...a.air }, flight: a.flight && { ...a.flight }, body:a.body && {...a.body} }
}
export function recorder() {
  const ring = Array.from({ length: 640 }, () => ({ point: {} }))
  let cursor, count, peak, best, clip, marks
  function reset() {
    cursor = count = best = 0
    peak = clip = null
    marks = prints()
  }
  reset()
  function recent() {
    const out = [],
      end = stamp(ring[(cursor + ring.length - 1) % ring.length])
    for (let j = count; j > 0; j--) {
      const item = ring[(cursor + ring.length - j) % ring.length]
      if (stamp(item) >= end - 5) out.push(copy(item))
    }
    out.marks = marks
    return out
  }
  function add(r, t, contacts) {
    marks.record(r, t, contacts)
    if (clip && stamp(r) < clip.until) clip.marks.record(r, t, contacts)
    if (count && stamp(r) - stamp(ring[(cursor + ring.length - 1) % ring.length]) < 0.008) return
    const frame = ring[cursor]
    for (const k of fields) frame[k] = r[k]
    frame.body = r.body ? {...r.body,point:null} : null
    frame.frontSoil = r.frontSoil
    frame.rearSoil = r.rearSoil
    frame.nature = r.nature
    frame.wild = r.wild
    frame.balloons = r.balloons
    frame.film = r.film
    const pos = r.air || r.flight
    frame.air = r.air ? frame.point : null
    frame.flight = r.flight ? frame.point : null
    if (pos) {
      for (const k of extras) frame.point[k] = pos[k] ?? 0
      frame.point.noseFirst = pos.noseFirst
      frame.point.inner = pos.inner
    }
    count = Math.min(count + 1, ring.length)
    cursor = (cursor + 1) % ring.length
    if (r.air) {
      const h = r.air.y - t.y(r.s) - r.ground
      if (h > 0.055 && h > (peak?.h || best)) peak = { h, at: r.time }
    }
    if (peak && !r.air) {
      if (!r.fall && r.landing > 0) {
        best = peak.h
        clip = recent().filter((a) => a.time > peak.at - 1.65)
        clip.marks = prints(marks)
        clip.until = peak.at + 1.65
      }
      peak = null
    } else if (clip && stamp(r) < clip.until) clip.push(copy(frame))
  }
  return {
    reset,
    add,
    recent,
    get marks() {
      return marks
    },
    get jump() {
      return clip
    },
    get ready() {
      return count > 2
    },
  }
}

export function take(frames, jump) {
  const first = stamp(frames[0]),
    last = frames.at(-1)
  const pose = copy(frames[0])
  pose.replay = true
  pose.marks = frames.marks
  const side = last.dir || 1
  let i = 0
  function sample(seconds) {
    const now = first + seconds
    while (i > 0 && stamp(frames[i]) > now) i--
    while (i < frames.length - 2 && stamp(frames[i + 1]) <= now) i++
    const a = frames[i],
      b = frames[i + 1],
      u = Math.max(0, Math.min(1, (now - stamp(a)) / (stamp(b) - stamp(a) || 1)))
    for (const k of fields) pose[k] = a[k] + (b[k] - a[k]) * u
    if (b.crank < a.crank) pose.crank += Math.PI * 2 * u
    pose.frontSoil = a.frontSoil
    pose.rearSoil = a.rearSoil
    pose.soil = a.soil
    pose.nature = a.nature
    pose.dir = b.dir
    pose.body = a.body && {...a.body}
    if (pose.body && b.body) for (const key of ['x','s','y','angle'])
      pose.body[key] += u*(b.body[key]-pose.body[key])
    for (const k of ['air', 'flight']) {
      const p = a[k],
        q = b[k]
      pose[k] = p ? { ...p } : null
      if (p && q) for (const n of extras) pose[k][n] += u * (q[n] - p[n])
    }
    return pose
  }
  return {
    sample,
    pose,
    side,
    jump,
    duration: stamp(last) - first,
    at: 0,
    paused: false,
    angle: jump ? 1 : 0,
    speed: jump ? 0.35 : 0.7,
  }
}
