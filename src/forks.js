import { crown, drainage } from './surface.js'

// Approach and exit sit near neighbouring watershed divides, clear of bridges.
// [entry, exit, inside direction, optional broken ledge]
import { additions } from './regions.js'
const bends = [
  [
    [169, 254, 1],
    [420, 507, 1, 463],
  ],
  [
    [164, 230, 1],
    [363, 428, 1, 396],
    [627, 695, 1],
    [724, 790, -1, 755],
  ],
  [
    [147, 210, -1],
    [361, 422, 1, 390],
    [660, 770, 1],
    [839, 901, 1, 868],
  ],
  null,
  [
    [146, 226, 1],
    [368, 448, 1, 408],
    [663, 743, 1],
    [1106, 1186, 1, 1146],
    [1284, 1355, -1],
  ],
  ...additions.map(([, r]) => r.forks),
]
const smooth = (x) => (x <= 0 ? 0 : x >= 1 ? 1 : x * x * (3 - 2 * x))
const abs = Math.abs
export function forks(stage, x) {
  function plan(a, b, side, jump) {
    return { a, b, side, jump, start: x(a), end: x(b) }
  }
  const fixed = bends[stage]?.map((args) => plan(...args))
  // In endless mode follow the strongest bend between consecutive bridges.
  const cache = new Map()
  function endless(n) {
    if (!cache.has(n)) {
      const a = 140 + n * 420
      let best = null,
        score = 0
      for (let j = 1; j <= 9; j++) {
        const c = a + 35 * j
        const bend = (x(c - 35) + x(c + 35)) / 2 - x(c)
        if (abs(bend) > score) {
          best = plan(c - 35, c + 35, Math.sign(bend), n % 2 ? c : undefined)
          score = abs(bend)
        }
      }
      if (cache.size > 8) cache.clear()
      cache.set(n, best)
    }
    return cache.get(n)
  }
  function upcoming(s) {
    if (fixed) return fixed.find((p) => s < p.b)
    const n = Math.max(0, Math.floor((s - 140) / 420))
    const f = endless(n)
    return s < f.b ? f : endless(n + 1)
  }
  function fork(s, w) {
    const f = upcoming(s)
    if (!f || s <= f.a) return null
    const u = (s - f.a) / (f.b - f.a),
      d = Math.min(s - f.a, f.b - s)
    const blend = smooth(d / 14)
    const main = x(s),
      wide = w + (1.72 - w) * blend
    const chord = f.start + (f.end - f.start) * u
    const sep = Math.max(0, (chord - main) * f.side) * blend
    const narrow =
      wide + (0.85 - 0.085 * Math.min(stage, 2) + 0.055 * drainage(s * 0.25) - wide) * smooth(sep / 3)
    const cut = main + f.side * sep
    const left = Math.min(main - wide, cut - narrow),
      right = Math.max(main + wide, cut + narrow)
    const gap = sep - wide - narrow
    const ramp = f.jump ? s - f.jump : Infinity
    const lift = 0.48 * smooth((ramp + 4) / 4)
    const hole = smooth(ramp / 0.68) * smooth((3.6 - ramp) / 0.75)
    // Solid sandstone roller on the inside line. Slow riders can roll over it.
    const crest = s-(f.a+f.b)*.5
    const roller = f.jump || sep<2 ? 0 : .41*smooth((crest+4)/4)*smooth((3-crest)/3)*smooth((sep-2)/1.5)
    const step = roller + lift * (1 - smooth(ramp / 2)) - hole * 3.8
    return { f, main, wide, cut, narrow, left, right, gap, ramp, crest, roller, step, sep }
  }
  return { fork, upcoming }
}

// The two eroded crowns form a single solid. The stone saddle sinks only
// after the shoulders separate. Neither route depends on a steering trigger.
export function lane(f, x) {
  return abs(x - f.cut) - f.narrow < abs(x - f.main) - f.wide
}
export function profile(f, s, x, out) {
  const quick = lane(f, x)
  const w = quick ? f.narrow : f.wide
  const offset = x - (quick ? f.cut : f.main)
  const u = Math.max(-1, Math.min(1, offset / w))
  const side = Math.sign(u)
  const beyond = abs(offset) - w
  const inner = side === (quick ? -f.f.side : f.f.side)
  const seam = inner ? smooth((f.gap + 1.6) / 1.8) : 1
  const soften = 1 - (1 - seam) * smooth(abs(u))
  out.height = crown(s, u, w) * soften + (quick ? f.step : 0)
  if (beyond > 0) out.height -= beyond * (1.35 + 0.42 * drainage(s * 0.48 + side) + 0.32 * beyond)
  out.u = u * soften
  out.excess = f.gap <= 0 ? Math.max(f.left - x, x - f.right) : beyond
  out.quick = quick
  return out
}

// Both shoulders stay in place. The slot widens under the cap rock before
// talus closes the bottom. Positive side is the right wall in world space.
export function canyonDepth(split, s) {
  if (!split || split.gap <= 0.24) return 0
  const depth = 100 + 35 * drainage(split.f.a * 0.083) + 13 * drainage(s * 0.073)
  return depth * smooth((split.gap - 0.24) / 2.5)
}
export function canyonWall(split, s, side, depth, total) {
  const lip = side === split.f.side ? split.cut - side * split.narrow : split.main - side * split.wide
  const z = depth / total
  const ribs =
    drainage(0.46 * s + side * 3 + 0.06 * depth) * 0.22 + drainage(0.17 * s + side * 8 - 0.025 * depth) * 0.38
  const bed = drainage(0.69 * depth + 0.16 * s) * 0.105
  const relief = smooth(depth / 1.35) * (0.21 + 1.3 * ribs + bed) + smooth(z / 0.62) * 1.35
  const edge = -(0.22 + 0.16 * drainage(s * 1.1 + side)) * smooth(depth / 0.46)
  return lip + side * Math.max(-0.28 * split.gap, Math.min(1, split.gap * 0.6) * (edge + relief))
}
