import { biome, pocket } from './biome.js'

const clamp = x => Math.max(0,Math.min(1,x))

// Project onto the rendered camera's right axis, including film cuts and lean.
// Pan and distance are independent: a centred source can still be close.
export function locate(listener,x,y,z,radius) {
  const m = listener?.camera.matrixWorld.elements
  if (!m) return {pan:0,gain:1}
  const dx=x-m[12], dy=y-m[13], dz=z-m[14]
  const d2=dx*dx+dy*dy+dz*dz
  return {
    pan:.94*(dx*m[0]+dy*m[1]+dz*m[2])/Math.sqrt(1+d2),
    gain:1/Math.sqrt(1+d2/(radius*radius)),
  }
}

export const plankSpacing = .27
export function plankHz(r,pace) {
  return Math.max(0,r.v*Math.cos(r.heading)-r.side*Math.sin(r.heading))*pace/plankSpacing
}

export function space(r,t,listener) {
  const s = r.s
  const row = t.section(s,r.x)
  const profile = biome(t.i)
  const left = pocket(s,-1,0,profile), right = pocket(s,1,0,profile)
  const cover = (left+right)*.5*(1-row.deck)
  const gap = row.split?.gap || 0
  const canyon = row.split ? clamp(gap/3)*.65 : 0
  const tight = Math.max(canyon, row.split ? 0 : row.pinch)*(1-row.deck)
  const snow = t.season===3 ? (.47+.53*r.snowpack)*(1-row.deck) : 0
  const y = r.flight?.y ?? r.air?.y ?? t.y(s)+r.ground
  const x = r.flight?.x ?? r.x, z = -(r.flight?.s ?? s)
  const axis = Math.sin(r.heading), along = Math.cos(r.heading)
  const axle = arm => locate(listener,x+arm*axis,y+.25,z-arm*along,3.8)
  const front = axle(.64), rear = axle(-.54)
  const worldRight=listener?.camera.matrixWorld.elements[0] ?? 1
  return {
    front,rear,worldRight,
    shelter:cover,
    rustle:(right-left)*worldRight,
    air:(1-.50*clamp((cover-.38)/.62))*(1-.22*tight),
    echo:(.025+.23*tight+.047*row.deck)*(1-.73*snow),
    tone:14500-10200*snow-1700*cover,
    presence:1.34*(1+.14*tight-.23*snow),
    close:.5*(front.gain+rear.gain),
  }
}
