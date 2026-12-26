import { windSpeed } from './wind.js'
import { bends } from './lines.js'
import * as T from 'three'
import { crown } from './surface.js'
import { random, railing } from './trail.js'

import { order } from './regions.js'
const ink = 0x142231,
  amber = 0xff5211,
  white = 0xfaf6e9,
  steel = 0x87919a
const v = (...xyz) => new T.Vector3(...xyz)
const group = (parent, x = 0, y = 0, z = 0) => {
  const g = new T.Group()
  g.position.set(x, y, z)
  parent.add(g)
  return g
}

// Bake all fixed pieces of a prop into a single vertex-coloured mesh.
function build(parent, mat) {
  const positions = [],
    normals = [],
    colors = [],
    indices = []
  function add(geo, color, at, rotation, scale) {
    const matrix = new T.Matrix4().compose(v(...at), rotation || new T.Quaternion(), scale || v(1, 1, 1))
    geo.applyMatrix4(matrix)
    const start = positions.length / 3,
      c = new T.Color(color)
    positions.push(...geo.attributes.position.array)
    normals.push(...geo.attributes.normal.array)
    for (let i = 0; i < geo.attributes.position.count; i++) colors.push(c.r, c.g, c.b)
    if (geo.index) for (const i of geo.index.array) indices.push(start + i)
    else for (let i = 0; i < geo.attributes.position.count; i++) indices.push(start + i)
    geo.dispose()
  }
  function rod(a, b, r, c, top = r) {
    const delta = v(...b).sub(v(...a))
    add(
      new T.CylinderGeometry(top, r, delta.length(), 10, Math.max(1, Math.ceil(delta.length() * 2))),
      c,
      v(...a)
        .lerp(v(...b), 0.5)
        .toArray(),
      new T.Quaternion().setFromUnitVectors(v(0, 1, 0), delta.normalize()),
    )
  }
  function box(x, y, z, w, h, d, c, angle = 0) {
    add(
      new T.BoxGeometry(w, h, d, Math.ceil(w * 2), Math.ceil(h * 2), Math.ceil(d * 2)),
      c,
      [x, y, z],
      new T.Quaternion().setFromAxisAngle(v(0, 0, 1), angle),
    )
  }
  function oval(x, y, z, w, h, d, c) {
    add(new T.SphereGeometry(1, 10, 7), c, [x, y, z], null, v(w, h, d))
  }
  function finish() {
    const geo = new T.BufferGeometry()
    for (const [name, list] of [
      ['position', positions],
      ['normal', normals],
      ['color', colors],
    ])
      geo.setAttribute(name, new T.Float32BufferAttribute(list, 3))
    geo.setIndex(indices)
    const mesh = new T.Mesh(geo, mat)
    mesh.castShadow = mesh.receiveShadow = true
    parent.add(mesh)
    return mesh
  }
  return { add, rod, box, oval, finish }
}

function banner(parent, stage, night) {
  const canvas = document.createElement('canvas')
  canvas.width = 1536
  canvas.height = 192
  const ctx = canvas.getContext('2d')
  ctx.fillStyle = '#101d2b'
  ctx.fillRect(0, 0, 1536, 192)
  ctx.fillStyle = '#ff591c'
  ctx.fillRect(0, 176, 1536, 16)
  ctx.fillStyle = 'white'
  ctx.textAlign = 'center'
  ctx.font = 'italic 1000 138px Arial'
  ctx.fillText('BİTİŞ', 768, 143)
  ctx.font = 'bold 44px Arial'
  ctx.fillText('SIRT HATTI', 370, 108)
  ctx.fillText('ETAP  ' + String(stage + 1).padStart(2, '0'), 1166, 108)
  for (let i = 0; i < 4; i++)
    for (let j = 0; j < 4; j++)
      if ((i + j) % 2 === 0) {
        ctx.fillRect(i * 44, j * 44, 44, 44)
        ctx.fillRect(1360 + i * 44, j * 44, 44, 44)
      }
  const map = new T.CanvasTexture(canvas)
  map.colorSpace = T.SRGBColorSpace
  map.anisotropy = 4
  const mesh = new T.Mesh(
    new T.PlaneGeometry(9.5, 1.19, 36, 4),
    new T.MeshBasicMaterial({ map, color: night ? 0xddddff : 0xffffff, toneMapped: false }),
  )
  mesh.position.set(0, 3.65, 0.29)
  parent.add(mesh)
}

