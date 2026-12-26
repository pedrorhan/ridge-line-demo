import { biome } from './biome.js'
import * as T from 'three'
import { random } from './trail.js'
import { crown } from './surface.js'

// Pick a fixed point on the ridge, then animate in world time. A stopped
// rider can watch an event finish. The replay keeps the same event object.
export function encounters(t, night, wild) {
  const rng = random(Math.floor(Math.random() * 2147483647))
  let next = 38 + rng() * 29,
    bird = wild && !night
  return (r) => {
    if (r.s < next || r.fall || r.v < 2 || r.s > t.end - 66) return
    const s = r.s + (bird ? Math.min(29, 10 + 1.35 * r.v) : Math.min(17, 5 + 0.84 * r.v))
    const row = t.section(s)
    if (!bird && (row.split || Math.abs(t.bridge(s)) < 11)) {
      next = r.s + 8
      return
    }
    // On a bend the outside lip is visible against the valley.
    const bend = t.x(s + 5) + t.x(s - 5) - 2 * t.x(s)
    const side = !bird && Math.abs(bend) > 0.04 ? -Math.sign(bend) : rng() < 0.5 ? -1 : 1
    r.nature = { at: r.time, s, side, bird }
    next = r.s + 125 + 92 * rng()
    bird = !night && !bird && rng() > 0.18
  }
}

// A small failure of the outer shoulder. The stones leave the trail
// outwards and shed speed on first impact with the fractured lip.
export function rockfall(world, t) {
  const profile = biome(t.i)
  const rng = random(734)
  const geometry = new T.DodecahedronGeometry(1, 0)
  const material = new T.MeshStandardMaterial({ roughness: 0.96, flatShading: true })
  const n = 14,
    stones = new T.InstancedMesh(geometry, material, n)
  stones.frustumCulled = false
  stones.visible = false
  stones.receiveShadow = true
  stones.instanceMatrix.setUsage(T.DynamicDrawUsage)
  world.add(stones)
  const dummy = new T.Object3D()
  const seeds = Array.from({ length: n }, (_, i) => {
    stones.setColorAt(
      i,
      new T.Color(profile.stone).multiplyScalar(0.52 + 0.65 * rng()),
    )
    return {
      offset: 1.25 * (rng() - 0.5),
      delay: i === 0 ? 0 : 0.73 * rng(),
      size: i === 0 ? 0.149 : 0.035 + 0.074 * rng(),
      spin: 5 + 9 * rng(),
      speed: 1.9 + rng() * 1.6,
    }
  })
  // Issue one degenerate instance on the menu frame so shader compilation
  // and buffer allocation cannot interrupt the first rockfall on the ride.
  let prepared = false
  return (r, q) => {
    if (!prepared && !r.nature) {
      prepared = true
      stones.count = 1
      stones.visible = true
      stones.setMatrixAt(0, dummy.matrix.makeScale(0, 0, 0))
      stones.instanceMatrix.needsUpdate = true
      return
    }
    prepared = true
    const e = r.nature
    const age = e ? r.time + r.fall - e.at : 0
    stones.visible = !!e && !e.bird && age >= 0 && age < 2.4
    if (!stones.visible) return
    stones.count = [5, 9, n][q]
    for (let i = 0; i < stones.count; i++) {
      const p = seeds[i],
        a = Math.max(0, age - p.delay)
      const rolling = Math.min(a,.52)
      const b = a-rolling
      const along = e.s+p.offset+rolling*.87
      const width = t.section(along).w
      const u = .46+.54*(rolling/.52)**1.5
      const lift = .037*Math.abs(Math.sin(rolling*18))
      const size =
        p.size * T.MathUtils.smoothstep(a, 0, 0.09) * (1 - T.MathUtils.smoothstep(a, 1.15, 1.64))
      dummy.scale.set(size, size * .72 * profile.thickness, size * 1.24)
      dummy.rotation.set(p.spin * a, p.offset * 4, e.side * (-p.spin * a))
      dummy.position.set(
        t.x(along) + e.side * (width*u + p.speed*b),
        t.y(along) + crown(along,e.side*u,width) + size + lift - 4.905*b*b,
        -e.s - p.offset - a * 0.87,
      )
      dummy.updateMatrix()
      stones.setMatrixAt(i, dummy.matrix)
    }
    stones.instanceMatrix.needsUpdate = true
  }
}
