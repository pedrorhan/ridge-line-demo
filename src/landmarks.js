import * as T from 'three'
import { random } from './trail.js'

// A single indexed mesh for all eroded stacks. The spires are scenic additions.
function stacks(scene, t, ground) {
  const rng = random(700 + t.i),
    positions = [],
    colours = [],
    triangles = []
  const fairy = t.i === 8,
    alpine = t.i === 11
  const colour = new T.Color()
  const sides = fairy ? 12 : 18
  function tower(x, y, z, r, h) {
    const rings = fairy
      ? [
          [-0.6, 2.2],
          [0.1, 1.48],
          [0.54, 0.72],
          [0.82, 0.44],
          [0.83, 0.73],
          [0.92, 0.62],
          [1, 0.04],
        ]
      : [
          [-0.75, 1.66],
          [0.23, 1.14],
          [0.45, 0.85],
          [0.51, 0.92],
          [0.81, 0.79],
          [0.96, 0.73],
          [1, 0.035],
        ]
    const taper = Array.from({ length: sides }, () => 0.72 + 0.46 * rng())
    const tilt = (rng() - 0.5) * 0.22
    const base = positions.length / 3
    for (let row = 0; row < rings.length; row++) {
      const [level, radius] = rings[row]
      for (let i = 0; i < sides; i++) {
        const angle = (i * Math.PI * 2) / sides
        const rad = radius * r * (taper[i] + 0.12 * rng())
        positions.push(
          x + rad * Math.cos(angle) + tilt * r * level,
          y + h * (level + (fairy ? 0.046 : 0.092) * rng()),
          z + rad * Math.sin(angle) * 0.84,
        )
        colour.setHex(
          fairy ? (row >= 4 ? 0x805344 : 0xf2c79c) : alpine ? 0xe5d2c4 : t.i === 9 ? 0x797369 : 0xcabaac,
        )
        colour.multiplyScalar((0.57 + 0.42 * rng()) * (row === 3 ? 0.76 : 1))
        colours.push(colour.r, colour.g, colour.b)
        if (row) {
          const k = base + row * sides + i,
            next = base + row * sides + ((i + 1) % sides)
          triangles.push(k - sides, k, next, next, next - sides, k - sides)
        }
      }
    }
  }
  const clusters = fairy ? 48 : alpine ? 6 : 12
  for (let a = 0; a < clusters; a++) {
    const side = a % 2 ? 1 : -1
    const x = side * (fairy ? 135 + 440 * rng() : alpine ? 900 + 790 * rng() : 780 + 940 * rng())
    const s = 140 + (a / clusters) * (t.end + 650)
    const size = fairy ? 20 + 27 * rng() : alpine ? 350 + 430 * rng() : 170 + 340 * rng()
    for (let j = 0; j < 6; j++) {
      const cx = x + size * (rng() - 0.5) * 0.8,
        cz = -s + size * (rng() - 0.5)
      const h = size * (0.53 + 0.55 * rng())
      tower(cx, ground(cx, cz), cz, h * (fairy ? 0.195 : 0.29), h)
    }
  }
  const g = new T.BufferGeometry()
  g.setAttribute('position', new T.Float32BufferAttribute(positions, 3))
  g.setAttribute('color', new T.Float32BufferAttribute(colours, 3))
  g.setIndex(triangles)
  g.computeVertexNormals()
  const wall = new T.MeshLambertMaterial({ vertexColors: true, flatShading: true })
  wall.onBeforeCompile = (shader) => {
    shader.uniforms.localSeason = { value: t.season }
    shader.vertexShader =
      'varying vec3 stonePos;\n' +
      shader.vertexShader.replace('#include <begin_vertex>', '#include <begin_vertex>\n stonePos=position;')
    shader.fragmentShader =
      'uniform int localSeason; varying vec3 stonePos;\n' +
      shader.fragmentShader.replace(
        '#include <color_fragment>',
        `
      #include <color_fragment>
      vec3 v=stonePos;
      if(localSeason==3){
        vec3 face=normalize(cross(dFdx(v),dFdy(v)));
        float catchment=smoothstep(.14,.63,face.y+.09*sin(v.x+v.z));
        diffuseColor.rgb=mix(diffuseColor.rgb,vec3(.79,.87,.98),catchment);
      }else if(localSeason==2)diffuseColor.rgb*=vec3(.8,.72,.64);
      float seam=v.y+.13*v.x+.18*v.z+1.7*sin(.23*v.z+.08*v.x);
      float crack=abs(sin(.096*v.x+.135*v.z+.1*sin(.3*seam)));
      float beds=sin(seam*.57+.64*sin(.23*seam));
      diffuseColor.rgb*=.91+.06*beds+.08*sin(seam*1.83)-.20*(1.-smoothstep(.01,.14,crack));
    `,
      )
  }
  scene.add(new T.Mesh(g, wall))
}