function arrival(world, t, mat, lit, night) {
  const plaza = group(world, t.x(t.end), t.y(t.end), -t.end - 1)
  const { rod, box, oval, finish } = build(plaza, mat),
    leds = build(plaza, lit)
  const photo = photographer(plaza, mat, lit)
  const rng = random(914 + t.i),
    arms = []
  banner(plaza, order.indexOf(t.i), night)
  box(0, 3.65, 0, 10, 1.2, 0.52, ink)
  for (const side of [-1, 1]) {
    const x = side * 4.96
    box(x, 1.82, 0, 0.65, 4.91, 0.7, ink)
    box(x, 0.53, 0, 0.85, 1.8, 0.92, amber)
    for (let j = 0; j < 3; j++) box(x, 1.7 + j * 0.39, 0.36, 0.48, 0.14, 0.035, white, side * 0.36)
    leds.box(x, 3.35, 0.362, 0.086, 1.64, 0.025, amber)
    leds.box(side * 2.8, 3.015, 0, 2.8, 0.05, 0.25, white)
    // Safety ribbon and staggered spectator line, beyond the timed section.
    for (let j = 0; j <= 6; j++) {
      const z = -1 - j * 2
      rod([x, -1.55, z], [x, 0.91 + 0.036 * z, z], 0.035, steel)
      if (j < 6) {
        rod([x, 0.83 + 0.036 * z, z], [x, 0.83 + 0.036 * (z - 2), z - 2], 0.036, j % 2 ? white : amber)
      }
    }
    for (let j = 0; j < 9; j++) {
      const z = -1.6 - j * 1.24,
        px = side * (5.45 + rng() * 0.64)
      const floor =
        -0.036 * (1 - z) + crown(t.end + 1 - z, px / (5.6 + 6.2 * (1 - Math.exp(-(1 - z) * 0.26))), 11)
      const scale = 0.9 + 0.16 * rng(),
        coat = [0xf47a23, 0x346584, 0x3e5252, 0xb63332, 0xede4c0, 0x2f394c][(j + t.i + (side + 1)) % 6]
      const skin = [0xb47952, 0xdbab7c, 0x8e573b][j % 3],
        pants = j % 2 ? 0x253041 : 0x4a4741
      const point = (u, h, k) => [px + side * u * scale, floor + h * scale, z + k * scale]
      for (const d of [-1, 1]) {
        const foot = point(0.08 * d, 0.075, 0.17 * d)
        rod(foot, point(-0.055, 0.49, 0.135 * d), 0.075, pants, 0.087)
        rod(point(-0.055, 0.49, 0.135 * d), point(0, 0.91, 0.102 * d), 0.09, pants, 0.113)
        box(...foot, 0.32, 0.145, 0.147, ink)
      }
      rod(point(0, 0.86, 0), point(-0.045, 1.39, 0), 0.174, coat, 0.219)
      oval(...point(-0.045, 1.39, 0), 0.208, 0.127, 0.235, coat)
      oval(...point(-0.076, 1.63, 0), 0.127, 0.162, 0.128, skin)
      oval(...point(-0.062, 1.733, 0), 0.146, 0.091, 0.143, j % 2 ? ink : coat)
      box(...point(-0.19, 1.655, 0), 0.043, 0.053, 0.22, ink)
      box(...point(-0.165, 1.73, 0), 0.24, 0.024, 0.208, j % 2 ? ink : coat)
      const shoulder = point(-0.04, 1.38, 0.21)
      if (j % 3 === 0) {
        const arm = group(plaza, ...shoulder),
          parts = build(arm, mat)
        parts.rod([0, 0, 0], [-side * 0.18, 0.28, 0.08], 0.078, coat, 0.065)
        parts.rod([-side * 0.18, 0.28, 0.08], [-side * 0.16, 0.55, 0.13], 0.069, coat, 0.05)
        parts.oval(-side * 0.16, 0.59, 0.13, 0.058, 0.096, 0.045, skin)
        parts.finish()
        arms.push(arm)
      } else {
        const elbow = point(-0.31, 1.19, 0.19)
        rod(shoulder, elbow, 0.077, coat)
        rod(elbow, point(-0.4, 1.54, 0.1), 0.063, coat)
        box(...point(-0.405, 1.57, 0.1), 0.045, 0.169, 0.093, ink)
        oval(...point(-0.401, 1.51, 0.1), 0.056, 0.065, 0.058, skin)
      }
      rod(point(-0.04, 1.38, -0.21), point(-0.21, 1.12, -0.25), 0.077, coat)
      rod(point(-0.21, 1.12, -0.25), point(-0.41, 1.25, -0.12), 0.063, coat)
      oval(...point(-0.41, 1.25, -0.12), 0.063, 0.066, 0.06, skin)
    }
    // Finish staff shelter.
    const tent = side * 6.5
    for (const d of [-1, 1])
      for (const k of [-1, 1])
        rod([tent + d * 1.9, -1.65, -16 + k * 1.9], [tent + d * 1.9, 1.78, -16 + k * 1.9], 0.044, steel)
    for (const d of [-1, 1]) box(tent + d, 2.24, -16, 2.28, 0.085, 4.25, side === 1 ? amber : ink, -d * 0.43)
    box(tent, 1.73, -16, 4.1, 0.34, 4.17, side === 1 ? amber : ink)
    box(tent, 0.01, -16, 3, 0.12, 1.2, steel)
    for (const k of [-1, 1]) box(tent + k, -0.53, -16, 0.14, 1.02, 0.9, ink)
  }
  for (const k of [-1, 0, 1])
    rod([3.96 + k * 0.43, -0.37, -3 + Math.abs(k) * 0.64], [3.96, 1.18, -3], 0.026, ink)
  box(3.96, 1.32, -3, 0.32, 0.28, 0.51, ink)
  rod([3.96, 1.32, -2.77], [3.79, 1.32, -2.5], 0.12, steel, 0.14)
  rod([3.79, 1.32, -2.5], [3.76, 1.32, -2.45], 0.119, ink)
  leds.oval(3.96, 1.52, -2.81, 0.038, 0.038, 0.038, 0xff1600)
  finish()
  leds.finish().castShadow = false
  return (s, time) => {
    photo(t.end - s)
    plaza.visible = t.end - s < 132
    if (plaza.visible) arms.forEach((arm, i) => (arm.rotation.z = 0.48 * Math.sin(time * 5.8 + i * 2)))
  }
}

