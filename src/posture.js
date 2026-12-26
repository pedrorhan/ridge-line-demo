import { bends, turnLimit } from './lines.js'

// Rider-local cues shared by the helmet view and the articulated rider.
// Only use recorded channels so seeking a replay gives the same pose.
const limit = (x, max = 1) => Math.max(-max, Math.min(max, x))
const smooth = x => {
  x = Math.max(0, Math.min(1,x))
  return x*x*(3-2*x)
}

// All envelopes are evaluated at the recorded position, including on rewind.
function prepare(out,r,t) {
  const {s,v} = r
  const moving = smooth((v-3)/5)
  const row = t.section(s,r.x)
  out.steady = moving * smooth((1.05-row.w)/.6)
  if (r.air) {
    if (!Number.isFinite(r.air.vy) || !Number.isFinite(r.air.y)) return
    // Estimate closing speed relative to the landing slope, not world vertical.
    const vs = r.air.vs ?? v*Math.cos(r.heading)
    const span = Math.min(t.end-s, Math.max(1,vs*.27))
    const slope = (t.y(s+span)-t.y(s))/span
    const closing = vs*slope-r.air.vy
    const height = Math.max(0,r.air.y-t.y(s)-r.ground)
    const impact = Math.sqrt(closing*closing+19.62*height)
    const seconds = (impact-closing)/9.81
    out.land = moving*smooth((impact-.9)/3.5)*smooth(1-seconds/.38)
    const reach = Math.min(t.end-s,Math.max(2,seconds*vs))
    const drop = height+t.y(s)-t.y(s+reach)
    out.sight = moving*smooth(height/.35)*smooth(Math.atan2(drop,reach)/.48)
    return
  }

  // A negative second difference detects a crest even on a steep descent.
  const travel = v*Math.cos(r.heading || 0)
  for (const dt of [.16,.28,.4]) {
    const at = s+travel*dt
    if (at+1>=t.end) break
    const crest = 2*t.y(at)-t.y(at-1)-t.y(at+1)
    out.ready = Math.max(out.ready, smooth((crest*travel*travel-3)/12)*(1-Math.abs(dt-.28)*3))
  }
  if (row.quick && row.split.ramp<0)
    out.ready = Math.max(out.ready,smooth(1+row.split.ramp/(v*.56)))
  out.ready *= moving
  if (row.split) return
  const fork = t.upcoming(s)
  let remaining = 1
  for (const b of bends(t,s)) {
    const d = b.at-s
    if (d<0) continue
    if (d>v*1.65 || (fork && b.at>=fork.a)) break
    const demand = v/turnLimit(t,r,b)
    const phase = d/v
    const ease = smooth(phase/.48)
    // Follow the exit tangent. A later bend only takes over as the first fades.
    const exit = Math.atan((t.x(b.at+8)-t.x(b.at))/8)
    const look = limit((exit-r.heading)/.48)
    const weight = moving*ease*smooth((1.5-phase)/.85)*smooth((demand-.56)/.55)
    out.gaze += remaining*weight*look
    remaining *= 1-ease
    out.shift = Math.max(out.shift,moving*ease*smooth((1.65-phase)/.85)*smooth((demand-.88)/.46))
  }
}

export function posture(out, r, t) {
  const speed = Math.min(1, (r.v || 0) / 6)
  const riding = r.fall ? 0 : speed
  const load = r.air ? 0 : riding
  out.brace = load * Math.min(1, .85 * (r.frontBrake || 0) + .32 * (r.rearBrake || 0))
  out.bend = load * limit(4 * (r.compression || 0) + 2.2 * (r.rearShock || 0)
    + .16 * (r.forkSpeed || 0) + .1 * (r.shockSpeed || 0) + .48 * (r.landing || 0))
  out.turn = riding * limit(2.1 * r.bar + .95 * r.lean)
  out.balance = load * limit(.65 * (r.side || 0))
  out.tuck = r.air ? riding * (.5 + .5 * limit(r.terrainPitch / .25)) : 0
  out.gaze = out.shift = out.ready = out.land = out.sight = out.steady = 0
  if (t && riding && r.arrival==null && r.s<t.end) prepare(out,r,t)
  out.shift *= 1-out.brace
  out.flex = Math.max(out.ready,out.land)
  // Shared by the physical model and the helmet sleeves. These depend only
  // on recorded channels and never feed torque or steering back to the bike.
  const drive = load * Math.min(1,(r.cadence||0)/7) * (1-.8*out.brace)
  out.stroke = drive*Math.cos(r.crank||0)
  out.recoil = load * limit(.38*(r.forkSpeed||0)+.24*(r.shockSpeed||0))
  out.heave = riding * limit(.34*Math.abs(out.turn)+.43*out.brace+.37*out.shift+
    .62*out.ready+.55*out.tuck+.34*out.land+.24*Math.max(0,-out.recoil))
  return out
}

// Filter only the head relative to the frame. Never delay steering or world travel.
export function helmetMotion() {
  const target = {}
  const head = { yaw: 0, pitch: 0, forward: 0, lateral: 0, lift: 0, roll: 0 }
  let previous, time = 0
  return (r, dt, enabled, pose) => {
    const reset = previous !== r || r.time < time || r.time - time > .2
    previous = r
    time = r.time
    if (!enabled || r.fall || r.arrival != null) {
      head.yaw = head.pitch = head.forward = head.lateral = head.lift = head.roll = 0
      previous = null
      return head
    }
    const { brace, bend, turn, balance, tuck, gaze, shift, flex, sight, steady } = pose || posture(target, r)
    const freedom = 1-.48*steady
    const neck = reset ? 1 : -Math.expm1(-dt / .085)
    const arms = reset ? 1 : -Math.expm1(-dt / .057)
    head.yaw += (freedom*(.079 * turn - .019 * balance + .023*gaze) - head.yaw) * neck
    head.lateral += (freedom*(.043 * turn - .026 * balance + .012*gaze) - head.lateral) * neck
    head.forward += (.042 * brace + .016 * bend - .022*shift - head.forward) * neck
    head.pitch += (.016 * tuck - .026 * brace - .022 * bend - .027*sight - head.pitch) * neck
    head.roll += (freedom*(.055 * turn + .027 * balance) - head.roll) * neck
    head.lift += (-.048 * bend - .021 * brace - .016*flex - .009*shift - head.lift) * arms
    return head
  }
}
