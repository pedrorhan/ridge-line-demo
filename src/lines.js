import { soil, soils } from './ground.js'

// Signed curvature over two 8 m chords. Sample on a fixed grid so changing
// speed or looking backwards in replay cannot move an apex.
const plans = new WeakMap()
export function bends(t, s) {
  const start = Math.floor((s-3) / 12) * 12
  // Streaming terrain and the rider alternate between different windows.
  // Bound each route independently, including the endless descent.
  let windows = plans.get(t)
  if (!windows) plans.set(t, windows = new Map())
  if (windows.has(start)) return windows.get(start)
  const list = []
  const limit = Math.min(t.end - 12, start + 132)
  const curvature = []
  const points = []
  for (let at = start-16; at <= limit+16; at += 2) points.push(t.x(at))
  for (let i = 4; i < points.length-4; i++) {
    const left = points[i-4], mid = points[i], right = points[i+4]
    const slope = (right - left) / 16
    curvature.push((right + left - 2 * mid) / (64 * (1+slope*slope)**1.5))
  }
  for (let i = 4; i < curvature.length - 4; i++) {
    const at = start - 8 + i * 2
    const k = curvature[i], strength = Math.abs(k)
    if (at < 14 || strength < .015) continue
    let peak = true
    for (let j = 1; j <= 4; j++)
      if (Math.abs(curvature[i-j]) >= strength || Math.abs(curvature[i+j]) > strength) peak = false
    if (!peak || Math.abs(t.bridge(at)) < 10) continue
    const row = t.section(at)
    if (row.split) continue
    list.push({at, side:Math.sign(k), strength, width:row.w})
  }
  if (windows.size >= 32) windows.delete(windows.keys().next().value)
  windows.set(start,list)
  return list
}

// Form a continuous outside–inside–outside trace in lane coordinates.
// Neighbouring turns share the transition. The closest apex owns its centre.
const smooth = x => {
  x = Math.max(0, Math.min(1,x))
  return x*x*(3-2*x)
}
export function wornLine(t,s,width) {
  if (s<=10 || s>=t.end-10 || width<=.6) return 0
  const fork = t.upcoming(s-8)
  const clear = Math.min(s-10,t.end-10-s,Math.abs(t.bridge(s))-9,
    fork ? Math.max(fork.a-s,s-fork.b) : Infinity)
  if (clear<=0) return 0
  let inside = 0, outside = 0, weight = 0, core = 0
  for (const b of bends(t,Math.floor(s/48)*48-26)) {
    const delta = s-b.at
    if (Math.abs(delta)>24) continue
    const strength = Math.min(1,b.strength/.028)
    const d = Math.abs(delta)/(delta<0 ? 1 : .88)
    const peak = smooth(1-d/10)
    const shoulder = smooth(1-Math.abs(d-14)/10)
    inside += b.side*strength*peak
    outside -= b.side*strength*shoulder
    weight += shoulder
    core = Math.max(core,peak)
  }
  const curve = .34*inside + .22*(1-core)*outside/Math.max(1,weight)
  const bias = Math.max(-.35, Math.min(.35,curve))*smooth((width-.6)/.55)*smooth(clear/8)
  if (!bias) return 0
  const x = t.x(s)+bias*width
  if (soil(t,s,x)) return 0
  // Ease back before a loose band instead of snapping across its edge.
  for (const d of [1,2,3,4]) {
    const offset = bias*width
    if (soil(t,s-d,t.x(s-d)+offset) || soil(t,s+d,t.x(s+d)+offset)) return bias*smooth((d-1)/4)
  }
  return bias
}

// Read-only approximation of the surface caps in advance(). Do not steer
// or change a bike's grip. A reserve accounts for balancing while braking.
function traction(t,r,s,row,type) {
  const wet = r.wet || 0
  const snow = t.season===3
  const cap = Math.abs(t.bridge(s))<6 ? (snow ? .49 : wet ? .59 : .96)
    : snow ? .68-.09*(r.intensity || 0)-.24*row.patch
    : wet ? .94-wet*(.32+.23*row.patch) : t.season===0 ? .92 : 1
  return Math.min(cap,soils[type][0])
}

function approach(t,r) {
  const span = Math.min(t.end-r.s,Math.max(6,r.v*1.25))
  const slope = span>0 ? (t.y(r.s)-t.y(r.s+span))/span : 0
  const row = t.section(r.s,r.x)
  const grip = r.frontSoil || r.rearSoil
    ? Math.min(traction(t,r,r.s,row,r.frontSoil || 0), traction(t,r,r.s,row,r.rearSoil || 0))
    : traction(t,r,r.s,row,soil(t,r.s,r.x ?? t.x(r.s)))
  const g = 9.81*slope/Math.hypot(1,slope)
  const decel = Math.max(2,13*.72*grip-g)
  return {decel}
}

function notice(v,target,road) {
  const braking = Math.max(0,v*v-target*target)/(2*road.decel)
  return Math.min(55, v*.85 + braking + 2)
}