function quadcopter(world, mat, lit, listener) {
  const craft = group(world),
    body = build(craft, mat),
    lights = build(craft, lit)
  listener.drone = craft
  body.oval(0, 0, 0, 0.15, 0.076, 0.211, ink)
  body.oval(0, 0.042, 0, 0.134, 0.059, 0.18, white)
  const rotors = group(craft)
  const disc = new T.CircleGeometry(0.18, 20)
  const blur = new T.MeshBasicMaterial({
    color: ink,
    transparent: true,
    opacity: 0.17,
    side: T.DoubleSide,
    depthWrite: false,
  })
  for (const x of [-0.32, 0.32])
    for (const z of [-0.23, 0.23]) {
      body.rod([0, 0, 0], [x, 0.027, z], 0.038, ink, 0.024)
      body.rod([x, 0.014, z], [x, 0.098, z], 0.042, steel)
      lights.oval(x, 0.006, z, 0.03, 0.021, 0.03, x < 0 ? 0xff3312 : 0x1affae)
      const disk = new T.Mesh(disc, blur)
      disk.position.set(x, 0.101, z)
      disk.rotation.x = -Math.PI / 2
      craft.add(disk)
      // Local blade pivot around each motor.
      const arm = group(rotors, x, 0.104, z)
      const part = build(arm, mat)
      part.box(0, 0, 0, 0.35, 0.007, 0.026, ink)
      part.finish().castShadow = false
    }
  body.finish()
  lights.finish().castShadow = false
  const camera = group(craft, 0, -0.084, 0.076),
    lens = build(camera, mat)
  lens.box(0, -0.04, 0, 0.152, 0.117, 0.116, ink)
  lens.rod([0, -0.04, 0.042], [0, -0.04, 0.114], 0.05, steel)
  lens.rod([0, -0.04, 0.115], [0, -0.04, 0.122], 0.041, 0x122944)
  lens.finish()
  return (r, t, time) => {
    const local = r.s % 320
    craft.visible = !!r.film && !r.fall && local > 0 && local < 145 && t.end - r.s + local > 175
    if (!craft.visible) return
    const side = (Math.floor(r.s / 320) + t.i) % 2 ? 1 : -1
    const approach = 1 - T.MathUtils.smoothstep(local, 1, 33)
    const leave = T.MathUtils.smoothstep(local, 93, 145)
    const distance = 5 + 1.15 * Math.sin(0.82 * time) + approach * 14 + leave * 12
    const height = 2.16 + 0.29 * Math.sin(2.16 * time) + approach * 3 + leave * 8
    craft.position.set(
      t.x(r.s) + side * (4.4 + 0.72 * Math.cos(0.77 * time) + approach * 20 + leave * 40),
      t.y(r.s) + height,
      -r.s - distance,
    )
    craft.lookAt(r.x, t.y(r.s) + height, -r.s)
    craft.rotateZ(side * (0.085 + 0.08 * Math.sin(1.6 * time)))
    camera.lookAt(r.x, t.y(r.s) + 1.15, -r.s)
    rotors.children.forEach((arm, i) => (arm.rotation.y = time * (i % 2 ? 231 : -217) + i))
    craft.scale.setScalar(
      T.MathUtils.smoothstep(local, 0, 12) * (1 - T.MathUtils.smoothstep(local, 118, 145)),
    )
  }
}

