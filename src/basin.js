import { random } from './trail.js'
const { floor, abs, sin, cos } = Math
const smooth = (t) => (t <= 0 ? 0 : t >= 1 ? 1 : t * t * (3 - 2 * t))
const mix = (a, b, u) => a + (b - a) * u

// One continuous surface from the drainage basin to the skyline.
// Warped catchments and narrower tributaries share the same elevation field.
export function basin(quality, stage, length) {
  const half = Number.isFinite(length) ? length / 2 : 0
  // Same meander as the water and riparian vegetation in the fragment shader.
  function channel(x, z) {
    if (stage === 2) {
      x = 110 - x
      z -= 830
    }
    return abs(x - 488 - 98 * sin(0.005 * z) - 41 * sin(0.012 * z) + 6 * sin(0.053 * z))
  }
  const seed = random(1934 + stage * 776)
  const table = Float32Array.from({ length: 65536 }, () => seed() * 2 - 1)
  function noise(x, y) {
    const a = floor(x),
      b = floor(y),
      u = smooth(x - a),
      v = smooth(y - b)
    const j = (b & 255) * 256,
      k = ((b + 1) & 255) * 256,
      i = a & 255,
      l = (a + 1) & 255
    return mix(mix(table[j + i], table[j + l], u), mix(table[k + i], table[k + l], u), v)
  }
  function height(x, z, r) {
    const warp = noise(x * 0.0032, z * 0.0032)
    const u = x + warp * 112,
      v = z + noise(z * 0.004, x * 0.004) * 86
    const plate = noise(u * 0.0017 + 5, v * 0.0017)
    const relief = noise(u * 0.005, v * 0.005)
    const foot = 662 + warp * 154 + plate * 161
    const d = r - foot
    const fan = smooth((d + 125) / 315)
    const hills = smooth((d - 55) / 350)
    const spine = abs(noise(u * 0.009 + relief * 0.52, v * 0.008))
    const rib = abs(noise(u * 0.024, v * 0.021 + spine * 0.85))
    const incision = (1 - spine) ** 3 * 0.7 + 0.3 * (1 - rib) ** 3
    const gullies = abs(noise(0.013 * u + 0.51 * spine, 0.014 * v + 0.32 * rib))
    const ledge = smooth((plate * 0.56 + relief * 0.44 + 0.12) * 6)
    const bed = stage === 1 ? 1.17 : 1
    const bench = bed * (89 + plate * 83 + relief * 55 + 34 * ledge) + 56 * smooth((relief + 0.24) * 2)
    const crest = 150 + plate * 138 + relief * 51 + 29 * ledge + 88 * smooth((d - 865) / 560)
    const mass = mix(bench, crest, smooth((d - 420) / 330)) + 150 * smooth((d - 990) / 540)
    const distant = smooth((r - 1150) / 1250)
    // Give the outer skyline distinct watersheds. The foreground apron,
    // river and playable crest stay on their existing profiles.
    const divide = noise(u*.0011+2.7, v*.00145-4.1)
    const ribLine = abs(noise(u*.0039 + plate*.38, v*.0032 + relief*.22))
    const summit = (1-ribLine)**2 * (54 + 28*plate)
    const saddle = smooth((divide+.22)*1.6)
    const highland = smooth((d-260)/680) * ((summit + 82*saddle + 34*plate) * (1-.68*incision)
      - 52*(1-saddle) - 28*incision)
    const scree =
      fan * (22 + relief * 14 + spine * 34 + 26 * gullies) +
      hills *
        (mass + highland -
          (61 - 36 * distant) * incision +
          rib * (11 - 9 * distant) +
          (35 - 19 * distant) * Math.sqrt(gullies))
    const shoulder = 1 - smooth((abs(x) - 169) / 193)
    const wash = abs(noise(x * 0.005 + relief * 0.42, z * 0.006))
    const terrace = 5 + 11 * wash + 7 * relief + 6 * smooth((wash - 0.28) * 12)
    // The upper cliff intersects this continuous, eroded foundation well
    // above the floodplain. Side spurs break up the ridge's footprint.
    const reach = 295 + 54 * warp + 47 * relief
    const massif = 1 - smooth((abs(x) - 27) / reach)
    const spur = abs(noise(x * 0.015 + wash, z * 0.022 + 0.6 * relief))
    const bottom =
      terrace +
      shoulder * (13 + 22 * spine + 18 * gullies + 12 * relief) +
      massif * (91 + 31 * wash + 26 * spur + 16 * relief)
    const bank = stage === 1 ? smooth((abs(x + 460) - 110) / 90) : smooth((channel(x, z) - 15) / 68)
    return Math.max(0, bank * bottom * (1 - hills) + scree * mix(bank, 1, hills))
  }
  const p = [],
    uv = [],
    steps = [278, 520, 936][quality],
    cols = [45, 86, 168][quality]
  for (let j = 0; j <= steps; j++) {
    const angle = (2 * Math.PI * (j % steps)) / steps
    for (let k = 0; k < cols; k++) {
      const t = k / (cols - 1),
        r = 0.01 + 1330 * t + 1970 * t ** 4
      const x = r * sin(angle),
        localZ = -r * cos(angle),
        z = localZ + half * (Math.tanh(localZ / 470) - 1),
        radius = Math.hypot(x, Math.max(0, abs(z + half) - half)),
        h = height(x, z, radius)
      const grade = 0.052 * Math.max(-2 * half, Math.min(0, z))
      p.push(x, h - 316 + grade, z)
      uv.push(12, h)
    }
  }
  // Root small groups of poplars and scrub directly in the sampled floodplain.
  const trees = []
  if (quality && stage !== 1) {
    for (let i = 0; i < uv.length / 2 - cols; i += quality === 2 ? 1 : 2) {
      const x = p[i * 3],
        z = p[i * 3 + 2],
        h = uv[i * 2 + 1]
      if (h > 33 || abs(x) < 196 || i % cols === cols - 1) continue
      const d = channel(x, z)
      const riparian = d > 19 && d < 42
      if (!riparian && (d < 45 || noise(x * 0.016, z * 0.021) < 0.36)) continue
      if (seed() > (riparian ? 0.54 : 0.115)) continue
      const count = 2 + floor(seed() * 6)
      for (let k = 0; k < count; k++) {
        const u = seed(),
          v = seed(),
          diagonal = Math.min(u, v)
        for (let axis = 0; axis < 3; axis++) {
          const a = i * 3 + axis
          trees.push(
            p[a] * (1 - Math.max(u, v)) +
              p[a + 3] * (u - diagonal) +
              p[a + cols * 3] * (v - diagonal) +
              p[a + cols * 3 + 3] * diagonal,
          )
        }
        trees.push((riparian ? 5 : 2) + seed() * (riparian ? 7 : 4), seed())
      }
    }
  }
  return { p, uv, cols, trees }
}
