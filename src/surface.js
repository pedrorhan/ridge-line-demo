const { sin, abs } = Math
// Continuous low-frequency profile indexed by distance, shared at slot edges.
export function drainage(x) {
  const i = Math.floor(x),
    u = x - i
  const a = Math.sin(i * 87.315) * 13879.31,
    b = Math.sin((i + 1) * 87.315) * 13879.31
  return ((a - Math.floor(a)) * (1 - u * u * (3 - 2 * u)) + (b - Math.floor(b)) * u * u * (3 - 2 * u)) * 2 - 1
}

export function crown(s, u, w) {
  const side = Math.sign(u)
  const a2 = u * u,
    a4 = a2 * a2
  const crest = drainage(s * 0.29 + side * 18)
  const chip = drainage(s * 1.34 + side * 7)
  const spur = Math.max(0, drainage(s * 0.36 + side * 4.2) + 0.37 * chip - 0.14)
  const drop = Math.min(1, w * 0.82) * (0.34 + 0.17 * crest + 0.075 * chip)
  return (
    -0.14 * a2 -
    drop * a4 +
    0.32 * spur * a4 +
    0.085 * a2 * drainage(s * 0.92 + u * 4.1) +
    0.024 * drainage(s * 1.72 + u * 5) * abs(u)
  )
}
// These terms are constant across all depths of one side of a ridge row.
export function watershed(s, side, broad) {
  const crest = drainage(s * 0.29 + side * 18),
    chip = drainage(s * 1.34 + side * 7)
  const spur = Math.max(0, drainage(s * 0.36 + side * 4.2) + 0.37 * chip - 0.14)
  // Independent watersheds on either face. Fine steps near the lip give
  // way to broad interlocking spurs, with a different slope on each side.
  const a = s + 6 * broad + side * 31
  const basin = drainage(a * 0.017 + side * 9)
  const rib = drainage(a * 0.054 + side * 17)
  const facet = drainage((s + side * 13) * 0.23)
  const shelf = Math.max(0, 0.42 + 0.66 * rib + 0.48 * facet + 0.32 * crest)
  const flutes = drainage(a * 0.095 + side * 0.38) * 0.65 + drainage(a * 0.036 + side) * 0.35
  return { crest, chip, spur, a, basin, rib, facet, shelf, flutes }
}
export function depthFactors(b) {
  return { root: Math.sqrt(b), shoulder: Math.exp(-b * 0.21), ledge: 1 - Math.exp(-b * 1.3),
    spread: 1 - Math.exp(-b / 9), taper: Math.exp(-b * 0.39), fade: Math.exp(-b * 0.027) }
}
export function flank(s, side, w, x, b, broad, height, out, bank = watershed(s, side, broad), depth = depthFactors(b)) {
  const { crest, chip, spur, a, basin, rib, facet, shelf, flutes } = bank
  const { root, shoulder, ledge, spread, taper, fade } = depth
  const spurLine = drainage((a + side * root * 1.9) * 0.035 + 5 * side)
  const fan = 1.01 + 0.41 * basin + 0.22 * broad + 0.44 * spurLine
  const ridge = 0.49 + 0.3 * rib + 0.14 * facet
  const width =
    (0.51 + 0.14 * crest + 0.075 * chip) * root +
    ledge * (1.28 * shelf + 0.53 * spur) +
    ridge * spread * 9 +
    (fan * b * b) / (b + 9) +
    (0.42 * b * b) / (b + 55)
  // Offset ledges on the two banks, progressively coarser down the mountain.
  const bench = drainage(b * 0.37 + side * 21 + basin * 1.7 + s * 0.038)
  const cleft = drainage(s * 0.17 + root * side * 0.76 + rib * 1.4)
  const rock = (0.18 * facet + 0.45 * flutes + 0.54 * cleft + 0.36 * bench) * root * (1 - shoulder)
  const shoulderRock =
    Math.max(0, 0.8 * facet + 0.58 * chip + 0.82 * rib + 0.32 * crest) * ledge * taper

  out.x = side * (1 + width) - x + fade * (x + side * (w - 1))
  out.y = height * shoulder - b + rock + 0.17 * ledge * spur + 0.14 * b * basin + shoulderRock * 0.78
}

export const depths = [
  0.085, 0.22, 0.52, 1, 1.4, 1.8, 2.5, 3.3, 4.3, 5.5, 7, 9, 11, 14, 17, 21, 26, 32, 39, 47, 68, 93, 126, 165, 210, 252, 286, 309, 328, 350,
]
const upperSteps = depths.slice(0, 5).map(depthFactors)