export function course(world, t, period, listener = {}) {
  const night = period === 3
  const mat = new T.MeshStandardMaterial({
    vertexColors: true,
    roughness: 0.79,
    envMapIntensity: 0.19,
    emissive: night ? 0x080907 : 0,
  })
  const lit = new T.MeshBasicMaterial({ vertexColors: true, toneMapped: false })
  const finish = Number.isFinite(t.end) ? arrival(world, t, mat, lit, night) : null
  const bridge = crossing(world, t, mat)
  const sky = t.i === 4 ? gliders(world, mat, period) : skyLife(world, t, mat, period, listener)
  const drone = quadcopter(world, mat, lit, listener)
  const post = group(world),
    pole = build(post, mat)
  pole.rod([0, -0.41, 0], [0, 1.33, 0], 0.022, ink)
  pole.rod([0, 0.62, 0], [0, 0.78, 0], 0.024, white)
  pole.finish()
  const pennant = group(post, 0, 1.28, 0),
    cloth = build(pennant, lit)
  cloth.box(0.26, -0.16, 0, 0.52, 0.32, 0.012, amber)
  for (const d of [-1, 1]) cloth.box(0.27, -0.16 + d * 0.056, 0.012, 0.183, 0.055, 0.015, white, d * 0.73)
  cloth.finish().castShadow = false
  // Reuse a pair of trail blazes and the two striped take-off stakes.
  const signs = [0, 1, 2, 3].map((i) => {
    const sign = group(world)
    const wood = build(sign, mat)
    wood.rod([0, -0.38, 0], [0, 0.94, 0], 0.029, 0x694836, 0.022)
    wood.finish()
    const paint = build(sign, lit)
    if (i < 2) {
      paint.box(0, 0.79, 0, 0.34, 0.34, 0.058, ink)
      if (i) paint.box(0, 0.79, 0.036, 0.18, 0.18, 0.02, amber, Math.PI / 4)
      else paint.oval(0, 0.79, 0.036, 0.119, 0.119, 0.022, 0x45deaa)
    } else {
      for (let j = 0; j < 4; j++)
        paint.rod([0, 0.42 + 0.13 * j, 0], [0, 0.55 + 0.13 * j, 0], 0.032, j % 2 ? amber : white)
    }
    paint.finish().castShadow = false
    return sign
  })
  // First pair marks the decision, the older pair confirms each branch.
  const gate = [0,1,2].map(kind => {
    const board = group(world)
    const paint = build(board,lit)
    paint.rod([0,-.42,0],[0,1.19,0],.026,ink)
    paint.box(0,1.08,0,.49,.49,.056,ink)
    if (kind) paint.box(0,1.08,.035,.28,.28,.018,amber,Math.PI/4)
    else paint.oval(0,1.08,.035,.18,.18,.022,0x16885d)
    paint.box(0,1.08,.065,.036,.21,.012,white)
    for (const side of [-1,1])
      paint.box(side*.05,1.134,.065,.14,.036,.012,white,-side*.78)
    if (kind===2) {
      paint.box(0,.71,0,.49,.22,.056,ink)
      paint.box(-.107,.687,.036,.138,.032,.012,white)
      paint.box(.014,.724,.036,.14,.032,.012,white,.61)
      paint.box(.151,.687,.036,.064,.032,.012,white)
    }
    paint.finish().castShadow = false
    return board
  })
  let marked = null
  function markFork(s) {
    const f = t.upcoming(s - 4)
    if (marked === f) return
    marked = f
    for (const [i,board] of gate.entries()) {
      board.visible = !!f && (i===0 || i===(f.jump ? 2 : 1))
      if (!board.visible) continue
      const at = f.a + 4, row = t.section(at).split
      const side = i ? f.side : -f.side
      const width = i ? row.narrow : row.wide
      const edge = side < 0 ? row.left : row.right
      board.position.set(edge+side*.12,t.y(at)+crown(at,side,width),-at)
      board.rotation.y = -Math.atan((t.x(at)-t.x(at-8))/8)
    }
    for (const [i, sign] of signs.entries()) {
      sign.visible = !!f && (i < 2 || !!f.jump)
      if (!sign.visible) continue
      const at = i < 2 ? f.a + (f.b - f.a) * 0.29 : f.jump - 0.72
      const row = t.section(at).split
      const side = i < 2 ? (i ? f.side : -f.side) : i === 2 ? 1 : -1
      const width = i ? row.narrow : row.wide
      sign.position.set(
        (i ? row.cut : row.main) + side * width,
        t.y(at) + crown(at, side, width) + (i ? row.step : 0),
        -at,
      )
    }
  }
  const flags = [post]
  for (let i = 1; i < 5; i++) {
    const copy = post.clone()
    flags.push(copy)
    world.add(copy)
  }
  let clock = 0,
    last
  return (r, dt, quality) => {
    if (last !== r) {
      clock = r.time + r.fall
      last = r
    }
    clock = r.replay ? r.time + r.fall : clock + dt
    finish?.(r.s, clock)
    bridge(r.s)
    markFork(r.s)
    sky(r, clock, quality)
    drone(r, t, clock)
    const turns = bends(t,r.s)
    let next = 0
    while (next < turns.length && turns[next].at < r.s - 3) next++
    for (const marker of flags) {
      const turn = turns[next++]
      marker.visible = !!turn && turn.at-r.s < 115
      if (!marker.visible) continue
      const {at:s, width:w} = turn
      const side = -turn.side
      marker.position.set(t.x(s) + side * (w + 0.055), t.y(s) + crown(s, side, w), -s)
      marker.scale.x = side
      marker.rotation.y = -Math.atan((t.x(s)-t.x(s-8))/8)
      const flag = marker.children[1]
      flag.rotation.y = 0.29 * Math.sin(clock * 4 + s) + 0.34 * marker.scale.x * windSpeed(r,t.season)/3
      flag.rotation.z = 0.085 * Math.sin(clock * 6 + s)
    }
  }
}

