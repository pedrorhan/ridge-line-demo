import * as T from 'three'

// Bake fixed parts in parent coordinates. Moving parts stay in their own groups.
export function batch(group) {
  const batches = new Map()
  for (const part of [...group.children]) {
    if (!part.isMesh || part.isInstancedMesh || part.material.map) continue
    part.updateMatrix()
    const { geometry: g, material: m } = part
    if (!batches.has(m)) batches.set(m, { p: [], n: [], uv: [], idx: [] })
    const { p, n, uv, idx } = batches.get(m),
      start = p.length / 3
    const transform = new T.Matrix3().getNormalMatrix(part.matrix),
      v = new T.Vector3()
    for (let j = 0; j < g.attributes.position.count; j++) {
      v.fromBufferAttribute(g.attributes.position, j).applyMatrix4(part.matrix)
      p.push(v.x, v.y, v.z)
      v.fromBufferAttribute(g.attributes.normal, j).applyNormalMatrix(transform)
      n.push(v.x, v.y, v.z)
      uv.push(g.attributes.uv.getX(j), g.attributes.uv.getY(j))
    }
    if (g.index) for (const i of g.index.array) idx.push(start + i)
    else for (let j = 0; j < g.attributes.position.count; j++) idx.push(start + j)
    group.remove(part)
  }
  for (const [m, { p, n, uv, idx }] of batches) {
    const g = new T.BufferGeometry()
    g.setAttribute('position', new T.Float32BufferAttribute(p, 3))
    g.setAttribute('normal', new T.Float32BufferAttribute(n, 3))
    g.setAttribute('uv', new T.Float32BufferAttribute(uv, 2))
    g.setIndex(idx)
    group.add(new T.Mesh(g, m))
  }
}
