// Each season has its own time trial. Lighting doesn't change the physics.
import { additions } from './regions.js'
import { bikes } from './kit.js'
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
// The original path stays readable by earlier builds. Only airborne frames
// need the two velocity components and ground level below the rider.
const motionFields = ['v','frontBrake','rearBrake','side','forkSpeed','shockSpeed','moisture','wet','intensity']
function motionSample(r, stamp) {
  const row = [stamp]
  for (const key of motionFields) row.push(Math.round(unit * (r[key] ?? 0)))
  if (r.air) row.push(Math.round(unit * (r.air.vy ?? 0)), Math.round(unit * (r.air.vs ?? r.v)), Math.round(unit * r.ground))
  return row
}

// Validate each channel separately. A broken animation must never erase a score.
export function readRecord(pb) {
  if (!pb || !(pb.time > 0 && Number.isFinite(pb.time) && Number.isFinite(pb.distance) && pb.distance >= 0)) return null
  const { path, motion, splits } = pb
  const valid = Array.isArray(path) && path.length >= 2 && path.length <= 2001 &&
    path.every((row,i) => Array.isArray(row) && row.length >= 15 && row.length <= fields.length &&
      row.length === path[0].length && row.every(Number.isFinite) &&
      (i ? row[0] > path[i-1][0] : row[0] === 0) && row[0] <= Math.round(pb.time * unit))
  const aligned = valid && motion?.version === 1 && Array.isArray(motion.rows) &&
    motion.rows.length === path.length && motion.rows.every((row,i) =>
      Array.isArray(row) && row.length === 1 + motionFields.length + (path[i][14] ? 3 : 0) &&
      row[0] === path[i][0] && row.every(Number.isFinite))
  const timed = Array.isArray(splits) && splits.every((at,i) =>
    Number.isFinite(at) && at > (splits[i-1] ?? 0) && at <= pb.time + 1e-6)
  const kit = Array.isArray(pb.kit) && (pb.kit[8] == null || Number.isInteger(pb.kit[8]) && bikes[pb.kit[8]])
  return { ...pb, path: valid ? path : null, motion: aligned ? motion : null,
    splits: timed ? splits : null, kit: kit ? pb.kit : undefined }
}

function sample(r, t) {
  return fields.map((k) =>
    Math.round(unit * (k === 'air' ? Number(!!r.air) : k === 'ground' && r.air ? r.air.y - t.y(r.s) : r[k])),
  )
}
export function playback(path, time, motion, t) {
  // Round-trip stored millisecond timestamps without stepping into the previous frame.
  const ms = time * unit
  const at = Math.abs(ms - Math.round(ms)) < 1e-7 ? Math.round(ms) : ms
  if (!path || path.length < 2 || at < path[0][0] || at > path.at(-1)[0]) return null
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
  if (motion) {
    const left = motion.rows[lo], right = motion.rows[hi]
    const lerp = i => (left[i] + (right[i] - left[i]) * u) / unit
    motionFields.forEach((key,i) => { pose[key] = lerp(i+1) })
    if (pose.air && t) {
      // At take-off and touchdown never blend flight against zero velocity.
      const start = 1 + motionFields.length
      const flight = i => a[14] && b[14] ? lerp(i) : (a[14] ? left : right)[i] / unit
      pose.air = { y:t.y(pose.s)+pose.ground, vy:flight(start), vs:flight(start+1) }
      pose.ground = flight(start+2)
    }
  } else {
    pose.v = Math.hypot(b[1]-a[1], b[2]-a[2]) / Math.max(1, b[0]-a[0])
  }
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
  const splits = [], path = [], rows = []
  function capture(r) {
    const frame = sample(r,t)
    path.push(frame)
    rows.push(motionSample(r,frame[0]))
  }
  capture(initial)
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
      capture(r)
      next += interval
      // Bound storage even for a very long ride.
      if (path.length >= 2001) {
        for (let i = 1; i <= 1000; i++) {
          path[i] = path[2 * i]
          rows[i] = rows[2 * i]
        }
        path.length = rows.length = 1001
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
    // A pagehide save can be followed by more riding. Keep the extra endpoint
    // out of the live sampling grid, including when it rounds to the last ms.
    const pb = { time:r.time, distance:Math.floor(r.s), stats, splits, path, motion:{ version:1, rows } }
    if (!r.fall) {
      const frame = sample(r,t)
      const count = path.length - Number(frame[0] === path.at(-1)[0])
      pb.path = path.slice(0,count)
      pb.motion.rows = rows.slice(0,count)
      pb.path.push(frame)
      pb.motion.rows.push(motionSample(r.finishSpeed == null ? r : { ...r, v:r.finishSpeed }, frame[0]))
    }
    return pb
  }
  return run
}