// A gliding silhouette with separated primaries and a fan tail.
function skyLife(world, t, mat, period, listener) {
  const bird = group(world),
    body = build(bird, mat)
  listener.bird = bird
  body.oval(0, 0, 0.02, 0.115, 0.107, 0.38, 0x402920)
  body.oval(0, 0.045, -0.31, 0.077, 0.079, 0.129, 0x917050)
  body.rod([0, 0.038, -0.38], [0, 0.012, -0.493], 0.041, 0xc88c3c, 0.011)
  const wings = [-1, 1].map((side) => {
    const wing = group(bird, 0, 0.044, 0)
    const feathers = build(wing, mat)
    for (let j = 0; j < 5; j++) {
      const z = 0.07 * j
      feathers.oval(
        side * (0.42 - 0.023 * j),
        -0.012 * j,
        z - 0.08,
        0.495 - 0.028 * j,
        0.047,
        0.094,
        j < 2 ? 0x493526 : 0x34241b,
      )
    }
    for (let j = 0; j < 8; j++) {
      const reach = 1.18 - 0.009 * j * j
      feathers.rod(
        [side * 0.56, 0, -0.09 + 0.041 * j],
        [side * reach, 0.065, -0.1 + 0.073 * j],
        0.053,
        0x291f1b,
        0.009,
      )
    }
    feathers.finish()
    for (let j = 0; j < 4; j++)
      body.rod(
        [0, 0, 0.19],
        [side * (0.025 + 0.044 * j), -0.042, 0.66 - 0.009 * j * j],
        0.067,
        0x37281f,
        0.033,
      )
    return wing
  })
  body.finish()
  const flock = Array.from({length:6},()=>{
    const wingman = bird.clone()
    wingman.traverse(part=>{part.castShadow=false})
    world.add(wingman)
    return wingman
  })
  const balloons = group(world)
  if (period === 0) {
    for (const [x, h, z, size, color] of [
      [-78, 18, -170, 1, 0xb84e28],
      [-114, 9, -200, 0.78, 0x206381],
      [96, 24, -248, 0.86, 0xce862f],
    ]) {
      const b = group(balloons, x, h, z)
      b.scale.setScalar(size)
      const rig = build(b, mat)
      rig.box(0, -13, 0, 2.1, 1.5, 1.8, 0x67402d)
      for (let i = 0; i < 16; i++) {
        const a = (i * Math.PI) / 8,
          c = Math.cos(a),
          s = Math.sin(a),
          tint = i % 4 < 2 ? color : 0xf4d792
        const row = [
          [0.12, 8],
          [4, 7],
          [6.6, 4],
          [7.1, 1],
          [6.45, -2],
          [4.7, -5],
          [1.54, -9.5],
        ]
        for (let j = 1; j < row.length; j++) {
          const [r, y] = row[j - 1],
            [R, Y] = row[j]
          rig.rod([r * c, y, r * s], [R * c, Y, R * s], r * 0.216, tint, R * 0.216)
        }
        if (i % 4 === 0) rig.rod([1.5 * c, -9.5, 1.5 * s], [c, -12.8, s], 0.05, ink)
      }
      rig.finish().castShadow = false
    }
  }
  return (r, time, quality) => {
    const e = r.nature
    const age = e ? r.time + r.fall - e.at : 0
    bird.visible = period !== 3 && !!e?.bird && age >= 0 && age < 6
    const gust = bird.visible ? windSpeed(r,t.season) : 0
    if (bird.visible) {
      const u = age - 1.47
      // Sample the same world breeze as the pennants. No frame history on seeks.
      const bank = .047*gust + e.side * (0.32 * Math.cos(u * 1.32) + 0.26 * Math.sin(u * 1.1))
      const x = e.side * (-10.8 * u + 1.5) + .34*gust
      bird.position.set(
        t.x(e.s) + x,
        t.y(e.s) + 3.12 + 0.62 * u * u + 0.31 * Math.sin(2 * u),
        -e.s - 2 * u - 1.2 * u * u,
      )
      bird.rotation.set(0.04 + 0.105 * u, Math.atan2(e.side * 10.8, 2 + 2.4 * u), bank, 'YXZ')
      const flap = (.31+.047*Math.abs(gust)) * Math.sin(14 * age) * Math.exp(-3.2 * (u - 1.14) ** 2)
      wings[0].rotation.z = -(0.09 + flap + 0.036 * Math.sin(4 * age))
      wings[1].rotation.z = 0.09 + flap + 0.036 * Math.sin(4 * age + 0.36)
      bird.scale.setScalar(T.MathUtils.smoothstep(age, 0, 0.42) * (1 - T.MathUtils.smoothstep(age, 4.5, 6)))
    }
    flock.forEach((other,i)=>{
      other.visible = bird.visible && i<[2,4,6][quality]
      if(!other.visible)return
      const rank=1+(i>>1), side=i%2?1:-1
      other.position.copy(bird.position)
      other.position.x+=e.side*rank*2.35
      other.position.y+=rank*.42+.45*Math.sin(age*2+i)
      other.position.z+=side*rank*(2.76-.17*Math.abs(gust))-1
      other.rotation.copy(bird.rotation)
      other.rotation.z+=.16*Math.sin(age*3+i)
      other.scale.copy(bird.scale).multiplyScalar(.51+.07*rank)
      for(let j=0;j<2;j++) other.children[j].rotation.z=(j?1:-1)*(.15+.32*Math.sin(age*11+2*i))
    })
    balloons.visible = t.i < 4 && period === 0 && r.balloons && r.s < 265
    if (balloons.visible) balloons.position.set(time * 0.74, 2 * Math.sin(time * 0.15), 0)
  }
}

