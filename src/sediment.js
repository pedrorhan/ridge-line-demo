import * as T from 'three'
import { random } from './trail.js'
import { screeField, screeSize } from './scree.js'

let flakes
export function scree() {
  if (flakes) return flakes
  flakes = new T.DataTexture(screeField(),screeSize,screeSize)
  flakes.wrapS = flakes.wrapT = T.RepeatWrapping
  flakes.generateMipmaps = true
  flakes.magFilter = T.LinearFilter
  flakes.minFilter = T.LinearMipmapLinearFilter
  flakes.anisotropy = 4
  flakes.needsUpdate = true
  return flakes
}

// Tileable clay cells and fractured gravel. Store height, cavity, chips and
// material variation separately so their shadows move with the sun.
let field
export function sediment() {
  if (field) return field
  const size = 512,
    data = new Uint8Array(size * size * 4),
    rng = random(328),
    sites = Float32Array.from({ length: 128 * 128 * 3 }, rng)
  function cell(x, y, count) {
    const i = Math.floor(x),
      j = Math.floor(y)
    let near = 8,
      far = 8,
      chip = 0
    for (let v = j - 1; v <= j + 1; v++)
      for (let u = i - 1; u <= i + 1; u++) {
        const k = ((u & (count - 1)) + (v & (count - 1)) * 128) * 3
        const dx = x - u - 0.08 - 0.84 * sites[k],
          dy = y - v - 0.08 - 0.84 * sites[k + 1]
        const d = dx * dx + dy * dy
        if (d < near) {
          far = near
          near = d
          chip = sites[k + 2]
        } else if (d < far) far = d
      }
    return [Math.sqrt(far) - Math.sqrt(near), Math.sqrt(near), chip]
  }
  for (let j = 0; j < size; j++)
    for (let i = 0; i < size; i++) {
      const x = i / size,
        y = j / size,
        k = (i + j * size) * 4
      const [edge, , tint] = cell(
        x * 8 + 0.051 * Math.sin(y * 107 + x * 25.13) + rng() * 0.019,
        y * 8 + 0.046 * Math.cos(x * 125.664 + y * 12.566) + rng() * 0.018,
        8,
      )
      const [split, dist, seed] = cell(x * 64, y * 64, 64)
      const crack = Math.max(0, 1 - edge * 22) ** 2
      const chip = Math.max(0, Math.min(1, split * 6, (0.47 - dist) * 7)) * seed ** 3
      data[k] = 75 + 27 * tint + 107 * chip + 46 * rng() - 65 * crack
      data[k + 1] = crack * 255
      data[k + 2] = chip * 255
      data[k + 3] = 255 * tint
    }
  field = new T.DataTexture(data, size, size)
  field.wrapS = field.wrapT = T.RepeatWrapping
  field.generateMipmaps = true
  field.magFilter = T.LinearFilter
  field.minFilter = T.LinearMipmapLinearFilter
  field.anisotropy = 4
  field.needsUpdate = true
  return field
}
