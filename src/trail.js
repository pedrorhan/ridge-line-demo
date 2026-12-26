import { precipitation, settle } from './storm.js'
import { groundContact } from './feedback.js'
import { setup } from './kit.js'
import { soil, soils, tyreDirt } from './ground.js'
import { forks, lane, profile, canyonDepth, canyonWall } from './forks.js'
import { tyre, wallAt, shoulderContact } from './surface.js'
import { additions, regions } from './regions.js'
export const routes = [
  ['Kızıl Sırt', 650, 'Kolay', 0],
  ['Ak Geçit', 950, 'Orta', 1],
  ['Gölge Burnu', 1250, 'Zor', 2],
  ['Sonsuz Sırt', Infinity, 'Sonsuz', 3],
  ['Babadağ', 1600, 'Zor', 4],
  ...additions.map(([id, r]) => [r.name, r.end, r.difficulty, Number(id)]),
]
export const clamp = (x, a, b) => Math.max(a, Math.min(b, x))
export function random(seed) {
  let n = seed | 0
  return () => (n = (Math.imul(n, 1664525) + 1013904223) >>> 0) / 4294967296
}
const { sin, cos, abs, sign, atan, exp } = Math
export const headAngle = (65 * Math.PI) / 180
const smooth = (u) => ((u = clamp(u, 0, 1)), u * u * (3 - 2 * u))
const pulse = (x, center, span, fade) => smooth((span - abs(x - center)) / fade)
export function trail(i, season = 1) {
  const end = routes[i][1]
  const region = i > 4 ? regions[i] : null
  const level = (s) =>
    region
      ? region.level + 0.36 * smooth(s / end)
      : i === 3
        ? clamp(s / 600, 0, 3)
        : i === 4
          ? 1.55 + 0.5 * smooth(s / 1300)
          : i
  // Independent seeded control points, indexed by distance for seamless streaming.
  const seed = (n, salt) => {
    const v = sin(n * 138.19 + i * 71.33 + salt) * 43758.5453
    return v - Math.floor(v)
  }
  const length = region?.spacing ?? [42, 33, 30, 35, 37][i]
  const knot = (n) => n * length + (n === 0 ? 5 : (seed(n, 1) - 0.5) * 6)
  const lateral = (n) =>
    n <= 0
      ? 0
      : (n % 2 ? -1 : 1) *
        (i === 1 ? -1 : 1) *
        (n === 1 ? 5.9 : (1.7 + seed(n, 2) * 3.4) * (n > 2 && seed(n, 8) < 0.18 ? -0.65 : 1))
  function x(s) {
    if (s <= 5) return 0
    let n = Math.floor(s / length)
    if (s < knot(n)) n--
    else if (s >= knot(n + 1)) n++
    const a = knot(n),
      u = smooth((s - a) / (knot(n + 1) - a))
    const line = lateral(n) * (1 - u) + lateral(n + 1) * u
    if (region)
      return (
        line *
          (1 -
            (i === 6
              ? 0.39 * (pulse(s, 252, 66, 38) + pulse(s, 522, 62, 38) + pulse(s, 930, 65, 37))
              : i === 11
                ? 0.37 * pulse(s, 1418, 70, 39)
                : 0)) +
        smooth((s - 36) / 85) * region.sweep * (sin(s / region.wave) + 0.37 * sin(s / 46 + i))
      )
    if (i !== 4) return line
    return line + smooth((s - 46) / 90) * (6 * sin(s / 91) - 4 * sin(s / 53))
  }
  // Short uphill lip and steep backside. Each watershed returns to the valley grade.
  const basin = length * 4
  // Rounded grade transitions across the summit, saddle and west shoulder.
  function descent(s) {
    if (region) {
      const [a, b, c] = region.grades
      const ease = (center) =>
        0.5 * (s - center + Math.hypot(s - center, 52) - Math.hypot(center, 52) + center)
      return a * s + (b - a) * ease(end * 0.33) + (c - b) * ease(end * 0.67)
    }
    if (i !== 4) return 0.087 * s
    const ramp = (a) => 0.5 * (s - a + Math.hypot(s - a, 46))
    return 0.216 * s - 0.21 * ramp(550) + 0.194 * ramp(930) - 0.085 * ramp(1420)
  }
  function y(s) {
    const n = Math.floor(s / basin),
      p = s - n * basin
    const crest = length * (1.42 + seed(n, 3) * 1.1),
      height = 2.1 + 0.47 * level(s)
    // A rounded roller between bends. The visible mesh and the tyres share y().
    const lip = (p - length * (0.54 + 0.1 * seed(n, 19))) / 4.7
    const roller =
      abs(lip) < 1 && n * basin + length * 0.64 + 5 < end - 16
        ? (0.245 + 0.03 * seed(n, 20)) * (1 + cos(Math.PI * lip))
        : 0
    return (
      roller -
      descent(s) +
      0.24 * sin(s * 0.19 + i) +
      0.043 * sin(0.58 * s) +
      height *
        (smooth((p - crest + 23) / 23) -
          1.52 * smooth((p - crest) / 14) +
          0.52 * smooth((p - crest - 14) / 34))
    )
  }
  // Signed distance to the nearest timber crossing, also used by the mesh and sound.
  const first = Math.round(length * 3.62), period = basin * 3
  function bridge(s) {
    const center = first + period * Math.round((s - first) / period)
    return center < 0 || center > end - 42 ? Infinity : s - center
  }
  const { fork, upcoming } = forks(i, x)
  function section(s, worldX) {
    const n = Math.floor(s / basin),
      p = s - n * basin,
      l = level(s)
    const neck = length * (1.42 + seed(n, 3) * 1.1) + (n % 3 === 1 ? -12 : 0)
    const pinch = pulse(p, neck, 17 + 2 * l, 10)
    const wind = season <= 1 ? (seed(n, 6) > 0.5 ? 1 : -1) * pulse(p, neck - 8, 9, 6) * (0.38 + 0.155 * l) : 0
    const soft = abs(p - length * (3.17 + 0.34 * seed(n, 5))) < 7 + 1.45 * l
    let w = 1.37 - 0.205 * l + 0.16 * cos(0.147 * s) + 0.09 * sin(0.32 * s)
    w += (Math.max(0.365 + (i === 3 ? 0.045 : 0), 0.81 - 0.19 * l) - w) * pinch
    // Open the exit of the exposed hairpins before the next braking zone.
    if (i === 6) w += 0.32 * (pulse(s, 249, 25, 14) + pulse(s, 926, 30, 16))
    if (i === 11) w += 0.27 * pulse(s, 1416, 27, 15)
    w += 2.8 * smooth((s - end + 14) / 13)
    // These bands also drive the visible ice and fallen leaves in land.js.
    const patch = season >= 2 ? smooth((sin(s * 0.157 + 1.7) + 0.42 * sin(s * 0.39) - 0.61) / 0.49) : 0
    const deck = smooth((9 - abs(bridge(s))) / 3)
    w += (0.91 - w) * deck
    const split = fork(s, w)
    if (split) {
      const quick = worldX != null && lane(split, worldX)
      const center = quick ? split.cut : split.main
      w = quick ? split.narrow : split.wide
      return {
        w,
        center,
        split,
        quick,
        deck,
        soft: !quick && soft,
        pinch: quick ? 1 : 0,
        l,
        wind,
        patch,
      }
    }
    return { w, deck, soft: soft && !deck, pinch, l, wind, patch }
  }
  return { x, y, bridge, first, period, section, upcoming, end, i, season, relief: true }
}
const autumnRain = 0.68
export function rider(season = 1, rainy = true, kit) {
  return {
    bike: setup(kit),
    frontContact: {},
    shoulderProbe: {},
    rearContact: {},
    ground: 0,
    air: null,
    landing: 0,
    rebound: 0,
    terrainPitch: 0,
    camber: 0,
    frontDirt: 0, rearDirt: 0, frontOff: false, rearOff: false,
    bump: 0, dirt: 0, handDirt: 0, grit: 0, soil: 0, frontSoil: 0, rearSoil: 0,
    flight: null,
    lightning: -60,
    intensity: season === 2 ? (rainy ? autumnRain : 0) : season === 1 ? 0 : 0.52,
    rainDelay: 0,
    weatherWear: 0,
    filmWater: season===2 && rainy ? autumnRain : 0,
    pools: season===2 && rainy ? .38 : 0,
    moisture: season===2 && rainy ? .56 : 0,
    snowpack: season===3 ? .52 : 0,
    wet: season === 2 && rainy ? autumnRain : 0,
    gust: 0,
    windTravel: 0,
    frontSlip: 0,
    rearSlip: 0,
    s: 0,
    x: 0,
    v: 0,
    offset: 0,
    side: 0,
    heading: 0,
    rate: 0,
    steer: 0,
    frontBrake: 0,
    rearBrake: 0,
    crank: 0,
    cadence: 0,
    pitch: 0,
    pitchRate: 0,
    charge: 0,
    recovery: 0,
    skid: 0,
    rearTravel: 0,
    bar: 0,
    follow: 0,
    lean: 0,
    roll: 0,
    bankLean: 0,
    rollSpeed: 0,
    compression: 0, rearShock: 0, forkSpeed: 0, shockSpeed: 0,
    travel: 0,
    edge: 0,
    slip: 0,
    controlled: false,
    time: 0,
    fall: 0,
    dir: 0,
  }
}
// Match the outer flank built by ridge.js. The inner lips border empty space.
function outerLip(t, s, side) {
  const { split, w, deck } = t.section(s)
  if (deck) return null
  if (!split) return { x: t.x(s), w }
  if (side === split.f.side && split.ramp >= 0 && split.ramp < 3.6) return null
  const edge = side < 0 ? split.left : split.right
  const width = side === split.f.side ? split.narrow : split.wide
  const lip = { x: edge - side * width, w: width }
  profile(split, s, edge, lip)
  return lip
}
function wheel(t, s, x, out) {
  const f = t.section(s).split
  if (!f) return tyre(t, s, x, out)
  profile(f, s, x - 0.01, out)
  const left = out.height
  profile(f, s, x + 0.01, out)
  out.cross = (out.height - left) * 50
  profile(f, s, x, out)
  out.grade = Infinity
  const side = x < f.left ? -1 : x > f.right ? 1 : 0
  if (side && out.excess > 0 && out.excess <= 1.4) {
    const start = Math.floor(s * 3) / 3
    const a = outerLip(t, start, side), b = outerLip(t, start + 1 / 3, side)
    if (a && b) shoulderContact(start, (s - start) * 3, side, a.x, b.x, a.w, b.w, out, a.height, b.height)
  }
  // Ledge flight is integrated separately. Do not pitch the frame into the hole.
  if (out.quick && f.ramp > 0 && f.ramp < 3.6) out.height -= f.step
}
// Test the new pose after steering, not the axle positions from the previous tick.
// A shelf must support both tyres. A canyon or bridge gap never counts as soil.
function canRecover(t, r, row, surface) {
  if (!t.relief || row.deck || abs(r.offset) > row.w + 1.4) return false
  if (row.split?.gap > 0 && abs(r.offset) > row.w && inside(row, sign(r.offset))) return false
  const dx = sin(r.heading), ds = cos(r.heading)
  const probe = r.shoulderProbe
  const limit = 0.62 + 0.26 * surface - 0.18 * smooth((r.v - 6) / 10)
  for (const arm of [0.64, -0.54]) {
    const s = r.s + arm * ds
    const x = r.x + arm * dx
    const axle = t.section(s, x)
    if (axle.deck || (axle.quick && axle.split.ramp >= 0 && axle.split.ramp < 3.6)) return false
    if (axle.split?.gap > 0 && row.split && axle.quick !== row.quick) return false
    wheel(t, s, x, probe)
    if (probe.excess > 0 && (probe.grade > limit || probe.drop > 0.6)) return false
  }
  return true
}
function inside(row, dir) {
  return row.split && dir === (row.quick ? -1 : 1) * row.split.f.side
}
function locate(t, r) {
  const row = t.section(r.s, r.x)
  r.offset = r.x - (row.center ?? t.x(r.s))
  if (row.split) {
    const f = row.split
    if (f.gap <= 0)
      r.offset = clamp(r.offset, -Math.max(0, row.w + f.left - r.x), Math.max(0, row.w + r.x - f.right))
    if (row.quick && f.gap > 0.5 && r.lastCut !== f.f.a) r.forkEntry = f.f.a
    if (r.forkEntry === f.f.a && r.s > f.f.b - 6) {
      r.shortcuts = (r.shortcuts || 0) + 1
      r.lastCut = f.f.a
      r.forkEntry = null
      r.cutAt = r.time
    }
  }
  return row
}
// The rails run between the outer posts. Sample both axles and the rider
// independently so a diagonal approach cannot put a wheel through the rope.
export const railing = { halfWidth: 0.95, spacing: 1.89, postsPerSide: 3, height: 0.695 }
const probes = [[0.64, 0.12], [-0.54, 0.12], [0, 0.24]]
function guardBridge(t, r, dt) {
  const d = t.bridge?.(r.s)
  const end = railing.spacing * railing.postsPerSide
  if (d == null || abs(d) > end + 0.73) return
  if (r.air && r.air.y - t.y(r.s) > railing.height) return
  const dx = sin(r.heading), ds = cos(r.heading)
  const center = r.s - d
  let shift = 0
  for (const [arm, radius] of probes) {
    const local = d + arm * ds
    if (abs(local) > end + 0.055) continue
    const along = clamp(local, -end, end)
    // Each rope has two straight spans between posts.
    const step = railing.spacing / 2
    const a = Math.floor(along / step) * step
    const x0 = t.x(center + a)
    const axis = x0 + (t.x(center + a + step) - x0) * ((along - a) / step)
    const offset = r.x + arm * dx - axis
    const limit = railing.halfWidth - radius
    const correction = clamp(offset, -limit, limit) - offset
    if (abs(correction) > abs(shift)) shift = correction
  }
  if (!shift) return
  const side = -sign(shift)
  const tangent = atan(t.x(r.s + 0.5) - t.x(r.s - 0.5))
  const angle = r.heading - tangent
  const impact = Math.max(0, side * (r.v * sin(angle) + r.side * cos(angle)))
  r.x += shift
  // Remove outward motion. Preserve the tangential component, lose speed
  // on impact and while scraping. An inward steering input is always free.
  r.v *= Math.max(0.42, 1 - 0.65 * (impact / Math.max(1, r.v)) ** 2) * exp(-dt * 0.46)
  if (r.side * side > 0) r.side = 0
  if (angle * side > 0) r.heading -= angle * (1 - exp(-dt * 32))
  if (r.rate * side > 0) r.rate *= 0.18
  if (r.air) {
    const normal = side * (r.air.vx * cos(tangent) - r.air.vs * sin(tangent))
    if (normal > 0) {
      r.air.vx -= side * normal * cos(tangent)
      r.air.vs += side * normal * sin(tangent)
    }
  }
  r.bump = Math.max(r.bump, Math.min(0.057, impact * 0.012))
}