// Bend a single reusable deck along the same centreline sampled by both tyres.
function crossing(world, t, mat) {
  const deck = group(world),
    wood = build(deck, mat),
    rng = random(140)
  const plank = [0x805131, 0x906441, 0x835938, 0x95633d, 0x734a31]
  for (let j = -22; j < 22; j++) {
    const z = (j + 0.5) * 0.27
    wood.box(0, -0.049, z, 1.82, 0.105, 0.26, plank[Math.floor(rng() * 5)])
    for (let n = 0; n < 5; n++)
      wood.box(
        rng() * 1.26 - 0.63,
        0.004,
        z + 0.21 * (rng() - 0.5),
        0.07 + 0.37 * rng(),
        0.002,
        0.004 + rng() * 0.009,
        0x563b29,
      )
    for (const d of [-1, 1]) wood.box(0.714 * d, 0.008, z, 0.042, 0.013, 0.043, ink)
  }
  for (const d of [-1, 1]) {
    wood.box(0.715 * d, -0.195, 0, 0.16, 0.23, 12.5, 0x442c20)
    for (let j = -railing.postsPerSide; j <= railing.postsPerSide; j++) {
      const z = j * railing.spacing
      wood.box(railing.halfWidth * d, 0.18, z, 0.094, 1.03, 0.105, 0x543923)
      wood.box(railing.halfWidth * d, 0.57, z, 0.099, 0.1, 0.11, amber)
      wood.box(railing.halfWidth * d, 0.645, z, 0.101, 0.05, 0.112, white)
      if (j < railing.postsPerSide) {
        for (const k of [0, 1]) {
          wood.rod(
            [railing.halfWidth * d, 0.55 - 0.11 * k, z + railing.spacing * 0.5 * k],
            [railing.halfWidth * d, 0.44 + 0.11 * k, z + railing.spacing * 0.5 * (k + 1)],
            0.018,
            0xb7996d,
          )
        }
      }
    }
  }
  const geo = wood.finish().geometry,
    pos = geo.attributes.position,
    rest = pos.array.slice()
  let current
  return (s) => {
    const d = t.bridge(s + 80),
      center = Math.round(s + 80 - d)
    deck.visible = Number.isFinite(d) && center - s < 145 && center - s > -18
    if (!deck.visible || center === current) return
    current = center
    for (let i = 0; i < pos.count; i++) {
      const n = 3 * i,
        along = center - rest[n + 2]
      pos.setXYZ(i, rest[n] + t.x(along), rest[n + 1] + t.y(along), -along)
    }
    pos.needsUpdate = true
    geo.computeVertexNormals()
    geo.computeBoundingSphere()
  }
}