export function turnLimit(t,r,b) {
  const row = t.section(b.at)
  const grip = traction(t,r,b.at,row,soil(t,b.at,t.x(b.at)))
  const room = .72+.28*smooth((row.w-.45)/.7)
  return Math.sqrt(6.7*.78*grip*room*(row.soft ? .52 : 1)/b.strength)
}

export function turnAhead(t,r,road=approach(t,r)) {
  if (r.v<5 || r.air || r.fall || t.section(r.s).split) return
  const fork = t.upcoming(r.s)
  const onIce = r.frontSoil===5 || r.rearSoil===5
  let first
  for (const b of bends(t,r.s)) {
    const distance = b.at-r.s
    if (distance<=0) continue
    if (distance>60 || (fork && b.at>=fork.a)) break
    const limit = turnLimit(t,r,b)
    const lead = notice(r.v,limit,road)
    const warn = r.v>limit*.82 && distance<=Math.max(lead+5,1.65*r.v+3)
    const turn = {...b, distance, limit, brake:!onIce && r.v>limit && distance<=lead}
    if (first) {
      if (warn || (first.warn && distance<r.v*3 && b.at-first.at<27)) {
        // Keep the near direction until its apex, even if only the second
        // turn needs braking. The pair shares one speed recommendation.
        return {...first, next:turn, brake:first.brake || turn.brake}
      }
      break
    }
    first = {...turn,warn}
  }
  return first?.warn ? first : undefined
}

function laneSample(t,current,s,offset) {
  const row = t.section(s)
  const quick = current.quick && row.split?.f.a === current.split.f.a
  const center = quick ? row.split.cut : t.x(s)
  const ahead = quick ? t.section(s,center) : row
  const x = center + Math.max(-ahead.w,Math.min(ahead.w,offset))
  return {ahead,soil:soil(t,s,x)}
}

// A short constant-yaw projection detects a drifting wheel before it
// reaches the shoulder. Do not guess which branch the player will take.
function departure(t,r,current) {
  if (r.air || r.fall || r.v<3 || current.split || !Number.isFinite(r.x)) return 0
  const dt = .36, yaw = r.heading+.5*r.rate*dt
  const s = r.s+dt*(r.v*Math.cos(yaw)-r.side*Math.sin(yaw))
  if (s>=t.end || !Number.isFinite(s)) return 0
  const ahead = t.section(s)
  if (ahead.split || ahead.deck) return 0
  const drift = r.x+dt*(r.v*Math.sin(yaw)+r.side*Math.cos(yaw))-t.x(s)
  if (Math.abs(drift)>ahead.w && Math.abs(drift)>Math.abs(r.offset)+.1) return Math.sign(drift)
  return 0
}

export function preview(t,r,current) {
  const road = approach(t,r)
  const bend = turnAhead(t,r,road)
  const look = Math.min(t.end,r.s+Math.min(18,r.v*1.05))
  const offset = r.offset || 0
  const result = laneSample(t,current,look,offset)
  const fork = !current.split && t.upcoming(r.s)
  const end = Math.min(t.end,fork ? fork.a : Infinity,r.s+Math.max(6,notice(r.v,4,road)))
  let danger, previous = current, narrowing
  // Rank competing entries by remaining braking margin. A mild band
  // must not hide a short ice patch or a narrowing just beyond it.
  function consider(id,distance,target,type=0,at=distance) {
    const margin = at-notice(r.v,target,road)
    if (margin>0 && at>Math.min(18,r.v*1.05)) return
    const brake = r.v>target && margin<=0
    if (!danger || (brake && !danger.brake) || (brake===danger.brake && margin<danger.margin))
      danger = {id,distance,margin,type,target,brake}
  }
  for (let s=Math.floor(r.s)+1; s<=end; s++) {
    const distance = s-r.s
    const {ahead,soil:type} = laneSample(t,current,s,offset)
    if (type && type!==r.frontSoil && type!==r.rearSoil) {
      const grip = traction(t,r,s,ahead,type)
      const target = Math.min([0,13,10,11,9,7][type],16*Math.sqrt(grip))
      consider(type===5 ? 'ice' : 'soil'+type,distance,target,type)
    }
    if (t.season===2 && r.wet>.34 && ahead.patch>.55 && !ahead.deck &&
        !(previous.patch>.55 && !previous.deck)) consider('leaves',distance,9)
    // Report the entry, but evaluate each width at its actual distance.
    if (!ahead.quick && ahead.pinch>.45) {
      if (previous.quick || !(previous.pinch>.45)) narrowing = distance
      if (narrowing) consider('narrow',narrowing,6+5*ahead.w,0,distance)
    } else narrowing = undefined
    if (ahead.soft && !previous.soft) consider('soft',distance,12)
    if (Math.abs(ahead.wind)>.12 && !(Math.abs(previous.wind)>.12 || Math.abs(r.gust)>.37))
      consider(ahead.wind>0 ? 'gustR' : 'gustL',distance,13)
    previous = ahead
  }
  result.bend = bend
  result.edge = departure(t,r,current)
  result.danger = danger
  result.hazard = danger?.type || 0
  return result
}
