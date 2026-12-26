import { groundContact, scrub } from './feedback.js'
// One sample per 8 cm along the course, one row per tyre. Store world X,
// weather-adjusted time, scuff strength and absolute row so old laps cannot reappear.
export const printCount = 2048
export const spacing = 0.08

// This clock only advances. A lull cannot restore tracks washed out earlier.
// It also orders contacts during replay without a second texture.
export function printClock(r) {
  return r.time + (r.fall || 0) + (r.weatherWear || 0)
}

export function prints(source) {
  const data = source ? source.data.slice() : new Float32Array(printCount * 8)
  const previous = source ? source.previous.map((p) => ({ ...p })) : [{}, {}]
  const marks = { data, previous, revision: 0, record }
  function record(r, t, contacts) {
    const now = printClock(r)
    const dx = Math.sin(r.heading),
      ds = Math.cos(r.heading)
    for (let wheel = 0; wheel < 2; wheel++) {
      const p = previous[wheel]
      const arm = wheel ? -0.54 : 0.64
      const s = contacts?.[wheel].y ?? r.s + arm * ds,
        x = contacts?.[wheel].x ?? r.x + arm * dx
      if (!groundContact(r,wheel,t,s)) {
        p.active = false
        continue
      }
      const strength = scuff(r, wheel)
      if (p.active && s > p.s && s - p.s < 0.5) {
        for (let i = Math.floor(p.s / spacing) + 1; i * spacing <= s; i++) {
          const k = 4 * (wheel * printCount + (i & (printCount - 1)))
          const u = (i * spacing - p.s) / (s - p.s)
          data[k] = p.x + (x - p.x) * u
          data[k + 1] = p.time + (now - p.time) * u
          data[k + 2] = p.scuff + (strength - p.scuff) * u
          data[k + 3] = i
          marks.revision++
        }
      }
      p.active = true
      p.x = x
      p.s = s
      p.scuff = strength
      p.time = now
    }
  }
  return marks
}

export function scuff(r, wheel) {
  const brake = wheel ? r.rearBrake : r.frontBrake
  const soil = wheel ? r.rearSoil : r.frontSoil
  const compression = Math.max(0, wheel ? r.shockSpeed : r.forkSpeed)
  const imprint = soil === 2 ? .23 : soil === 1 || soil === 3 ? .08 : 0
  return Math.min(1, imprint + .55 * brake + scrub(r, wheel) + .16 * Math.min(1, compression) + .53 * r.landing)
}
