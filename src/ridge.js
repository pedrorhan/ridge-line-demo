import { profile, canyonDepth, canyonWall } from './forks.js'
import { ravine, drainage, crown, flank, watershed, depthFactors, depths } from './surface.js'
import { debris } from './scrub.js'
import * as T from 'three'
import { random, clamp } from './trail.js'
const { abs } = Math
const span = 48
// All LODs share their boundary cross-section. Rounded berm, steep face, then a broad apron.
const factors = depths.map(depthFactors)
const half = 8
// Stitch a finer strip into the four central cells only on rows with a
// chasm. Ordinary trail sections retain their original triangle count.
const steps = 16
const samples = 2 * steps - 1
function cutCanyon(slot, t, start) {
  const { g, cols, rows } = slot
  const { position: p, uv, normal } = g.attributes
  // Reuse the original index buffer on stretches without a fork.
  if (!(t.upcoming(start)?.a < start + span) && !slot.hasCanyon) return
  slot.canyonAt.fill(0)
  const index = g.index.array
  const base = (rows + 1) * cols
  const center = (cols - 1) / 2
  const across = new T.Vector3(),
    along = new T.Vector3(),
    tmp = new T.Vector3()
  const edge = (j, k) => j * cols + center + k
  const vertex = (j, k) => (abs(k) === steps ? edge(j, Math.sign(k) * 2) : base + j * samples + k + steps - 1)
  let count = rows * (cols - 1) * 6
  let previous = false
  for (let j = 0; j <= rows; j++) {
    const at = ((j - 1) * (cols - 1) + center - 2) * 6
    const s = start + (span * j) / rows
    const split = t.section(s).split
    const depth = canyonDepth(split, s)
    if (depth || previous || (j < rows && canyonDepth(t.section(s + span / rows).split, s + span / rows))) {
      const y = t.y(s)
      for (let k = 1 - steps; k < steps; k++) {
        const i = vertex(j, k),
          side = k < 0 ? -1 : 1
        const a = (k * 2) / steps,
          lo = Math.floor(a),
          frac = a - lo
        const l = edge(j, lo),
          h = l + 1
        const interpolate = (attr, axis) =>
          attr.array[l * attr.itemSize + axis] * (1 - frac) + attr.array[h * attr.itemSize + axis] * frac
        const weight = Math.min(1, depth / 1.4)
        const ring = steps - abs(k)
        // Tight samples at the lip, then broken rock faces and a talus fan.
        const z = Math.min(1, ring / (steps - 3)) ** 2.65
        const d = depth * z
        let x = interpolate(p, 0),
          height = interpolate(p, 1),
          u = interpolate(uv, 0)
        if (depth) {
          const lipY = p.getY(edge(j, side * 2))
          const wall = canyonWall(split, s, side, d, depth)
          const mid = (split.cut + split.main + split.f.side * (split.wide - split.narrow)) * 0.5
          const apron = Math.min(1, abs(k) / 3)
          const foot = mid + (wall - mid) * apron
          const bottom = y - depth + apron * apron * 0.058 * depth + 0.28 * drainage(s * 0.87 + k)
          const face = lipY - d + 0.058 * d * Math.pow(z, 5)
          x += (foot - x) * weight
          height += ((ring >= steps - 3 ? bottom : face) - height) * weight
          u += (split.f.side * (3 + 5 * Math.min(1, d / Math.max(4, split.gap * 3))) - u) * weight
        }
        p.setXYZ(i, x, height, -s)
        uv.setXY(i, u, interpolate(uv, 1))
      }
    }
    if (j && (depth || previous)) {
      slot.canyonAt[j - 1] = count
      index.fill(0, at, at + 24)
      for (let k = -steps; k < steps; k++) {
        const a = vertex(j - 1, k),
          b = vertex(j - 1, k + 1),
          c = vertex(j, k),
          d = vertex(j, k + 1)
        index[count++] = a
        index[count++] = b
        index[count++] = c
        index[count++] = b
        index[count++] = d
        index[count++] = c
      }
    } else if (j) {
      // A recycled slot may previously have held a fork.
      for (let k = 0; k < 4; k++) {
        const a = edge(j - 1, k - 2)
        const n = at + 6 * k
        index[n] = a
        index[n + 1] = index[n + 3] = a + 1
        index[n + 2] = index[n + 5] = a + cols
        index[n + 4] = a + cols + 1
      }
    }
    slot.active[j] = depth > 0
    previous = depth > 0
  }
  for (let j = 0; j <= rows; j++) {
    const before = j > 0 && (slot.active[j - 1] || slot.active[j])
    const after = j < rows && (slot.active[j + 1] || slot.active[j])
    if (!before && !after) continue
    for (let k = 1 - steps; k < steps; k++) {
      across.fromBufferAttribute(p, vertex(j, k + 1)).sub(tmp.fromBufferAttribute(p, vertex(j, k - 1)))
      along
        .fromBufferAttribute(p, vertex(after ? j + 1 : j, k))
        .sub(tmp.fromBufferAttribute(p, vertex(before ? j - 1 : j, k)))
      across.cross(along).normalize()
      normal.setXYZ(vertex(j, k), across.x, across.y, across.z)
    }
  }
  slot.hasCanyon = count > rows * (cols - 1) * 6
  g.setDrawRange(0, count)
  g.index.needsUpdate = true
}

