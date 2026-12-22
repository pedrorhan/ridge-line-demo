// One sample per 8 cm along the course, one row per tyre. Store world X,
// contact time, scuff strength and absolute row so old laps cannot reappear.
export const printCount = 2048
export const spacing = 0.08

export function prints(source) {
  const data = source ? source.data.slice() : new Float32Array(printCount * 8)
  const previous = source ? source.previous.map((p) => ({ ...p })) : [{}, {}]
  const marks = { data, previous, revision: 0, record }
  function record(r, t, contacts) {
    const dx = Math.sin(r.heading),
      ds = Math.cos(r.heading)
    for (let wheel = 0; wheel < 2; wheel++) {
      const p = previous[wheel]
      const arm = wheel ? -0.54 : 0.64
      const s = contacts?.[wheel].y ?? r.s + arm * ds,
        x = contacts?.[wheel].x ?? r.x + arm * dx
      if (
        r.air ||
        r.fall ||
        (wheel ? r.pitch > 0.018 : r.pitch < -0.018) ||
        Math.abs(t.bridge(s)) < 5.94
      ) {
        p.active = false
        continue
      }
      const strength = scuff(r, wheel)
      if (p.active && s > p.s && s - p.s < 0.5) {
        for (let i = Math.floor(p.s / spacing) + 1; i * spacing <= s; i++) {
          const k = 4 * (wheel * printCount + (i & (printCount - 1)))
          const u = (i * spacing - p.s) / (s - p.s)
          data[k] = p.x + (x - p.x) * u
          data[k + 1] = p.time + (r.time - p.time) * u
          data[k + 2] = p.scuff + (strength - p.scuff) * u
          data[k + 3] = i
          marks.revision++
        }
      }
      p.active = true
      p.x = x
      p.s = s
      p.scuff = strength
      p.time = r.time
    }
  }
  return marks
}

export function scuff(r, wheel) {
  const brake = wheel ? r.rearBrake : r.frontBrake
  const slip = wheel ? r.rearSlip : r.frontSlip
  return Math.min(1, 0.55 * brake + slip + 0.46 * Math.abs(r.side) + 0.53 * r.landing)
}
