// Only presentation uses these rounded values. Timing, medals and saves use raw measurements.
const grouped = new Intl.NumberFormat('tr-TR', { maximumFractionDigits: 0 })
export const whole = n => n < 1000 && Number.isInteger(n) ? String(n) : grouped.format(n)
export const metres = n => whole(n) + ' m'
export const decimal = (n, places) => n.toFixed(places).replace('.', ',')
export const coordinates = place => decimal(place.lat,5) + '° K · ' + decimal(place.lon,5) + '° D'

// A 2.96 m jump must not appear to satisfy a 3 m objective.
const measurement = new Intl.NumberFormat('tr-TR', { maximumFractionDigits: 2, roundingMode: 'trunc' })
export const metricText = measurement.format
export function leadText(riderS, ghostS) {
  const lead = Math.round(Math.abs(riderS - ghostS))
  return (lead === 0 ? '' : riderS > ghostS ? '+' : '−') + metres(lead)
}

const pad = n => String(n).padStart(2, '0')
export const minutes = seconds => pad(Math.floor(seconds / 60)) + ':' + pad(Math.floor(seconds % 60))
export const clock = seconds => minutes(seconds) + ',' + (Math.floor(seconds * 10) % 10)
export function duration(seconds) {
  const ms = Math.round(seconds * 1000)
  return minutes(ms / 1000) + ',' + String(ms % 1000).padStart(3, '0')
}
