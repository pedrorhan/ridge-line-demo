// Read-only contact cues. Match the wheel lift cutoff used by the tyre prints.
export function grounded(r, rear) {
  return !r.air && !r.fall && !(rear ? r.rearOff : r.frontOff) && (rear ? r.pitch <= .018 : r.pitch >= -.018)
}

export function onDeck(t,s) {
  return Math.abs(t.bridge?.(s)) < 5.94
}

export function groundContact(r,rear,t,s) {
  return grounded(r,rear) && !onDeck(t,s)
}

export function scrub(r, rear) {
  const slip = rear ? r.rearSlip : r.frontSlip
  const lateral = Math.min(1, Math.abs(r.side) * .55)
  return Math.min(1, slip + lateral * (rear ? .7 : .23))
}

// Reuse one output per wheel per consumer. No history to reset on replay seeks.
export function wheelCue(out, r, route, rear) {
  const arm = rear ? -.54 : .64
  out.s = r.s + arm * Math.cos(r.heading)
  out.x = r.x + arm * Math.sin(r.heading)
  out.down = !!route && grounded(r, rear)
  out.deck = out.down && onDeck(route,out.s)
  out.type = out.down && !out.deck ? (rear ? r.rearSoil : r.frontSoil) : 0
  out.slip = out.down ? scrub(r, rear) : 0
  out.brake = out.down ? (rear ? r.rearBrake : r.frontBrake) : 0
  out.stroke = out.down ? (rear ? r.shockSpeed : r.forkSpeed) : 0
  out.hit = Math.min(1, Math.max(0, out.stroke) * .75)
  out.water = out.down && !out.deck && out.type !== 2 ? (out.type === 4 ? 1 : (r.filmWater ?? r.wet)) : 0
  const surface = out.down && !out.deck
  out.ice = surface && out.type === 5
  out.powder = surface && route.season === 3 && out.type === 0 ? .45 + .55*(r.snowpack ?? r.intensity) : 0
  // Ordinary damp dust tends to .7352 or less. Only the excess is carried clay.
  const dirt = rear ? r.rearDirt : r.frontDirt
  out.clay = surface && !out.ice ? (out.type === 2 ? 1 : Math.max(0, ((dirt || 0)-.75)*4)) : 0
  return out
}