function balloons(scene) {
  const rng = random(7708)
  const skin = new T.SphereGeometry(1, 48, 24)
  const attr = skin.attributes.position
  for (let i = 0; i < attr.count; i++) {
    const y = attr.getY(i),
      r = 12 * (1 + 0.23 * y) * (0.965 + 0.035 * Math.cos((i % 49) * Math.PI))
    attr.setXYZ(i, attr.getX(i) * r, 15 * y, attr.getZ(i) * r)
  }
  skin.computeVertexNormals()
  const panels = skin.toNonIndexed()
  skin.dispose()
  const p = panels.attributes.position,
    white = []
  for (let i = 0; i < p.count; i += 3) {
    const a = Math.atan2(p.getZ(i) + p.getZ(i + 1) + p.getZ(i + 2), p.getX(i) + p.getX(i + 1) + p.getX(i + 2))
    const y = p.getY(i)
    const band = Math.abs(y - 2) < 1.9 || Math.abs(y + 9) < 1.1
    const stripe = Math.floor(24 + (a * 12) / Math.PI) % 3 === 0
    for (let j = 0; j < 3; j++) white.push(band || stripe ? 1 : 0)
  }
  const palette = [0xed4826, 0x007e98, 0xe59819, 0x913963, 0x294d85]
  const basket = new T.CylinderGeometry(1.9, 1.35, 2.45, 8)
  const rigging = new T.CylinderGeometry(3, 1.5, 4, 8, 1, true)
  const wicker = new T.MeshLambertMaterial({ color: 0x684125 })
  const ropes = new T.MeshBasicMaterial({ color: 0x412e28, wireframe: true })
  const fleet = palette.map((paint) => {
    const g = panels.clone(),
      c = new T.Color(paint),
      colors = []
    for (const bright of white) colors.push(...(bright ? [1, 0.83, 0.53] : [c.r, c.g, c.b]))
    g.setAttribute('color', new T.Float32BufferAttribute(colors, 3))
    return new T.Mesh(g, new T.MeshLambertMaterial({ vertexColors: true }))
  })
  panels.dispose()
  const balloons = []
  for (let i = 0; i < 25; i++) {
    const group = new T.Group(),
      box = new T.Mesh(basket, wicker),
      cord = new T.Mesh(rigging, ropes)
    box.position.y = -19.8
    cord.position.y = -17
    group.add(fleet[i % 5].clone(), box, cord)
    const x = (i % 2 ? 1 : -1) * (78 + rng() * 460)
    const s = 245 + i * 86
    group.position.set(x, 30 + rng() * 112 - 0.066 * s, -s)
    group.scale.setScalar(0.8 + rng() * 0.44)
    scene.add(group)
    balloons.push([group, x, group.position.y])
  }
  return (time, q) =>
    balloons.forEach(([balloon, x, y], i) => {
      balloon.visible = i % [3, 2, 1][q] === 0
      balloon.position.x = x + 37 * Math.sin(0.023 * time + i)
      balloon.position.y = y + 11 * Math.cos(0.054 * time + i * 5)
      balloon.rotation.y = 0.016 * time + i
    })
}

export function landmarks(scene, t, uniforms, ground) {
  if ([6, 8, 9, 11].includes(t.i)) stacks(scene, t, ground)
  if (t.i === 8 && !uniforms.night.value) return balloons(scene)
}