function photographer(plaza, mat, lit) {
  const kit = group(plaza, -4.25, -0.355, -4.6),
    p = build(kit, mat)
  kit.rotation.y = 0.5
  const jacket = 0xdd561c
  for (const d of [-1, 1]) {
    const knee = [0.18 * d, d > 0 ? 0.47 : 0.12, d > 0 ? 0.32 : 0.1]
    p.rod([0.12 * d, 0.49, 0], knee, 0.115, ink)
    p.rod(knee, [0.2 * d, 0.11, d > 0 ? 0.33 : -0.31], 0.095, ink)
    p.box(0.2 * d, 0.074, d > 0 ? 0.4 : -0.28, 0.17, 0.122, 0.32, 0x252626)
    p.rod([d * 0.197, 0.88, 0.13], [d * 0.24, 0.69, 0.36], 0.079, jacket)
    p.rod([d * 0.24, 0.69, 0.36], [d * 0.112, 1.02, 0.455], 0.065, ink)
  }
  p.rod([0, 0.44, 0], [0, 0.9, 0.14], 0.168, jacket, 0.218)
  p.oval(0, 1.076, 0.21, 0.132, 0.154, 0.138, 0xb17955)
  p.oval(0, 1.18, 0.19, 0.15, 0.09, 0.169, ink)
  p.box(0, 1.052, 0.403, 0.26, 0.17, 0.14, ink)
  p.rod([0, 1.05, 0.47], [0, 1.05, 0.76], 0.081, white)
  p.rod([0, 1.05, 0.684], [0, 1.05, 0.795], 0.093, ink)
  p.box(0, 1.196, 0.397, 0.154, 0.096, 0.095, ink)
  p.finish()
  const lamp = build(kit, lit)
  lamp.box(0, 1.196, 0.449, 0.135, 0.067, 0.014, white)
  const flash = lamp.finish()
  flash.castShadow = false
  return (distance) => {
    kit.rotation.y = Math.atan2(4.25, 4.6 + distance)
    flash.visible = distance < 3.2 && distance > 1.65
  }
}

