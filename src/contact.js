import { wheelSupport } from './support.js'
import * as T from 'three'
import { batch } from './batch.js'
import { random, headAngle } from './trail.js'
const v = (...xyz) => new T.Vector3(...xyz)
function proxy() {
  const rig = new T.Group(),
    material = new T.MeshBasicMaterial({ colorWrite: false, depthWrite: false, side: T.DoubleSide })
  function put(g, point) {
    const m = new T.Mesh(g, material)
    m.position.copy(point)
    rig.add(m)
    return m
  }
  function tube(a, b, r) {
    const axis = b.clone().sub(a)
    put(
      new T.CylinderGeometry(r, r, axis.length(), 8),
      a.clone().lerp(b, 0.5),
    ).quaternion.setFromUnitVectors(v(0, 1, 0), axis.normalize())
  }
  const rear = v(0, 0.36, 0.89),
    front = v(0, 0.36, -0.27),
    crank = v(0, 0.33, 0.42),
    stem = v(0, 0.96, -0.12),
    seat = v(0, 0.92, 0.6)
  const wheel = new T.TorusGeometry(0.33, 0.033, 5, 32)
  put(wheel, rear).rotation.y = Math.PI / 2
  const tire = put(wheel, front)
  rig.remove(tire)
  tire.castShadow = true
  for (const [a, b] of [
    [rear, crank],
    [seat, rear],
    [seat, crank],
    [stem, seat],
    [stem, crank],
    [stem, front],
  ])
    tube(a, b, 0.033)
  tube(v(-0.39, 0.96, -0.12), v(0.39, 0.96, -0.12), 0.023)
  const body = new T.Group()
  rig.add(body)
  const torsoStart = rig.children.length
  tube(v(0, 1.01, 0.53), v(0, 1.45, 0.17), 0.181)
  tube(v(0, 1.42, 0.16), v(0, 1.63, 0.058), 0.085)
  put(new T.SphereGeometry(0.157, 14, 9), v(0, 1.63, 0.058)).scale.z = 1.23
  for (const d of [-1, 1]) {
    const elbow = v(0.385 * d, 1.21, 0.18)
    tube(v(0.16 * d, 1.45, 0.17), elbow, 0.07)
    tube(elbow, v(0.32 * d, 0.96, -0.12), 0.055)
  }
  body.add(...rig.children.slice(torsoStart))
  batch(body)
  body.children[0].castShadow = true
  rig.remove(body)
  batch(rig)
  rig.children[0].castShadow = true
  rig.add(body, tire)
  // Solve the knee from two fixed segment lengths and opposite crank pins.
  const up = v(0, 1, 0),
    delta = v(),
    knee = v(),
    ankle = v()
  function bone(radius) {
    const m = put(new T.CylinderGeometry(radius * 0.78, radius, 1, 9), v())
    m.castShadow = true
    return (a, b) => {
      delta.subVectors(b, a)
      m.position.copy(a).lerp(b, 0.5)
      m.scale.y = delta.length()
      m.quaternion.setFromUnitVectors(up, delta.normalize())
    }
  }
  const legs = [-1, 1].map((side) => {
    const hip = v(0.117 * side, 0.972, 0.57),
      pin = v(0.117 * side, 0.33, 0.42)
    const thigh = bone(0.099),
      calf = bone(0.068),
      arm = bone(0.018)
    const shoe = put(new T.BoxGeometry(0.103, 0.077, 0.244), v())
    shoe.castShadow = true
    return (phase) => {
      ankle.set(hip.x, 0.414 + 0.17 * side * Math.sin(phase), 0.42 + 0.17 * side * Math.cos(phase))
      const dy = ankle.y - hip.y,
        dz = ankle.z - hip.z,
        length = Math.hypot(dy, dz)
      const flare = 0.041 + 0.024 * side * Math.sin(phase)
      const h = Math.sqrt(Math.max(0, 0.43 ** 2 - flare ** 2 - 0.25 * length ** 2)) / length
      knee.copy(hip).lerp(ankle, 0.5)
      knee.x += side * flare
      knee.z += dy * h
      knee.y -= dz * h
      thigh(hip, knee)
      calf(knee, ankle)
      shoe.position.copy(ankle)
      shoe.position.y -= 0.042
      shoe.position.z -= 0.054
      arm(pin, shoe.position)
    }
  })
  function pedal(phase) {
    for (const pose of legs) pose(phase)
    body.position.x = 0.034 * Math.sin(phase)
    body.position.y = 0.012 * Math.sin(2 * phase)
  }
  return { rig, tire, pedal, rear }
}
export function contact(scene, t, season) {
  const { rig, tire, pedal, rear } = proxy(),
    n = 76,
    rand = random(379),
    pos = new T.BufferAttribute(new Float32Array(n * 3), 3),
    kind = new T.BufferAttribute(new Float32Array(n), 1),
    life = new T.BufferAttribute(new Float32Array(n), 1)
  const g = new T.BufferGeometry()
  g.setAttribute('position', pos)
  g.setAttribute('life', life)
  g.setAttribute('kind', kind)
  const material = new T.ShaderMaterial({
    transparent: true,
    depthWrite: false,
    uniforms: { size: { value: 1 } },
    vertexShader: `
 attribute float life,kind; varying float dropType; varying float alpha;uniform float size;
 void main(){
  alpha=life; dropType=kind;
  gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);
  gl_PointSize=clamp(size*(kind>0.?.019:(.035+.12*(1.-life)))/max(.1,gl_Position.w),1.,110.);
 }`,
    fragmentShader: `
 varying float alpha,dropType;
 void main(){
  vec2 d=gl_PointCoord-.5;
  if(alpha==0.||length(d)>.5)discard;
  gl_FragColor=dropType==4.?vec4(.68,.86,.97,.7*alpha):dropType>0.?vec4(vec3(.45,.28,.15)*(.87+d.x),alpha):vec4(${season === 3 ? 'vec3(.85,.91,.98)' : season === 2 ? 'vec3(.62,.69,.76)' : 'vec3(1.,.805,.58)'},.31*alpha*(1.-smoothstep(.02,.50,length(d))));
 }`,
  })
  const particles = new T.Points(g, material)
  particles.frustumCulled = false
  scene.add(rig, particles)
  const velocity = Array.from({ length: n }, () => v())
  let next = 0,
    emit = 0,
    previous, lastTime = 0
  const anchor = v(),
    rotated = v()
  const align = wheelSupport(0.36, 1.16)
  const steering = new T.Quaternion(),
    axis = v(0, Math.sin(headAngle), Math.cos(headAngle)),
    wheelPlane = new T.Quaternion().setFromAxisAngle(v(0, 1, 0), Math.PI / 2)
  return (r, dt, q, yaw, height, roadHeight, daylight = true) => {
    const { s, offset } = r,
      x = r.x,
      y = r.air?.y ?? t.y(s) + r.ground
    rig.visible = daylight && q > 0 && !r.fall
    if (rig.visible) {
      pedal(r.crank)
      steering.setFromAxisAngle(axis, -r.bar)
      tire.quaternion.multiplyQuaternions(steering, wheelPlane)
    }
    rig.position.set(x, y - 0.026, -s)
    const grade = Math.atan(t.y(s + 1) - t.y(s)) + r.terrainPitch
    rig.rotation.set(grade, -yaw, -r.lean, 'YXZ')
    anchor.copy(tire.position).applyQuaternion(rig.quaternion)
    rig.rotation.x -= r.pitch
    rotated.copy(tire.position).applyQuaternion(rig.quaternion)
    rig.position.add(anchor).sub(rotated)
    if (rig.visible) {
      // The shadow proxy was built with its origin behind the rider.
      rig.position.x += 0.36 * Math.sin(yaw)
      rig.position.z -= 0.36 * Math.cos(yaw)
      align(rig, tire.position, rear, steering, roadHeight, r)
    }
    const now = r.time + r.fall
    if (previous !== r || now < lastTime || now-lastTime > .2) {
      life.array.fill(0)
      previous = r
      emit = 0
    }
    lastTime = now
    const { w, soft, center } = t.section(s, r.x),
      edge = w - Math.abs(offset) < 0.26,
      d = Math.sign(offset)
    material.uniforms.size.value = height
    const count = [16, 40, n][q]
    g.setDrawRange(0, count)
    const frontWet = r.frontSoil === 2 || r.frontSoil === 4
    const rearWet = r.rearSoil === 2 || r.rearSoil === 4
    const spray = !r.fall && (frontWet || rearWet)
    if (r.fall && r.fall < 0.19) emit += dt * 100
    if (!r.fall && !r.air)
      emit +=
        150 * r.landing * dt +
        68 * (r.skid || 0) * dt +
        r.v *
          dt *
          (spray ? 14 : edge ? 9 + 40 * r.slip : season === 2 ? 2 + r.wet * 5 : soft ? 4.5 : 1.25) *
          (q === 0 ? 0.4 : 1)
    while (emit >= 1) {
      emit--
      const i = next++ % count,
        chip = !spray && edge && rand() < 0.69
      const back = rearWet && (!frontWet || rand() < .5)
      const arm = back ? -.54 : .64
      const z = spray ? arm * Math.cos(yaw) : chip ? .95 : .62 + rand() * .32
      const origin = spray ? x + arm*Math.sin(yaw) : x + z*Math.tan(yaw)
      pos.setXYZ(
        i,
        chip ? (center ?? t.x(s + z)) + d * (w + 0.055) : origin + (rand() - 0.5) * 0.23,
        t.y(s + z) + r.ground + 0.03,
        -s - z,
      )
      velocity[i].set(
        chip ? d * (1 + rand() * 2) : 0.92 * r.v * Math.sin(yaw) + (rand() - 0.5) * 1.7,
        spray ? 2.6+rand()*2 : chip ? 0.6 + rand() : 0.72 + rand() * 1.12,
        -r.v * Math.cos(yaw) * (chip ? 0.94 : 0.92),
      )
      kind.setX(i, spray ? (back ? r.rearSoil : r.frontSoil) : chip ? 1 : 0)
      life.setX(i, 1)
    }
    for (let i = 0; i < count; i++) {
      const a = life.getX(i)
      if (!a) continue
      const u = velocity[i]
      const solid = kind.getX(i) > 0
      u.y -= (solid ? 9.81 : 1.4) * dt
      pos.setXYZ(i, pos.getX(i) + u.x * dt, pos.getY(i) + u.y * dt, pos.getZ(i) + u.z * dt)
      life.setX(i, Math.max(0, a - dt * (solid ? 1.6 : 2.9)))
    }
    pos.needsUpdate = life.needsUpdate = kind.needsUpdate = true
  }
}
