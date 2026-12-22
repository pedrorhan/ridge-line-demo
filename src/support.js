import { headAngle } from './trail.js'
import * as T from 'three'

// Wheel centres are expressed in the unpitched frame. Probe the lower arc,
// not just the vertical below the hub: on a slope the contact patch moves.
export function wheelSupport(radius, wheelbase) {
  const centre = new T.Vector3(),
    point = new T.Vector3()
  const arc = Array.from({ length: 13 }, (_, i) => {
    const a = (i - 6) * 0.09
    return new T.Vector3(0, -radius * Math.cos(a), radius * Math.sin(a))
  })
  // During a tumble the upper arc can become the contact patch.
  const rim = Array.from({ length: 20 }, (_, i) => {
    const a = i * Math.PI / 10
    return new T.Vector3(0, -radius * Math.cos(a), radius * Math.sin(a))
  })
  const contacts = [new T.Vector2(), new T.Vector2()]
  function lift(root, hub, steering, height, probes = arc) {
    centre.copy(hub).applyQuaternion(root.quaternion).add(root.position)
    let gap = -Infinity
    for (const offset of probes) {
      point.copy(offset)
      if (steering) point.applyQuaternion(steering)
      point.applyQuaternion(root.quaternion).add(centre)
      const depth = height(point.x, -point.z) - point.y
      if (depth > gap) {
        gap = depth
        contacts[steering ? 0 : 1].set(point.x, -point.z)
      }
    }
    return gap
  }
  return function align(root, front, rear, steering, height, r) {
    if (!height) return
    if (r.fall) {
      if (height.shell) {
        const gap = Math.max(lift(root, front, steering, height.shell, rim),
          lift(root, rear, null, height.shell, rim))
        root.position.y += Math.max(0, gap + 0.055)
      }
      return
    }
    const rise = wheelbase * Math.sin(r.pitch)
    // Preserve ballistic motion. Only prevent intersection near touchdown.
    if (r.air) {
      root.position.y += Math.max(0, lift(root, front, steering, height), lift(root, rear, null, height))
      return
    }
    for (let pass = 0; pass < 5; pass++) {
      const nose = lift(root, front, steering, height) + Math.max(0, -rise)
      const tail = lift(root, rear, null, height) + Math.max(0, rise)
      if (!Number.isFinite(nose + tail)) return
      const delta = nose - tail
      if (Math.abs(delta) < 0.0005 || pass === 4) {
        root.position.y += Math.max(nose, tail)
        return contacts
      }
      root.rotation.x += T.MathUtils.clamp(delta / wheelbase, -0.13, 0.13)
    }
  }
}

// One kinematic rig for both the recorder and the visible replay model.
// The hub positions are in the frame's coordinates before pitch and lean.
export function bikeSupport() {
  const align = wheelSupport(0.366, 1.18)
  const axis = new T.Vector3(0, Math.sin(headAngle), Math.cos(headAngle))
  const root = new T.Group(),
    fork = new T.Quaternion(),
    slider = new T.Vector3()
  const front = new T.Vector3(),
    rear = new T.Vector3(0, 0, 0.54)
  const rig = { root, fork, slider, solve }
  function solve(r, t, height, x = r.x, y = t.y(r.s) + r.ground, s = r.s, roll = 0, turn = 0) {
    const shock = T.MathUtils.clamp(r.compression, -0.034, 0.125)
    rear.y = r.rearShock || 0
    const grade = Math.atan(((t.y(r.s + 0.59) - t.y(r.s - 0.59)) / 1.18) * Math.cos(r.heading))
    const nose = grade + r.terrainPitch - r.pitch - shock * 0.76 - r.fall * 1.25
    root.position.set(x, y + 0.365 + (r.pitch < 0 ? -0.54 : 0.64) * Math.sin(r.pitch) - shock * 0.44, -s)
    root.rotation.set(nose, -r.heading - turn, -r.lean - roll - r.fall * r.dir * 1.7, 'YXZ')
    fork.setFromAxisAngle(axis, -r.bar)
    slider.set(0, -0.96, 0.31).addScaledVector(axis, shock)
    front.set(0, 0.365, -0.64).add(slider).applyQuaternion(fork)
    front.y += 0.96 - 0.365
    front.z -= 0.31
    return align(root, front, rear, fork, height, r)
  }
  return rig
}