function createSlot(rows, amount, assets, mat) {
  const group = new T.Group(),
    cols = (depths.length + half) * 2 + 1
  const g = new T.BufferGeometry(),
    idx = new Uint16Array(rows * (cols - 1 + steps * 2) * 6)
  let at = 0
  for (let j = 0; j < rows; j++)
    for (let k = 0; k < cols - 1; k++) {
      const a = j * cols + k
      idx[at++] = a
      idx[at++] = a + 1
      idx[at++] = a + cols
      idx[at++] = a + 1
      idx[at++] = a + cols + 1
      idx[at++] = a + cols
    }
  g.setIndex(new T.BufferAttribute(idx, 1))
  // The extra index capacity is only populated by cutCanyon at forks.
  g.setDrawRange(0, at)
  for (const [name, size] of [
    ['position', 3],
    ['uv', 2],
    ['normal', 3],
  ])
    g.setAttribute(
      name,
      new T.BufferAttribute(new Float32Array((rows + 1) * (cols + samples) * size), size).setUsage(
        T.DynamicDrawUsage,
      ),
    )
  const surface = new T.Mesh(g, mat)
  surface.receiveShadow = true
  surface.castShadow = amount > 0
  group.add(surface)
  if (amount)
    for (const [geo, m] of assets) {
      const instances = new T.InstancedMesh(
        geo,
        m,
        group.children.length === 1 ? amount : Math.ceil(amount / 9),
      )
      instances.castShadow = true
      instances.receiveShadow = true
      // Instance bounds are renewed when this streaming slot is recycled.
      instances.frustumCulled = true
      group.add(instances)
    }
  surface.frustumCulled = false
  group.visible = false
  return { group, g, amount, rows, cols, active: new Uint8Array(rows + 1), canyonAt: new Uint32Array(rows) }
}
function* fill(slot, t, id) {
  const { g, cols, amount, rows, group } = slot
  const { position: p, uv, normal } = g.attributes
  const start = id * span
  const [surface, stones, grass] = group.children
  slot.id = id
  if (start >= t.end + 272) return
  const point = { x: 0, y: 0 },
    lip = [0, 0]
  const length = span
  for (let j = 0; j <= rows; j++) {
    const s = start + (length * j) / rows,
      { w: pathWidth, soft, deck, split } = t.section(s),
      // A broad summit terrace continues beyond the timing line before
      // the mountain descends into the next watershed.
      beyond = Math.max(0, s - t.end),
      runout = Math.max(0, beyond - 36),
      w = beyond
        ? 5.6 + 6.2 * (1 - Math.exp(-beyond * 0.26)) + runout * 0.28 * (1 + 0.22 * drainage(s * 0.041))
        : pathWidth,
      x = beyond ? t.x(t.end) + runout * 0.09 * drainage(0.038 * s) : t.x(s),
      y = beyond
        ? t.y(t.end) - 0.036 * beyond - runout * Math.min(1.6, runout * 0.021)
        : t.y(s) - ravine(t, s)
    const broad = drainage(s * 0.016 + 7) * 0.64 + drainage(s * 0.033 - 8) * 0.36
    const west = watershed(s, -1, broad), east = watershed(s, 1, broad)
    if (split) {
      profile(split, s, split.left, point)
      lip[0] = point.height
      profile(split, s, split.right, point)
      lip[1] = point.height
    } else {
      lip[0] = crown(s, -1, w)
      lip[1] = crown(s, 1, w)
    }
    for (let k = 0; k < cols; k++) {
      const offset = k - (cols - 1) / 2,
        side = Math.sign(offset),
        u = clamp(offset / half, -1, 1)
      const depth = abs(offset) - half - 1
      const b = depths[depth] || 0
      let dx = u * w,
        dy = b ? lip[side > 0 ? 1 : 0] : crown(s, u, w) * (1 - deck)
      let textureU = b ? side * (1 + Math.min(2, b)) : u
      let loose = +soft
      if (split) {
        // Reserve the middle four intervals for the gully. Ease from the
        // original crown grid before the two inner lips pull apart.
        const { left, right, gap, wide, narrow, f } = split
        const border = side < 0 ? left : right
        const width = side === f.side ? narrow : wide
        const centre = border - side * width
        if (b) {
          flank(s, side, width, centre, b, broad, dy, point, side < 0 ? west : east, factors[depth])
          dx = centre - x + point.x
          dy = point.y
        } else {
          const l = left + 2 * (f.side > 0 ? wide : narrow)
          const h = right - 2 * (f.side > 0 ? narrow : wide)
          const mid = (l + h) / 2
          const size = Math.max(0.12, gap / 2)
          const boundary = mid + side * size
          const target =
            abs(offset) <= 2
              ? mid + (size * offset) / 2
              : boundary + ((border - boundary) * (abs(offset) - 2)) / 6
          const weight = clamp((gap + 1.8) / 1.8, 0, 1)
          const px = left + ((right - left) * (u + 1)) / 2
          const wx = px + (target - px) * weight
          profile(split, s, wx, point)
          dx = wx - x
          dy = point.height
          textureU = gap > 0 && point.quick ? -point.u : point.u
          if (gap > 0 && abs(offset) < 2) textureU = f.side * 1.65
          loose = point.quick
            ? 0
            : soft
              ? 1
              : (0.42 + 0.18 * drainage(s * 0.34 + wx)) * clamp(gap / 1.5, 0, 1)
        }
      } else if (b) {
        flank(s, side, w, x, b, broad, dy, point, side < 0 ? west : east, factors[depth])
        dx = point.x
        dy = point.y
      }
      const i = j * cols + k
      p.setXYZ(i, x + dx, y + dy, -s)
      uv.setXY(i, textureU, loose)
    }
    if (j % 8 === 7) yield
  }
  // Central differences avoid the alternating flat triangle highlights on the cliffs.
  const across = new T.Vector3(),
    along = new T.Vector3(),
    tmp = new T.Vector3()
  for (let j = 0; j <= rows; j++) {
    for (let k = 0; k < cols; k++) {
      const i = j * cols + k
      across.fromBufferAttribute(p, k === cols - 1 ? i : i + 1).sub(tmp.fromBufferAttribute(p, k ? i - 1 : i))
      along
        .fromBufferAttribute(p, j === rows ? i : i + cols)
        .sub(tmp.fromBufferAttribute(p, j ? i - cols : i))
      across.cross(along).normalize()
      normal.setXYZ(i, across.x, across.y, across.z)
    }
    if (j % 14 === 13) yield
  }
  cutCanyon(slot, t, start)
  p.needsUpdate = uv.needsUpdate = normal.needsUpdate = true
  if (!amount) return
  const r = random(id * 1827 + 665),
    dummy = new T.Object3D(),
    anchor = new T.Vector3(),
    edge = new T.Vector3(),
    stoneTint = new T.Color()
  // Sample the actual triangle, including coarse LODs and terminal sections.
  function place(s, u) {
    const row = ((s - start) * rows) / length,
      col = (cols - 1) / 2 + u * half
    const j = Math.min(rows - 1, Math.floor(row)),
      k = Math.floor(col)
    const i = j * cols + k,
      x = col - k,
      z = row - j

    const upper = x + z > 1
    dummy.position
      .fromBufferAttribute(p, upper ? i + cols + 1 : i)
      .multiplyScalar(abs(1 - x - z))
      .addScaledVector(anchor.fromBufferAttribute(p, i + 1), upper ? 1 - z : x)
      .addScaledVector(edge.fromBufferAttribute(p, i + cols), upper ? 1 - x : z)
  }
  for (let j = 0; j < amount; j++) {
    const s = start + r() * length,
      side = r() > 0.5 ? 1 : -1,
      u = r() ** 0.47
    const cluster = Math.max(0, drainage(s * 0.49 + side * 6) + 0.27)
    const size = (0.022 + r() ** 3 * 0.116) * (0.32 + u ** 4) + cluster * u ** 5 * r() ** 3 * 0.48
    const row = Math.min(rows - 1, Math.floor(((s - start) * rows) / length))
    const onRim = slot.active[row] || slot.active[row + 1]
    place(s, side * (onRim ? 0.26 + 0.74 * u : u))
    dummy.rotation.set(r() * 0.46, r() * 6, -side * u * u * (0.21 + r() * 0.68), 'ZXY')
    dummy.scale.set(size * (1 + r() * 0.91), size * (0.51 + r() * 0.65), size)
    if (Math.abs(t.bridge(s)) < 6) dummy.scale.setScalar(0)
    dummy.updateMatrix()
    stones.setMatrixAt(j, dummy.matrix)
    const tint = 0.17 + r() * 0.44
    stones.setColorAt(j, stoneTint.setRGB(tint, tint, tint))
    if (j % 9 === 0) {
      place(s, side * (0.68 + 0.32 * r()))
      dummy.rotation.set(r() * 0.36 - 0.18, r() * 6, r() * 0.32 - 0.16)
      dummy.scale.setScalar(0.23 + r() ** 2 * (1.28 + cluster))
      if (Math.abs(t.bridge(s)) < 6) dummy.scale.setScalar(0)
      dummy.updateMatrix()
      grass.setMatrixAt(j / 9, dummy.matrix)
    }
    if (j % 64 === 63) yield
  }
  // Batch bounds also let the small shadow frustum reject an entire strip.
  for (const batch of [stones, grass]) {
    batch.computeBoundingSphere()
    batch.boundingSphere.radius += 2 // animated blades and wide-lens margin
  }
  stones.instanceColor.needsUpdate = true
  stones.instanceMatrix.needsUpdate = grass.instanceMatrix.needsUpdate = true
}
export function ridge(scene, t, mat, shadowShape) {
  const assets = debris(t.i === 1, mat.uniforms.season.value)
  // PBR direct lighting is already shadowed. Attenuate the bright studio
  // environment on shaded gravel, using the same mask as the trail.
  const season = mat.uniforms.season.value
  assets[1][1].color.setHex([0x70bf4a, 0xd4bc7a, 0xd08139, 0xe8f3ff][season])
  {
    assets[1][1].onBeforeCompile = (shader) => {
      shader.uniforms.gust = mat.uniforms.gust
      shader.uniforms.seconds = mat.uniforms.seconds
      shader.vertexShader =
        'uniform float gust,seconds;\n' +
        shader.vertexShader.replace(
          '#include <begin_vertex>',
          `
        #include <begin_vertex>
        transformed.x+=position.y*position.y*(2.6*gust+.55*sin(seconds*4.+instanceMatrix[3].z*.81)+.26*sin(seconds*7.+instanceMatrix[3].x));`,
        )
    }
  }
  const rock = assets[0][1]
  if (season === 3) rock.color.setHex(0xc3cfdb)
  rock.envMapIntensity = mat.uniforms.night.value ? 0.035 : 0.24
  rock.onBeforeCompile = (shader) => {
    for (const key of ['sun', 'riderPos', 'riderAxis', 'crankPhase', 'brakePitch'])
      shader.uniforms[key] = mat.uniforms[key]
    shader.vertexShader =
      'varying vec3 gravelWorld;\n' +
      shader.vertexShader.replace(
        '#include <project_vertex>',
        `
      gravelWorld=(modelMatrix*instanceMatrix*vec4(transformed,1.)).xyz;
      #include <project_vertex>`,
      )
    shader.fragmentShader =
      'varying vec3 gravelWorld; uniform vec3 sun;\n' +
      shadowShape +
      shader.fragmentShader.replace(
        '#include <opaque_fragment>',
        `
      outgoingLight*=vec3(.67,.53,.43);
      #if defined(USE_SHADOWMAP) && NUM_DIR_LIGHT_SHADOWS > 0
        DirectionalLightShadow st=directionalLightShadows[0];
        float lit=getShadow(directionalShadowMap[0],st.shadowMapSize,st.shadowIntensity,st.shadowBias,st.shadowRadius,vDirectionalShadowCoord[0]);
        outgoingLight*=mix(vec3(.105,.14,.19),vec3(1.),lit);
      #else
        outgoingLight*=mix(vec3(.29,.34,.42),vec3(1.),riderShadow(gravelWorld));
      #endif
      #include <opaque_fragment>`,
      )
  }
  let bands = [],
    quality = -1,
    base
  function reset(q) {
    for (const band of bands)
      for (const slot of [...band.live, band.next]) {
        scene.remove(slot.group)
        slot.g.dispose()
        for (const m of slot.group.children) if (m.isInstancedMesh) m.dispose()
      }
    quality = q
    const layout =
      q === 0
        ? [
            [-9, 8, 8, 0],
            [-1, 3, 40, 86],
            [2, 6, 12, 0],
          ]
        : [
            [-9, 8, 16, 0],
            [-1, 3, q === 1 ? 88 : 144, q === 1 ? 390 : 660],
            [2, 3, 48, 0],
            [5, 9, 16, 0],
          ]
    bands = layout.map(([first, count, rows, amount]) => {
      function make() {
        const slot = createSlot(rows, amount, assets, mat)
        scene.add(slot.group)
        return slot
      }
      return { first, live: Array.from({ length: count }, make), next: make() }
    })
    base = undefined
  }
  function show(slot) {
    slot.group.visible = slot.id * span < t.end + 272
  }
  function complete(work) {
    while (!work.next().done) {}
  }
  // Sample the actual triangles under the wheels, including coarse LODs.
  // The two rows have different centre positions and widths.
  function roadHeight(x, s) {
    const id = Math.floor(s / span)
    const slot = bands[1].live[id - base + 1]
    if (!slot) return -Infinity
    if (abs(t.bridge(s)) <= 5.94) return t.y(s) + 0.0035
    const { rows, cols, g } = slot
    const p = g.attributes.position
    const row = ((s - id * span) * rows) / span
    const j = Math.min(rows - 1, Math.floor(row)),
      z = row - j
    const left = j * cols + (cols - 1) / 2 - half
    // Off the crown, follow the shoulder triangles instead of clamping to the lip.
    const right = left + 2 * half
    if (x < p.getX(left) * (1 - z) + p.getX(left + cols) * z ||
        x > p.getX(right) * (1 - z) + p.getX(right + cols) * z) return shellHeight(x, s)
    // Locate the interval on a nonuniform cross-section before solving the triangle.
    let i = left,
      hi = left + 2 * half
    while (hi - i > 1) {
      const mid = (i + hi) >> 1
      if (p.getX(mid) * (1 - z) + p.getX(mid + cols) * z <= x) i = mid
      else hi = mid
    }
    const a = p.getX(i),
      b = p.getX(i + cols)
    const dx = p.getX(i + 1) - a,
      dz = p.getX(i + cols + 1) - b
    const u = clamp(x - a - (b - a) * z, 0, dx * (1 - z) + dz * z)
    if (u <= dx * (1 - z))
      return p.getY(i) * (1 - z) + p.getY(i + cols) * z + (u / dx) * (p.getY(i + 1) - p.getY(i))
    return (
      p.getY(i + 1) * (1 - z) +
      p.getY(i + cols) * z +
      ((u - dx * (1 - z)) / dz) * (p.getY(i + cols + 1) - p.getY(i + cols))
    )
  }
  // A fall can pass the scored position by tens of metres. Intersect the
  // actual streamed triangle strip at the camera's s, including overhangs
  // and the extra canyon triangles. Also used for off-trail wheel contact.
  function shellHeight(x, s) {
    const id = Math.floor(s / span)
    let slot
    for (const band of bands) {
      slot = band.live[id - base - band.first]
      if (slot) break
    }
    if (!slot || !slot.group.visible) return -Infinity
    const { rows, cols, g, canyonAt } = slot
    const row = (s - id * span) * rows / span
    const j = Math.min(rows - 1, Math.floor(row))
    const u = row - j
    const p = g.attributes.position.array
    const index = g.index.array
    let top = abs(t.bridge(s)) <= 5.94 && abs(x - t.x(s)) <= 0.92 ? t.y(s) + 0.004 : -Infinity
    // Each quad is split along B-C. At this s the two intersected
    // segments run from A-C to B-C, then from B-C to B-D.
    function strip(start, count) {
      for (let i = start; i < start + count * 6; i += 6) {
        const a = 3 * index[i], b = 3 * index[i+1], c = 3 * index[i+2], d = 3 * index[i+4]
        if (a === b) continue
        const mid = p[b] + (p[c] - p[b]) * u
        const left = p[a] + (p[c] - p[a]) * u
        const right = p[b] + (p[d] - p[b]) * u
        if (x < Math.min(left, mid, right) || x > Math.max(left, mid, right)) continue
        const y = p[b+1] + (p[c+1] - p[b+1]) * u
        if (mid !== left && (x-left)*(x-mid) <= 0) {
          const l = p[a+1] + (p[c+1] - p[a+1]) * u
          top = Math.max(top, l + (y-l)*(x-left)/(mid-left))
        }
        if (mid !== right && (x-mid)*(x-right) <= 0) {
          const h = p[b+1] + (p[d+1] - p[b+1]) * u
          top = Math.max(top, y + (h-y)*(x-mid)/(right-mid))
        }
      }
    }
    strip(j * (cols - 1) * 6, cols - 1)
    if (canyonAt[j]) strip(canyonAt[j], steps * 2)
    return top
  }
  roadHeight.shell = shellHeight
  return function update(s, q) {
    if (q !== quality) reset(q)
    const id = Math.floor(s / span)
    if (base !== id) {
      for (const b of bands) {
        if (id === base + 1) {
          if (b.job) complete(b.job)
          const old = b.live.shift()
          old.group.visible = false
          b.live.push(b.next)
          show(b.next)
          b.next = old
        } else {
          b.live.forEach((slot, j) => {
            complete(fill(slot, t, id + b.first + j))
            show(slot)
          })
        }
        b.job = fill(b.next, t, id + b.first + b.live.length)
      }
      base = id
    }
    // Keep the entire cliff visible during falls. Distant gravel groups
    // outside the visible/shadow footprint need neither render pass.
    for (const band of bands)
      for (const slot of band.live) {
        const start = slot.id * span
        const near = start < s + 42 && start + span > s - 18
        for (const mesh of slot.group.children) {
          if (mesh.isInstancedMesh) mesh.visible = near
          mesh.castShadow = slot.amount > 0 && near
        }
      }
    // Prepare spare buffers well before the next crossing, bounded work on each frame.
    for (const b of bands)
      if (b.job) {
        for (let n = 0; n < 3; n++)
          if (b.job.next().done) {
            b.job = null
            break
          }
      }
    return roadHeight
  }
}