// Intersect the two edges and diagonal of each upper flank quad.
// Signed x increases outwards, so the diagonal reverses on the left.
export function shoulderContact(s, z, side, x0, x1, w0, w1, out,
  h0 = crown(s, side, w0), h1 = crown(s + 1 / 3, side, w1)) {
  const broad = (s) => drainage(s * 0.016 + 7) * 0.64 + drainage(s * 0.033 - 8) * 0.36
  const end = s + 1 / 3
  const b0 = broad(s), b1 = broad(end)
  const a = watershed(s, side, b0), b = watershed(end, side, b1)
  const lip = h0 * (1 - z) + h1 * z
  const p = {}, q = {}
  let prevWidth = 0, prevNext = 0, prevY = h0, prevNextY = h1
  let left = 0, height = lip
  for (let i = 0; i < upperSteps.length; i++) {
    flank(s, side, w0, x0, depths[i], b0, h0, p, a, upperSteps[i])
    flank(end, side, w1, x1, depths[i], b1, h1, q, b, upperSteps[i])
    const width = side * p.x - w0, next = side * q.x - w1
    const right = width * (1 - z) + next * z
    const y = p.y * (1 - z) + q.y * z
    if (right <= left) return
    if (out.excess <= right) {
      const f = side > 0 ? 1 - z : z
      const mid = left + f * (side > 0 ? width - prevWidth : next - prevNext)
      const midY = height + f * (side > 0 ? p.y - prevY : q.y - prevNextY)
      const first = out.excess <= mid
      const slope = first ? (midY - height) / (mid - left) : (y - midY) / (right - mid)
      out.height = midY + slope * (out.excess - mid)
      out.cross = side * slope
      out.grade = Math.max(abs(slope), abs(lip - out.height) / out.excess)
      out.drop = lip - out.height
      return
    }
    left = right
    height = y
    prevWidth = width
    prevNext = next
    prevY = p.y
    prevNextY = q.y
  }
}

// Sample both tyres at the same 1/3 m row spacing and triangle diagonal
// as the high-detail mesh. Graphics settings never affect the simulation.
export function tyre(t, s, x, out) {
  const start = Math.floor(s * 3) / 3,
    z = (s - start) * 3
  const rowA = t.section(start),
    rowB = t.section(start + 1 / 3)
  const a = rowA.w,
    b = rowB.w
  const left = t.x(start),
    right = t.x(start + 1 / 3)
  const w = a + (b - a) * z,
    offset = x - left - (right - left) * z
  out.excess = abs(offset) - w
  out.u = Math.max(-1, Math.min(1, offset / w))
  const k = Math.min(7, Math.floor(out.u * 8))
  const u = k / 8,
    v = u + 0.125
  const ratio = Math.max(0, Math.min(1, ((offset - u * w) * 8) / w))
  const zWeight = (z * b) / w
  const top = ratio + zWeight > 1
  const h0 = crown(start, u, a),
    h1 = crown(start, v, a)
  const h2 = crown(start + 1 / 3, u, b),
    h3 = crown(start + 1 / 3, v, b)
  const span = top ? b : a
  const frac = ((offset - u * w - (top ? (1 - z) * a * 0.125 : 0)) * 8) / span
  out.cross = ((top ? h3 - h2 : h1 - h0) * 8) / span
  out.height = top ? (1 - z) * h1 + z * h2 + frac * (h3 - h2) : (1 - z) * h0 + z * h2 + frac * (h1 - h0)
  const soil = 1 - ((rowA.deck || 0) * (1 - z) + (rowB.deck || 0) * z)
  out.cross *= soil
  out.height *= soil
  out.grade = Infinity
  if (out.excess > 0) {
    out.height -= Math.min(0.3, out.excess * 1.4)
    if (out.excess <= 1.4 && !rowA.split && !rowB.split && !rowA.deck && !rowB.deck)
      shoulderContact(start, z, Math.sign(offset), left, right, a, b, out)
  }
}

// Outward boundary at the rider's current elevation, used for glancing
// contact during a fall. Invert the flank profile rather than a flat plane.
export function wallAt(t, s, y, side, point) {
  const row = t.section(s)
  const f = row.split
  const w = f && side === f.f.side ? f.narrow : row.w,
    x = f ? (side < 0 ? f.left : f.right) - side * w : t.x(s),
    height = crown(s, side, w)
  const broad = drainage(s * 0.016 + 7) * 0.64 + drainage(s * 0.033 - 8) * 0.36
  const level = y - t.y(s) + ravine(t, s)
  if (level > height) return -Infinity
  let lo = 0,
    hi = 25
  for (let i = 0; i < 11; i++) {
    const b = (lo + hi) * 0.5
    flank(s, side, w, x, b, broad, height, point)
    if (point.y > level) lo = b
    else hi = b
  }
  return side * (x + point.x)
}

export function ravine(t, s) {
  const u = Math.max(0, 1 - Math.abs(t.bridge(s)) / 5.7)
  return 19 * u * u * (3 - 2 * u)
}
