// Each season has its own time trial. Lighting doesn't change the physics.
import { additions } from './regions.js'
export const raceKey = (stage, season) => 'race1.' + stage + '.' + season
export const medals = ['Altın', 'Gümüş', 'Bronz']
export function targets(stage, season) {
  return (
    [
      [60, 78, 100],
      [99, 125, 160],
      [148, 185, 234],
      null,
      [185, 230, 295],
      ...additions.map(([, r]) => r.medals),
    ][stage] || []
  ).map((seconds) => Math.round(seconds * [1.04, 1, 1.1, 1.18][season]))
}
export function medal(stage, season, time) {
  return medals[targets(stage, season).findIndex((limit) => time <= limit)] || ''
}

const fields = [
  'time',
  's',
  'x',
  'heading',
  'lean',
  'bar',
  'compression',
  'terrainPitch',
  'pitch',
  'travel',
  'crank',
  'cadence',
  'landing',
  'ground',
  'air',
  'rearTravel',
  'rearShock',
]
const unit = 1000
function sample(r, t) {
  return fields.map((k) =>
    Math.round(unit * (k === 'air' ? Number(!!r.air) : k === 'ground' && r.air ? r.air.y - t.y(r.s) : r[k])),
  )
}
export function playback(path, time) {
  const at = time * unit
  if (!path || path.length < 2 || at > path.at(-1)[0]) return null
  let lo = 0,
    hi = path.length - 1
  while (hi - lo > 1) {
    const mid = (lo + hi) >> 1
    if (path[mid][0] <= at) lo = mid
    else hi = mid
  }
  const a = path[lo],
    b = path[hi],
    u = (at - a[0]) / Math.max(1, b[0] - a[0])
  const pose = { dir: 0, fall: 0 }
  fields.forEach((k, i) => {
    // Earlier recordings share one wheel rotation.
    if (k === 'rearTravel' && a[i] == null) {
      pose.rearTravel = pose.travel
      return
    }
    if (k === 'rearShock' && a[i] == null) {
      pose.rearShock = 0
      return
    }
    let delta = (b[i] - a[i]) / unit
    if (k === 'crank' && delta < -0.01) delta += Math.PI * 2
    pose[k] = a[i] / unit + delta * u
  })
  pose.air = pose.air >= 0.5
  return pose
}
export function race(t, initial, previous) {
  const endless = !Number.isFinite(t.end)
  const step = endless ? 100 : t.end / 4
  let lastS = 0,
    lastTime = 0,
    launch = null,
    interval = 1 / 15,
    next = interval
  const stats = { speed: 0, air: 0, jump: 0 }
  const splits = [],
    path = [sample(initial, t)]
  const run = { stats, previous, split: null, add, finish }
  function add(r) {
    if (r.fall) return
    stats.speed = Math.max(stats.speed, r.v * 3.6)
    if (r.air) {
      if (!launch) launch = { x: r.x, s: r.s }
      stats.air += r.time - lastTime
    } else if (launch) {
      stats.jump = Math.max(stats.jump, Math.hypot(r.s - launch.s, r.x - launch.x))
      launch = null
    }
    while (r.s > lastS && r.s >= (splits.length + 1) * step) {
      const distance = (splits.length + 1) * step
      const at = lastTime + ((r.time - lastTime) * (distance - lastS)) / (r.s - lastS)
      const ref = previous?.splits?.[splits.length]
      splits.push(at)
      run.split = { distance, at, delta: ref == null ? null : at - ref }
    }
    lastS = r.s
    lastTime = r.time
    if (r.time >= next) {
      path.push(sample(r, t))
      next += interval
      // Bound storage even for a very long ride.
      if (path.length >= 2001) {
        for (let i = 1; i <= 1000; i++) path[i] = path[2 * i]
        path.length = 1001
        interval *= 2
        next = r.time + interval
      }
    }
  }
  function finish(r) {
    if (
      endless
        ? !r.controlled || Math.floor(r.s) <= (previous?.distance || 0)
        : r.fall || r.s < t.end || r.time >= (previous?.time ?? Infinity)
    )
      return null
    if (!r.fall && Math.round(r.time * unit) > path.at(-1)[0]) path.push(sample(r, t))
    return { time: r.time, distance: Math.floor(r.s), stats, splits, path }
  }
  return run
}
