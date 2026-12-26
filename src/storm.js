import { windSpeed } from './wind.js'

// Rain is a weather front, independent of the competition grip preset.
// The same clock drives drops, audio, sky, waiting at the gate and replays.
export function precipitation(r,season,offset=0) {
  if (season!==2 || !r.intensity) return r.intensity
  const t = r.time + (r.fall || 0) + (r.rainDelay || 0) + offset
  const front = .69 + .61*Math.sin(.235*t+.54) + .25*Math.sin(.494*t-.02)
  return Math.min(1,r.intensity*Math.max(0,front))
}

function approach(value,target,dt,fill,drain) {
  return value + (target-value)*(-Math.expm1(-dt/(target>value ? fill : drain)))
}

// Only presentation channels. Never feed water or snow depth back to advance.
export function settle(r,season,dt) {
  if (season===3) {
    r.weatherWear += 6*dt*r.intensity
    r.snowpack = approach(r.snowpack,r.intensity,dt,5,24)
    return
  }
  if (season!==2 || !r.intensity) return
  // Integrate at the midpoint, including the longer pre-start frames.
  const rain = precipitation(r,season,-dt*.5)
  r.weatherWear += 4*dt*rain
  const air = Math.abs(windSpeed(r,season))
  r.filmWater = approach(r.filmWater,rain,dt,1.6,4.8/(1+.18*air))
  r.pools = approach(r.pools,Math.max(0,(r.filmWater-.18)/.82),dt,3.8,9)
  r.moisture = approach(r.moisture,r.filmWater,dt,6,22)
}
