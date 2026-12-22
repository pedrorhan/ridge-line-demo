import * as T from 'three'
import { random } from './trail.js'

// A broken piece of shale with a chipped upper edge and patches of iron oxide.
export function debris(chalk, season) {
  const rng = random(843)
  const rock = new T.IcosahedronGeometry(1, 1),
    p = rock.attributes.position,
    colors = []
  for (let i = 0; i < p.count; i++) {
    let x = p.getX(i),
      y = p.getY(i),
      z = p.getZ(i)
    const facet = 0.83 + 0.19 * Math.sin(x * 12 + z * 19 + y * 5)
    x = x * facet + 0.28 * y
    y = Math.min(0.49 + 0.19 * z, y * facet)
    p.setXYZ(i, x, y, z * facet)
    const c = 0.62 + 0.24 * y + 0.25 * facet
    colors.push(c, c * 0.92, c * 0.81)
  }
  rock.setAttribute('color', new T.Float32BufferAttribute(colors, 3))
  rock.computeVertexNormals()
  const blades = [],
    tints = []
  function point(x, y, z, c) {
    blades.push(x, y, z)
    tints.push(c, c * 0.836, c * 0.46)
  }
  // Narrow curled leaves, pale tips, dark roots and a handful of seed heads.
  for (let i = 0; i < 21; i++) {
    const angle = rng() * 6.28,
      u = Math.sin(angle),
      v = Math.cos(angle)
    const height = 0.062 + 0.195 * rng(),
      lean = 0.03 + rng() * 0.162,
      width = 0.002 + rng() * 0.005
    const hue = 0.46 + rng() * 0.44
    const node = (t, w) =>
      point(
        u * (0.013 + t * t * lean) + w * v * width,
        t * height,
        v * (0.013 + t * t * lean) - w * u * width,
        hue * (0.29 + 0.75 * t),
      )
    node(0, -1)
    node(0, 1)
    node(0.57, -0.75)
    node(0.57, -0.75)
    node(0, 1)
    node(0.57, 0.75)
    node(0.57, -0.75)
    node(0.57, 0.75)
    node(1, 0)
    if (season === 0 && i % 7 === 0) {
      for (let j = 0; j < 5; j++) {
        const a = j * 1.257
        const x = u * (0.013 + lean),
          z = v * (0.013 + lean)
        blades.push(
          x,
          height,
          z,
          x + 0.018 * Math.cos(a),
          height + 0.009,
          z + 0.018 * Math.sin(a),
          x + 0.018 * Math.cos(a + 0.92),
          height + 0.009,
          z + 0.018 * Math.sin(a + 0.92),
        )
        tints.push(4, 0.4, 0.04, 6, 1.4, 0.13, 6, 1.4, 0.13)
      }
    }
    if (i % 5 === 0) {
      node(0.84, -1)
      node(0.84, 1)
      node(1.13, 0)
    }
  }
  const grass = new T.BufferGeometry()
  grass.setAttribute('position', new T.Float32BufferAttribute(blades, 3))
  grass.setAttribute('color', new T.Float32BufferAttribute(tints, 3))
  grass.computeVertexNormals()
  return [
    [
      rock,
      new T.MeshStandardMaterial({
        color: chalk ? 0xd2c6b2 : 0xb57d5a,
        vertexColors: true,
        roughness: 0.91,
      }),
    ],
    [grass, new T.MeshLambertMaterial({ color: 0xd4bc7a, vertexColors: true, side: T.DoubleSide })],
  ]
}