function tumble(r,t,a,dt) {
    a.vy -= 9.81 * dt
    a.vx += r.dir * dt * 2.8 * (1 - smooth(r.fall / 0.55))
    a.x += a.vx * dt
    a.s += a.vs * dt
    a.y += a.vy * dt
    if (a.inner) {
      const split = t.section(a.s).split
      const depth = canyonDepth(split, a.s)
      if (depth > 0 && a.y < t.y(a.s) - 0.35) {
        // Scrub forward speed before a narrowing gorge closes on the rider.
        // Waiting until bottom contact can lift the bike several metres in one step.
        const ahead = t.section(a.s + a.vs * 0.22).split
        if (!ahead || (ahead.gap < split.gap && ahead.gap < 2.6))
          a.vs *= exp(-dt * 9)
        const d = clamp(t.y(a.s) - a.y, 0, depth)
        const left = canyonWall(split, a.s, -1, d, depth)
        const right = canyonWall(split, a.s, 1, d, depth)
        const pad = Math.min(0.48, (right - left) * 0.4)
        const hit = clamp(a.x, left + pad, right - pad) - a.x
        if (hit) {
          a.x += hit
          a.vx = Math.sign(hit) * Math.min(2, Math.abs(a.vx) * 0.35)
          a.impact = Math.min(1, a.impact + Math.abs(hit) * 3)
        }
        if (d >= depth - 0.6 || right - left < 1) a.vs *= Math.exp(-dt * 18)
        if (a.y < t.y(a.s) - depth) {
          a.y = t.y(a.s) - depth
          a.vy = Math.max(0, -a.vy * 0.16)
        }
      }
    }
    const intrusion =
      t.relief && !a.inner ? wallAt(t, a.s, a.y + 0.06, r.dir, a.point) + 0.45 - a.x * r.dir : 0
    if (intrusion > 0) {
      a.x += r.dir * intrusion
      a.vx = r.dir * Math.max(2.6, r.dir * a.vx + Math.min(1.2, intrusion * 16))
      a.vy *= 0.985
      a.impact = Math.min(1, a.impact + intrusion * 5)
    }
    a.impact *= exp(-dt * 7)
}
export function advance(r, t, dt, turn, gas, rear, sensitivity, front = false, balance = 0, hop = false) {
  const bike = r.bike
  if (r.fall) {
    r.fall += dt
    settle(r,t.season,dt)
    const a = r.flight
    if (!r.body) {
      r.body = {...a, point:{}, y:a.y+.98, vx:a.vx+r.dir*1.35, vs:a.vs*.79,
        vy:a.vy+1.05, angle:0, omega:(a.noseFirst?-1:1)*(2.4+.23*r.v)}
    }
    tumble(r,t,a,dt)
    const body=r.body
    tumble(r,t,body,dt)
    body.omega += dt*(body.impact*body.vs*.9 - (.23+body.impact*2)*body.omega)
    body.angle += dt*body.omega
    r.travel += r.v * dt
    r.rearTravel += r.v * dt
    r.bar += (r.dir * 0.41 - r.bar) * (1 - exp(-dt * 6))
    r.compression *= exp(-dt * 14)
    r.cadence *= exp(-dt * 9)
    return
  }
  r.time += dt
  const { s } = r,
    { soft, w, wind: exposure, patch = 0, pinch = 0, split, quick } = t.section(s, r.x)
  const season = t.season ?? 1,
    spring = season === 0,
    rain = season === 2 && r.intensity > 0,
    snow = season === 3
  const phase = r.time * 0.31 + s * 0.012 + t.i * 1.8
  if (season !== 2) r.intensity = season === 1 ? 0 : smooth(0.54 + 0.38 * sin(phase) + 0.18 * sin(phase * 2.38 + 0.63))
  settle(r,season,dt)
  if (rain && sin(phase) > .98 && precipitation(r,season)>.48 && r.time > 6 && r.time - r.lightning > 29) r.lightning = r.time
  const wind = spring
    ? exposure * (0.62 + 0.5 * r.intensity) +
      smooth(s / 15) * (0.83 - 0.63 * pinch) * r.intensity * sin(0.77 * r.time + 0.029 * s)
    : exposure
  r.gust = wind
  r.windTravel += wind * dt * 6
  const baseGrip =
    abs(t.bridge?.(s)) < 6
      ? rain
        ? 0.59
        : snow
          ? 0.49
          : 0.96
      : spring
        ? 0.92
        : rain
          ? 0.94 - r.wet * (0.32 + 0.23 * patch)
          : snow
            ? 0.68 - 0.09 * r.intensity - 0.24 * patch
            : 1
  const drag = snow ? 0.21 + 0.36 * r.intensity : spring ? 0.14 : rain ? 0.21 * r.wet : 0
  const nose = r.frontContact,
    tail = r.rearContact
  const dx = sin(r.heading),
    dsAxis = cos(r.heading)
  if (t.relief) {
    wheel(t, s + 0.64 * dsAxis, r.x + 0.64 * dx, nose)
    wheel(t, s - 0.54 * dsAxis, r.x - 0.54 * dx, tail)
  } else {
    // Planar surfaces have no crown.
    for (const wheel of [nose, tail]) Object.assign(wheel, { height: 0, cross: 0, u: 0, excess: -w })
  }
  const aType = r.air || r.pitch<-.15 ? 0 : soil(t,s+.64*dsAxis,r.x+.64*dx)
  const bType = r.air || r.pitch>.15 ? 0 : soil(t,s-.54*dsAxis,r.x-.54*dx)
  const aSoil = soils[aType], bSoil = soils[bType]
  const frontGrip = Math.min(baseGrip,aSoil[0]), rearGrip = Math.min(baseGrip,bSoil[0])
  const surface = .6*frontGrip+.4*rearGrip
  // The broader pitch tolerance above belongs to the handling model.
  // Only a touching tyre transfers dirt, leaves a print or sounds the terrain.
  r.frontOff = nose.excess > 0
  r.rearOff = tail.excess > 0
  const frontDown = groundContact(r,false,t,s+.64*dsAxis)
  const rearDown = groundContact(r,true,t,s-.54*dsAxis)
  if (frontDown) r.frontDirt = tyreDirt(t,s+.64*dsAxis,aType,dt*r.v,r.frontDirt,r.wet)
  if (rearDown) r.rearDirt = tyreDirt(t,s-.54*dsAxis,bType,dt*r.v,r.rearDirt,r.wet)
  r.frontSoil = frontDown ? aType : 0
  r.rearSoil = rearDown ? bType : 0
  r.soil = aType || bType
  r.grit = (aSoil[2]+bSoil[2])*.5
  if (frontDown || rearDown) {
    // Both wheels can spatter the frame. Only spray from the front reaches
    // the hands, with a lighter deposit than on the down tube.
    if (frontDown) {
      const deposit = aType===2 ? .022 : aType===4 ? -.018 : -.0003
      r.handDirt = clamp(r.handDirt + dt*r.v*deposit,0,.72)
    }
    const contact = r.frontSoil || r.rearSoil
    r.dirt = clamp(r.dirt + dt*r.v*(contact===2 ? .075 : contact===4 ? -.038 : -.00045),0,1)
  }
  nose.height -= aSoil[3]
  tail.height -= bSoil[3]
  const height = 0.46 * nose.height + 0.54 * tail.height
  const rise = (nose.height - tail.height) / 1.18
  // At low speeds the tyres hold a traverse until both axles approach the edge.
  const outer = Math.max(abs(nose.u), abs(tail.u))
  const centre = abs(r.offset) / w
  const support = clamp(0.5 * (outer + centre), 0, 1)
  const shoulder = smooth((support - 0.58) / 0.4)
  const oldHeight = r.ground
  r.landing *= exp(-dt * 13)
  r.rebound = Math.max(0, r.rebound - dt)
  r.ground += (height - r.ground) * (1 - exp(-dt * 21))
  if (!r.air) r.terrainPitch += (atan(rise) - r.terrainPitch) * (1 - exp(-dt * 16))
  r.camber += (clamp(-0.5 * (nose.cross + tail.cross), -1, 1) * shoulder - r.camber) * (1 - exp(-dt * 13))
  r.bump += (clamp((height - oldHeight) * 0.58, -0.055, 0.088) - r.bump) * (1 - exp(-dt * 31))
  const slope = (t.y(s - 0.5) - t.y(s + 0.5)) * cos(r.heading) - shoulder * clamp(rise, -0.26, 0.26)
  // Negative pitch raises the front wheel. Charge while both tyres
  // have support; release once to launch along the local tangent.
  r.recovery = Math.max(0, r.recovery - dt)
  const ready =
    !r.air && !r.rebound && !r.slip && !front && !rear && r.v > 1.6 && support < 0.94 && s < t.end - 1.2
  if (!ready) r.charge = 0
  else if (hop) r.charge = Math.min(0.38, r.charge + dt)
  else if (r.charge) {
    const impulse = 1.82 + 1.48 * smooth(r.charge / 0.38)
    const speed = r.v / Math.hypot(1, slope)
    r.air = {
      y: t.y(s) + r.ground,
      vy: impulse - speed * slope,
      vx: speed * dx + r.side * dsAxis,
      vs: speed * dsAxis - r.side * dx,
    }
    r.pitchRate = -0.92
    r.charge = 0
  }
  // Launch along the sandstone lip. Test actual ballistic clearance at the far rim.
  const ledge = quick && split.ramp >= -0.18 && split.ramp < 3.6
  const launch = quick && split.roller>.33 && split.crest>=-.45 && split.crest<0 &&
    !r.rebound && !front && !rear && r.v>8.5
  if ((ledge || launch) && !r.air) {
    const speed = r.v / Math.hypot(1, slope)
    r.air = {
      y: t.y(s) + r.ground,
      vy: speed * (0.18 - slope),
      vx: speed * dx + r.side * dsAxis,
      vs: speed * dsAxis - r.side * dx,
    }
  }
  // Lose normal force when the crest curves away faster than gravity.
  // Keep the launch velocity in world space, independent of bar movement.
  if (t.relief && !r.air && !r.rebound && r.v > 7 && !r.slip && support < 0.86 && s < t.end - 15) {
    const speed = r.v / Math.hypot(1, slope)
    const curvature = t.y(s + 1) + t.y(s - 1) - 2 * t.y(s)
    if (-curvature * (speed * dsAxis) ** 2 > 10.15) {
      r.air = {
        y: t.y(s) + r.ground,
        vy: -speed * slope,
        vx: speed * dx + r.side * dsAxis,
        vs: speed * dsAxis - r.side * dx,
      }
    }
  }
  const brake = front || rear
  // Separate tyre loads. Braking both wheels shares the demand.
  const brakingScale = (front && rear ? surface : front ? frontGrip : rearGrip) * ((rain || snow) && rear && !front ? .94 : 1)
  const stopping = (front ? (rear ? 13 : 11.6) : 10.2) * brakingScale
  const pull = 1 - exp(-dt * 22)
  r.frontBrake += (Number(front) - r.frontBrake) * pull
  r.rearBrake += (Number(rear) - r.rearBrake) * pull
  if (turn) r.controlled = true
  if (r.air) {
    const a = r.air
    a.vx += wind * dt
    a.y += (a.vy - 4.905 * dt) * dt
    a.vy -= 9.81 * dt
    r.x += a.vx * dt
    r.s += a.vs * dt
    guardBridge(t, r, dt)
    const next = locate(t, r)
    r.travel += r.v * dt
    r.cadence *= exp(-dt * 14)
    r.rate *= exp(-dt * 10)
    r.bar += (turn * 0.085 - r.bar) * (1 - exp(-dt * 15))
    // Shifting mass changes attitude, never the ballistic trajectory.
    r.pitchRate += dt * (balance * 10.5 - 4.9 * r.pitchRate - 6 * r.pitch)
    r.pitch = clamp(r.pitch + dt * r.pitchRate, -0.51, 0.48)
    if (abs(r.pitch) >= 0.48 && r.pitchRate * r.pitch > 0) r.pitchRate = 0
    r.rearTravel += r.v * dt * (1 - r.rearBrake)
    r.skid *= exp(-dt * 9)
    r.rearShock += (-.022-r.rearShock)*(1-exp(-dt*15))
    r.forkSpeed = r.shockSpeed = 0
    r.compression += (-0.034 - r.compression) * (1 - exp(-dt * 22))
    const base = t.y(r.s)
    const grade = t.y(r.s + 0.5) - t.y(r.s - 0.5)
    const vertical = a.vy - grade * a.vs
    r.terrainPitch +=
      (clamp(atan(a.vy / Math.hypot(a.vs, a.vx)) - atan(grade), -0.28, 0.28) - r.terrainPitch) *
      (1 - exp(-dt * 12))
    const crossing = next.quick && next.split.ramp >= -0.18 && next.split.ramp < 3.0
    const short =
      (crossing && a.y < base - 0.12) ||
      (next.quick && next.split.ramp >= 3 && next.split.ramp < 3.6 && a.y < base - 0.04)
    if (short || (abs(r.offset) > next.w + 0.22 && !canRecover(t, r, next, baseGrip))) {
      r.missedJump = !!short
      r.dir = short ? -next.split.f.side : sign(r.offset)
      r.flight = {
        ...a,
        // Airborne motion keeps horizontal coordinates on the rider until impact.
        x: r.x,
        s: r.s,
        inner: short || inside(next, r.dir),
        impact: 0,
        point: {},
        noseFirst: a.vy < 0,
        spin: r.rollSpeed * 0.1,
      }
      r.air = null
      r.fall = 0.001
    } else if (!crossing && a.y <= base + r.ground && vertical <= 0) {
      r.air = null
      // Compare the frame to the landing slope. Slightly rear-first is
      // forgiving; a steep front impact loads the fork and loses traction.
      const mismatch = r.pitch - r.terrainPitch + atan(rise)
      const penalty = Math.min(1, smooth((abs(mismatch + 0.04) - 0.16) / 0.31) * smooth(-vertical / 2) * bike.impact)
      r.recovery = 0.57 * penalty
      r.landing = clamp(-vertical / 4 * bike.impact + 0.38 * penalty, 0, 1)
      r.pitchRate = clamp(-r.pitch * 5, -2, 2)
      r.side = a.vx * dsAxis - a.vs * dx
      const kick = clamp(r.roll * 3 + r.camber, -1, 1) * penalty
      r.side += kick * 1.15
      r.rollSpeed += kick * 2.4
      r.rebound = 0.24
      r.shockSpeed = 2.1*r.landing
      r.compression = 0.115 * r.landing
      r.v = clamp(Math.hypot(a.vx, a.vs, a.vy) - 0.4 * r.landing - penalty * 2.7, 0, 18)
    }
    return
  }
  // The long arc crosses loose scree. Its rolling resistance grows with speed.
  const gravel = split && !quick ? smooth(split.gap / 1.6) * 0.073 * Math.max(0, r.v * r.v - 25) : 0
  // With the freewheel disengaged, only gravity can add speed.
  const manual = r.v > 1.5 && balance < 0 && !brake && !r.charge && !r.recovery
  const pedal = gas && !(manual && r.v > 2.5)
  // Low gears favour the lighter frame. At cruising cadence, gearing
  // narrows the difference in pedal thrust without changing air resistance.
  const cruise = smooth((r.v - 3) / 5)
  const thrust = 5.8 / bike.mass + (5.8 - 5.8 / bike.mass) * cruise * .24
  const drive = brake ? -stopping : pedal ? thrust : -1.1
  // Suspension travel changes energy lost to chatter on loose ground.
  // Both wheels contribute. Never turn rolling resistance into propulsion.
  const rollingLoss = .5*(aSoil[1]+bSoil[1])*Math.min(1,r.v/3)
  const stroke = Math.min(1, abs(r.forkSpeed) + abs(r.shockSpeed))
  const rough = Math.min(gravel, 1.75) + rollingLoss * r.grit + (soft ? .6 : 0)
  const chatter = (1 - bike.travel) * (.85 + stroke) * rough
  const downhill = smooth((slope - .05) / .2) * cruise
  const coast = !pedal && !brake ? (bike.mass - 1) * 1.6 * downhill : 0
  r.v = clamp(
    r.v +
      dt *
        (drive +
          (9.81 * slope) / Math.hypot(1, slope) -
          0.024 * r.v * r.v * bike.aero / bike.mass -
          (soft ? 0.85 : 0) -
          drag - rollingLoss -
          gravel - chatter + coast),
    0,
    18,
  )
  const v = r.v,
    edge = smooth(1 - (w - abs(r.offset)) / Math.min(0.32, w * 0.39))
  // Freewheel while coasting. Leave the cranks at their last angle.
  const cadence = pedal && !brake ? Math.min(9.8, v * 1.36) : 0
  r.cadence += (cadence - r.cadence) * (1 - exp(-dt * 16))
  if (cadence) r.crank = (r.crank + dt * r.cadence) % (2 * Math.PI)

  // Braking torque about the front contact unloads the rear. Limit the
  // rotation on loose ground and settle it as forward speed disappears.
  const transfer = r.frontBrake * stopping * (soft ? 0.55 : 1)
  const lift = front ? smooth((transfer - 5.4) / 5.6) * smooth(v / 4.2) : 0
  const back = manual ? 0.34 * smooth((v - 1.5) / 2.8) : 0
  const targetPitch = lift * (0.27 + 0.14 * smooth(v / 10)) * (rear ? 0.58 : 1) - back
  const wasRaised = r.pitch < 0
  r.pitchRate += dt * (170 * (targetPitch - r.pitch) - 16 * r.pitchRate)
  r.pitch = clamp(r.pitch + dt * r.pitchRate, -0.51, 0.48)
  if (!back && !lift && (wasRaised ? r.pitch >= 0 : r.pitch <= 0)) {
    r.pitch = 0
    r.pitchRate = 0
  }
  const unloaded = smooth(-r.pitch / 0.29)
  // A rear brake tap in a loaded turn breaks traction. Releasing it
  // restores grip progressively; countersteering shortens the slide.
  const lock = rear && !front ? smooth((v - 7.5) / 3.5) * smooth(abs(r.steer) * 1.6) * smooth(r.rearBrake) : 0
  r.skid += (lock - r.skid) * (1 - exp(-dt * (lock > r.skid ? 13 : 6)))
  const frontRisk = (1 - frontGrip) * r.frontBrake * (1 - 0.58 * r.rearBrake) * smooth(v / 6)
  const rearRisk = (1 - rearGrip) * r.rearBrake * (1 - 0.46 * r.frontBrake) * smooth(v / 5)
  r.frontSlip += (Math.min(0.85, frontRisk * 1.5) - r.frontSlip) * pull
  r.rearSlip += (Math.min(0.94, rearRisk * 2.05 + 0.83 * r.skid) - r.rearSlip) * pull
  // Do not charge the same camber twice on a knife edge. The existing
  // loose-lip penalty already covers most of the load on very narrow crests.
  const terrainLoad = smooth((w - 0.38) / 0.58)
  const correction = clamp(-turn * sign(r.offset), 0, 1) * (1 - smooth((v - 6) / 4)) * surface * terrainLoad
  const weightForward = Math.max(0, balance) * smooth(v / 6)
  const contactGrip =
    (1 - 0.18 * terrainLoad * abs(r.camber) * (1 - correction)) *
    (soft ? 0.52 : 1) *
    (1 - 0.23 * edge * (1 - correction)) *
    (brake ? 0.86 : 1)
  // Retain control authority at low speed. Braking distance still uses full surface loss.
  const grip =
    contactGrip *
    (1 + 0.055 * weightForward) *
    (1 - 0.48 * unloaded) *
    (1 - 0.75 * r.recovery) *
    (1 - (1 - surface) * (0.31 + 0.69 * smooth((v - 4.8) / 4.5))) *
    Math.sqrt(1 - r.frontSlip * r.frontSlip)
  // Single-track geometry. The rider reference sits 54 cm ahead of the rear
  // contact. At walking pace the bars dominate, at speed steer through lean.
  const wheelbase = 1.18,
    rearArm = 0.54
  const dynamic = smooth((v - 2) / 5)
  const fast = smooth((v - 7) / 7)
  const response = bike.agility + (1 - bike.agility) * fast
  const stability = 1 + (bike.stability - 1) * fast
  r.steer += (turn - r.steer) * (1 - exp(-dt * 21 * bike.agility))
  const request = r.steer * (1 - 0.73 * unloaded) * sensitivity * response * (0.038 + 0.225 / (1 + 0.065 * v * v))
  const desired = ((v * Math.tan(request)) / wheelbase) * (soft ? 0.79 : 1)
  const limit = (6.7 * grip) / Math.max(0.1, v)
  const skid = rain || snow || r.soil ? smooth((v - 4) / 5) * (1 - surface) : 0
  const target = clamp(desired * (1 - 0.31 * skid - 0.22 * r.frontSlip), -limit, limit)
  // Damped body roll stores angular momentum through release and reversal.
  const natural = (21 - 3 * dynamic) * response
  const equilibrium = atan((v * target) / 9.81)
  r.rollSpeed += dt * (natural * natural * (equilibrium - r.roll) - 1.82 * natural * r.rollSpeed)
  r.roll += dt * r.rollSpeed
  const balanced = (9.81 * Math.tan(r.roll)) / Math.max(1, v)
  const yawDemand = target + (balanced - target) * dynamic + r.skid * r.steer * 0.48
  const previous = r.rate
  r.rate +=
    (clamp(yawDemand, -limit - 0.36 * r.skid, limit + 0.36 * r.skid) - r.rate) *
    (1 - exp(-dt * (18 + 18 * smooth((v - 3) / 2)) * grip))
  // Project the rolling direction onto the 65° steering axis. At low
  // speed the hands lead the wheel, then the actual turn radius takes over.
  const tracking = atan(wheelbase * r.rate / Math.max(0.5, v))
  const rollAngle = tracking * cos(r.roll)
  const rolling = request + (rollAngle - request) * dynamic * dynamic
  const counter = clamp(0.007 * dynamic * r.rollSpeed, -0.018, 0.018)
  r.follow += (request - r.follow) * (1 - exp(-dt * 9))
  // Let go without a false turn in the other direction.
  const lead = turn * (request - r.follow)
  const hands = turn * clamp(lead, 0, 0.08) * (1 - dynamic) * smooth(v / 3) * 1.45
  const fork = atan(Math.tan(rolling) / sin(headAngle)) + hands - counter - r.skid * r.steer * 0.105
  r.bar += (clamp(fork, -0.48, 0.48) - r.bar) * (1 - exp(-dt * 48))
  const bank = sign(r.offset) * edge
  const excessForce = (desired - target) * v
  const drift =
    wind +
    (0.22 + 0.46 * terrainLoad + 1.28 * smooth((v - 5) / 5)) *
      r.camber *
      (1 - 0.68 * clamp(-r.steer * sign(r.camber), 0, 1)) -
    r.rearSlip * r.steer * (2.35 + 5 * r.skid) +
    bank * (1.72 - 0.38 * terrainLoad) * (1 - correction) * (1 - 0.88 * clamp(-r.steer * sign(bank), 0, 1)) -
    clamp(excessForce, -4, 4) * (0.48 + 0.33 * skid)
  r.side += dt * ((1-rearGrip)*r.rearSlip*turn*v*.32 + drift * Math.min(1, v * 0.5) / stability - r.side * 3.6 * stability * grip * (1 - 0.47 * r.rearSlip))
  const yaw = clamp(r.heading + dt * (previous + r.rate) * 0.5, -1.27, 1.27)
  const mid = (yaw + r.heading) * 0.5
  const ds = (dt * v) / Math.hypot(1, slope)
  // Integrate the rear contact, then rotate the frame about that point.
  // Only wind, loose edges and saturated tire forces slide the rear.
  r.x += ds * sin(mid) + dt * r.side * cos(mid) + rearArm * (sin(yaw) - sin(r.heading))
  r.s += ds * cos(mid) - dt * r.side * sin(mid) + rearArm * (cos(yaw) - cos(r.heading))
  r.heading = yaw
  guardBridge(t, r, dt)
  const frontSpeed = Math.hypot(r.v, wheelbase * r.rate + r.side)
  r.travel += dt * frontSpeed * (1 - r.frontSlip)
  r.rearTravel += dt * v * (1 - r.rearSlip)
  const next = locate(t, r)
  r.bankLean += (0.12 * bank + 0.18 * r.camber + 0.055 * wind - r.bankLean) * (1 - exp(-dt * 9))
  r.lean += (r.roll + r.bankLean - r.lean) * (1 - exp(-dt * 14))
  const load =
    (abs(t.bridge?.(s)) < 6 ? 0.009 * sin((s * 2 * Math.PI) / 0.27) : 0) +
    (front ? 0.065 : rear ? 0.03 : 0) +
    0.095 * smooth(r.charge / 0.38) -
    0.03 * unloaded +
    0.035 * Math.max(0, balance) +
    0.012 * sin(s * 3.4) +
    0.008 * sin(s * 7.4) +
    (soft ? 0.015 * sin(13 * s) : 0)
  // Damped springs with independent unsprung input and brake transfer.
  const moving = Math.min(1,v/4)
  const forkTarget = moving*(load + .65*(nose.height-oldHeight) + .019*aSoil[2]*sin(9*(s+.64)))
  const rearTarget = moving*(.014 + .054*smooth(r.charge/.38) - .018*r.frontBrake +
    .54*(tail.height-oldHeight) + (.008+.016*bSoil[2])*sin(9*(s-.54)) + .06*r.landing)
  r.forkSpeed += dt*(970/bike.travel*(clamp(forkTarget*bike.travel,-.034,.125)-r.compression)-46*r.forkSpeed)
  r.shockSpeed += dt*(635/bike.travel*(clamp(rearTarget*bike.travel,-.022,.095)-r.rearShock)-33*r.shockSpeed)
  r.compression = clamp(r.compression + dt*r.forkSpeed,-.034,.125)
  r.rearShock = clamp(r.rearShock + dt*r.shockSpeed,-.022,.095)
  // A tyre can skim the lip briefly. Which axle loses support determines the tumble.
  const excess = Math.max(abs(r.offset) - next.w, nose.excess - 0.045, tail.excess - 0.065)
  r.edge = Math.max(edge, shoulder)
  const supported = excess > 0 && canRecover(t, r, next, baseGrip)
  // Spend the slip budget more slowly on a shoulder. Braking and steering
  // uphill buy time, but neither pulls the bike back onto the trail.
  const uphill = clamp(-turn * sign(r.offset), 0, 1)
  const loss = supported
    ? (0.28 + 0.24 * smooth((v - 4) / 10) + 0.16 * (1 - baseGrip)) *
      (1 - 0.48 * uphill) * (brake ? 0.82 : 1) * Math.min(1, v)
    : 1
  r.slip = excess > 0 ? r.slip + dt * loss : Math.max(0, r.slip - dt * 3)
  // A rider steering back into the hill can still catch a shallow slide.
  const recovering = r.steer * sign(r.offset) < -0.25 && excess < 0.14
  const grace = 0.31 + (recovering ? 0.14 : 0) + 0.07 * (1 - smooth((v - 5) / 4))
  if (excess > 0 && (r.slip > grace || (!supported && excess > 0.22))) {
    r.dir = sign(
      nose.excess > 0 || tail.excess > 0 ? (nose.excess > tail.excess ? nose.u : tail.u) : r.offset,
    )
    const speed = r.v / Math.hypot(1, slope)
    r.flight = {
      x: r.x,
      s: r.s,
      y: t.y(r.s) + r.ground,
      vx: speed * sin(yaw) + r.side * cos(yaw),
      vs: speed * cos(yaw) - r.side * sin(yaw),
      vy: clamp(-speed * slope, -3.2, 1.5),
      impact: 0,
      point: {},
      inner: inside(next, r.dir),
      noseFirst: nose.excess >= tail.excess,
      spin: clamp(r.rate + r.rollSpeed * 0.12, -1, 1),
    }

    r.fall = 0.001
  }
}
