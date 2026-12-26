import { windSpeed } from './wind.js'
import { wheelCue } from './feedback.js'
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
    liveRandom = random(379),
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
  float radius=kind==6.?.024+.078*(1.-life):kind==5.?.011:kind==2.?.027:kind>0.?.019:.035+.12*(1.-life);
  gl_PointSize=clamp(size*radius/max(.1,gl_Position.w),1.,110.);
 }`,
    fragmentShader: `
 varying float alpha,dropType;
 void main(){
  vec2 d=gl_PointCoord-.5;
  if(alpha==0.||length(d)>.5)discard;
  if(dropType==6.){
    gl_FragColor=vec4(.84,.91,1.,.58*alpha*(1.-smoothstep(.04,.5,length(d))));
  }else if(dropType==5.){
    if(abs(d.x)+abs(d.y)*.63>.34)discard;
    gl_FragColor=vec4(.69,.91,1.,.82*alpha);
  }else if(dropType>0.){
    vec3 tint=dropType==4.?vec3(.68,.86,.97):dropType==2.?vec3(.30,.16,.085):
      dropType==3.?vec3(.46,.42,.39):vec3(.55,.39,.24);
    gl_FragColor=vec4(tint*(.94+.43*d.x-.28*d.y),alpha*(dropType==4.?.68:1.));
  }else gl_FragColor=vec4(${season === 3 ? 'vec3(.85,.91,.98)' : season === 2 ? 'vec3(.62,.69,.76)' : 'vec3(1.,.805,.58)'},.31*alpha*(1.-smoothstep(.02,.50,length(d))));
 }`,
  })
  const particles = new T.Points(g, material)
  particles.frustumCulled = false
  scene.add(rig, particles)
  const velocity = Array.from({ length: n }, () => v())
  const cues = [{ emit: 0 }, { emit: 0 }]
  let next = 0,
    previous, lastTime = 0
  const anchor = v(),
    rotated = v()
  const align = wheelSupport(0.36, 1.16)
  const steering = new T.Quaternion(),
    axis = v(0, Math.sin(headAngle), Math.cos(headAngle)),
    wheelPlane = new T.Quaternion().setFromAxisAngle(v(0, 1, 0), Math.PI / 2)
  return (r, dt, q, yaw, height, roadHeight, daylight = true, film = null) => {
    const { s } = r,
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
    material.uniforms.size.value = height
    const count = [16, 40, n][q]
    g.setDrawRange(0, count)
    const now = r.time + r.fall
    if (film?.spray || previous !== r || now < lastTime || now-lastTime > .2) {
      life.array.fill(0)
      next = 0
      cues[0].emit = cues[1].emit = 0
    }
    previous = r
    lastTime = now
    if (film?.spray) {
      // Anchor emission to tape samples, never to playback rate or seek order.
      film.spray(film.at, (frame, step, index) => {
        const randomAt = random(379 ^ Math.imul(index, 0x9e3779b1))
        cues[0].emit = randomAt()
        cues[1].emit = randomAt()
        simulate(frame,step,q,count,roadHeight,randomAt)
      })
    } else simulate(r,dt,q,count,roadHeight,liveRandom)
    pos.needsUpdate = life.needsUpdate = kind.needsUpdate = true
  }
  function simulate(r,dt,q,count,roadHeight,rand) {
    const {s,offset,heading:yaw} = r
    const { w, soft, center } = t.section(s, r.x),
      edge = w - Math.abs(offset) < 0.26,
      d = Math.sign(offset)
    const dx = Math.sin(yaw), ds = Math.cos(yaw)
    for (let wheel = 0; wheel < 2; wheel++) {
      const cue = wheelCue(cues[wheel], r, t, wheel)
      const crash = !wheel && r.fall > 0 && r.fall < .19
      if (!crash && (!cue.down || cue.deck)) {
        cue.emit = 0
        continue
      }
      const loose = cue.type === 1 || cue.type === 3
      const mud = cue.type === 2
      const density = cue.ice ? .2 : cue.powder ? 8*cue.powder : edge ? 9 + 40 * r.slip : mud ? 12 : loose ? 6 : soft ? 4.5 : 1.25
      // Split the original pool across contacts. A lifted wheel cannot shed terrain.
      const rate = crash ? 100 : (cue.ice ? 16 : 75) * r.landing + r.v *
        (.5 * density + 6 * cue.water + 4 * cue.slip + 2 * cue.hit + (mud ? 0 : 2*cue.clay))
      cue.emit += dt * rate * (q === 0 ? .4 : 1)
      while (cue.emit >= 1) {
        cue.emit--
        const i = next++ % count
        const water = cue.water > 0 && rand() < cue.water
        const clay = mud || (cue.clay > 0 && rand() < .52*cue.clay)
        const chip = !water && !clay && !cue.powder && !cue.ice && edge && rand() < .69
        const kindId = cue.ice ? 5 : clay ? 2 : water ? 4 : cue.powder ? 6 :
          chip ? 1 : loose && rand() < .45 + .5 * cue.slip ? cue.type : 0
        const side = rand() < .5 ? -1 : 1
        const px = chip ? (center ?? t.x(cue.s)) + d * (w + .055) : cue.x + side * rand() * .065
        const py = chip || crash ? t.y(cue.s) + r.ground : roadHeight(px, cue.s)
        pos.setXYZ(i, px, py + .035, -cue.s)
        const spread = clay ? .85 : water ? 1.8 : cue.powder ? 1.42 : .8
        const lateral = chip ? d * (1 + rand() * 2) :
          side * spread * (.32 + rand()) + cue.slip * T.MathUtils.clamp(r.side, -2.5, 2.5)
        const forward = r.v * (.92 - .32 * cue.slip - (kindId ? .12 : 0))
        const rise = (clay ? 1.12 : water ? 1.72 : cue.ice ? .22 : .65)
          + rand() * (cue.ice ? .42 : .96) + .65 * cue.hit + .57 * cue.slip
        velocity[i].set(dx * forward + ds * lateral, rise, -ds * forward + dx * lateral)
        kind.setX(i, kindId)
        life.setX(i, 1)
      }
    }
    // Every flake in a recorded step sees the same gust and drag.
    let breeze, drag
    for (let i = 0; i < count; i++) {
      const a = life.getX(i)
      if (!a) continue
      const u = velocity[i]
      const type = kind.getX(i)
      const solid = type > 0 && type !== 6
      if (type === 6) {
        if (breeze === undefined) {
          breeze = windSpeed(r,season)
          drag = Math.exp(-dt*2.6)
        }
        u.x += (breeze-u.x)*dt*2.6
        u.z *= drag
      }
      u.y -= (solid ? 9.81 : type === 6 ? 3.8 : 1.4) * dt
      pos.setXYZ(i, pos.getX(i) + u.x * dt, pos.getY(i) + u.y * dt, pos.getZ(i) + u.z * dt)
      life.setX(i, Math.max(0, a - dt * (type === 5 ? 5 : solid ? 1.9 : 2.9)))
    }
  }
}
