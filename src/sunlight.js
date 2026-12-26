// Trilinear sample of the repeating 64³ cloud field, matching texture coordinates
// at level zero. Only the ray towards the sun is sampled on the CPU.
function sample(data, x, y, z) {
  x -= .5
  y -= .5
  z -= .5
  const i = Math.floor(x), j = Math.floor(y), k = Math.floor(z)
  const u = x - i, v = y - j, w = z - k
  let sum = 0
  for (let a = 0; a < 2; a++) {
    for (let b = 0; b < 2; b++) {
      const row = (((k+a)&63) << 12) + (((j+b)&63) << 6)
      sum += (a ? w : 1-w) * (b ? v : 1-v) *
        ((1-u) * data[row+(i&63)] + u * data[row+((i+1)&63)])
    }
  }
  return sum / 255
}

function smooth(x) {
  x = Math.max(0, Math.min(1,x))
  return x*x*(3-2*x)
}

export function sunlight(data, sun, season, storm, seconds, quality) {
  const front = season === 2 && storm > 0 ?
    smooth((1.7*storm - .49 + .67*sun.x + .18*sun.z - .22*sun.y) / .99) : 0
  const threshold = season === 3 ? .452-.072*storm : season === 0 ? .48 : .505-.185*front
  const count = quality === 2 ? 7 : quality === 1 ? 4 : 2
  let density = 0
  for (let i = 0; i < count; i++) {
    const t = (i+.5) / count
    const x = sun.x*(7+2.7*t) + 3 + seconds*.027
    const y = sun.y*(10+2.7*t) + sun.x*17 + seconds*.001
    const z = sun.z*(7+2.7*t) + 15 + seconds*.009
    const body = .53*sample(data,x,y,z) + .28*sample(data,x*2.12,y*2.12,z*2.12)
      + .13*sample(data,x*4.23,y*4.23,z*4.23) + .06*sample(data,x*9.3,y*9.3,z*9.3)
    density += Math.max(0,body-threshold-.13*Math.abs(2*t-1))
  }
  return Math.exp(-29*density/count) * (1-.72*front)
}

// Quantize across the light plane only. Keep the direction and depth intact.
export function positionSun(light, sun, right, up, x, y, z) {
  const target = light.target.position.set(x,y,z)
  const step = (light.shadow.camera.right-light.shadow.camera.left) / light.shadow.mapSize.x
  const u = target.dot(right), v = target.dot(up)
  target.addScaledVector(right, Math.round(u/step)*step-u)
  target.addScaledVector(up, Math.round(v/step)*step-v)
  light.position.copy(target).addScaledVector(sun,40)
}