// Arched cells, trailing-edge stripes and two suspension fans per wing.
function gliders(world, mat, period) {
  if (period === 3) return () => {}
  const wings = [0xff4917, 0xffc508, 0x00c2ec, 0xd32251, 0x72de31].map((paint, i) => {
    const root = group(world)
    const pilot = build(root, mat)
    pilot.oval(0, -6.3, 0, 0.37, 0.6, 0.62, ink)
    pilot.oval(0, -5.66, 0, 0.21, 0.24, 0.22, white)
    for (const side of [-1, 1])
      for (const u of [0.17, 0.51, 0.89])
        pilot.rod([side * 0.22, -5.98, 0], [side * 6 * u, -2.45 * u * u, 0], 0.018, ink)
    for (let cell = -12; cell < 12; cell++) {
      const u = (cell + 0.5) / 12
      const rot = new T.Quaternion().setFromAxisAngle(v(0, 0, 1), -Math.atan(0.817 * u))
      const chord = 1.6 - 0.83 * u * u
      for (const side of [-1, 1]) {
        const geo = new T.SphereGeometry(1, 8, 5)
        pilot.add(
          geo,
          side < 0 ? paint : Math.abs(u) > 0.76 ? ink : white,
          [6 * u, -2.45 * u * u, 0.81 * u * u + side * chord * (side < 0 ? 0.18 : 0.72)],
          rot,
          v(0.38 + 0.12 * u * u, side < 0 ? 0.28 : 0.15, chord * (side < 0 ? 0.84 : 0.31)),
        )
      }
    }
    pilot.finish().castShadow = false
    return root
  })
  return (r, seconds) => {
    wings.forEach((wing, i) => {
      const phase = seconds * (0.068 + i * 0.004) + i * 2.42
      const s = 151 + i * 389
      wing.position.set(
        -115 - 28 * i + 89 * Math.sin(phase),
        tangentHeight(s) + 13 * Math.sin(phase * 2),
        -s + 66 * Math.cos(phase),
      )
      wing.rotation.set(0.08, -phase - 0.45, 0.22 * Math.cos(phase))
    })
  }
  function tangentHeight(s) {
    return 14 - 0.154 * s
  }
}
