// Metres and metres/second in world X. Autumn and winter have no lateral
// steering force. Integrate their ambient breeze analytically for seeks.
function clock(r) {
  return r.time + (r.fall || 0) + (r.rainDelay || 0)
}
export function drift(r, season) {
  if (season !== 1 && season !== 2 && season !== 3) return .5*r.windTravel
  const t = clock(r)
  const burst = Math.sin(.29*t)**4 * Math.sin(1.13*t)
  const ambient = .54*t + 2.4*Math.sin(.58*t) + .32*Math.sin(1.7*t) + 1.32*burst
  return season===1 ? .5*r.windTravel + .24*ambient : ambient
}
export function windSpeed(r, season) {
  if (season !== 1 && season !== 2 && season !== 3) return 3*(r.gust || 0)
  const t = clock(r)
  // Exact derivative of drift, including the rise and fall of a gust.
  const u = Math.sin(.29*t)
  const burst = 4*.29*u**3*Math.cos(.29*t)*Math.sin(1.13*t) + 1.13*u**4*Math.cos(1.13*t)
  const ambient = .54 + 2.4*.58*Math.cos(.58*t) + .32*1.7*Math.cos(1.7*t) + 1.32*burst
  return season===1 ? 3*(r.gust || 0) + .24*ambient : ambient
}
