// Bake visibility for the distant closed mountain rings once per LOD.
// In the sun's oblique projection all points along a ray have identical
// horizontal coordinates. Keep the highest blocker at each texel.
export function bakeSun(ranges, sun) {
  const size = 640,
    grid = new Float32Array(size * size).fill(-1e4)
  const sx = sun.x / sun.y,
    sz = sun.z / sun.y
  const surfaces = ranges.map(({ geometry: g }) => {
    const p = g.attributes.position
    const coords = new Float32Array(2 * p.count)
    for (let i = 0; i < p.count; i++) {
      coords[i * 2] = 320 + (p.getX(i) - sx * p.getY(i)) * 0.115
      coords[i * 2 + 1] = 320 + (p.getZ(i) - sz * p.getY(i)) * 0.115
    }
    return { p, coords, idx: g.index.array, uv: g.attributes.uv }
  })
  for (const { p, coords: c, idx } of surfaces) {
    for (let i = 0; i < idx.length; i += 3) {
      const a = idx[i],
        b = idx[i + 1],
        d = idx[i + 2]
      const x = c[a * 2],
        y = c[a * 2 + 1],
        u = c[b * 2] - x,
        v = c[b * 2 + 1] - y,
        r = c[d * 2] - x,
        t = c[d * 2 + 1] - y
      const det = u * t - v * r
      if (Math.abs(det) < 0.0001) continue
      const x0 = Math.max(0, Math.ceil(x + Math.min(0, u, r))),
        x1 = Math.min(size - 1, x + Math.max(0, u, r))
      const y0 = Math.max(0, Math.ceil(y + Math.min(0, v, t))),
        y1 = Math.min(size - 1, y + Math.max(0, v, t))
      for (let j = y0; j <= y1; j++)
        for (let k = x0; k <= x1; k++) {
          const f = ((k - x) * t - (j - y) * r) / det,
            g = ((j - y) * u - (k - x) * v) / det
          if (f < 0 || g < 0 || f + g > 1) continue
          const id = j * size + k
          grid[id] = Math.max(grid[id], p.getY(a) * (1 - f - g) + p.getY(b) * f + p.getY(d) * g)
        }
    }
  }
  for (const { p, coords: c, uv } of surfaces) {
    for (let i = 0; i < p.count; i++) {
      const x = Math.round(c[i * 2]),
        y = Math.round(c[i * 2 + 1])
      let occlusion = 0
      for (let j = -1; j <= 1; j++)
        for (let k = -1; k <= 1; k++) {
          const diff = grid[(y + j) * size + x + k] - p.getY(i)
          if (diff > 11) occlusion += Math.min((diff - 11) / 24, 1) / 9
        }
      uv.setX(i, 12 + occlusion)
    }
  }
}
