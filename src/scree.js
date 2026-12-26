import { random } from './trail.js'

// Four metres across. Wrap every footprint, including the recessed contact rim.
// RGBA stores raised facets, occlusion, coverage and mineral tone respectively.
export const screeSize = 512
export function screeField() {
  const size = screeSize, field = new Uint8Array(size * size * 4)
  const rng = random(73183)
  for (let i=3; i<field.length; i+=4) field[i] = 128
  // Scatter fines first, then embed larger flakes across the smaller grains.
  for (const [count,min,span] of [[3200,1.2,2.3],[980,3.5,4.5],[180,8,6]]) {
    for (let i=0; i<count; i++) {
      const x = rng()*size, y = rng()*size, angle = Math.PI*rng()
      const dx = Math.cos(angle), dy = Math.sin(angle)
      const a = min + span*rng()**2, b = a*(.38+.56*rng())
      const cut = .3*rng(), slope = .46*(rng()-.5), tint = .12+.82*rng()
      const reach = Math.ceil(a*1.4+2)
      for (let j=Math.floor(y)-reach; j<=y+reach; j++) {
        for (let k=Math.floor(x)-reach; k<=x+reach; k++) {
          const u = ((k-x)*dx+(j-y)*dy)/a, v = ((j-y)*dx-(k-x)*dy)/b
          const edge = Math.max(Math.abs(u+.14*v),Math.abs(v-.08*u),
            .73*Math.abs(u+v)+cut, .79*Math.abs(u-v)-cut*.4)
          const d = (1-edge)*b
          if (d < -1.6) continue
          const p = 4*((k & (size-1))+(j & (size-1))*size)
          const fill = Math.min(1,Math.max(0,d+.5))
          const shade = Math.max(0,1-Math.abs(d+.32)*.78)
          const h = Math.min(1,(.75+slope*u-.17*Math.abs(v+.33*u))*(a*.077+.18))
          const height = Math.round(255*h*fill)
          if (height > field[p]) {
            field[p] = height
            field[p+2] = Math.round(fill*255)
            field[p+3] = Math.round(128+(255*tint-128)*fill)
          }
          field[p+1] = Math.max(field[p+1],Math.round(255*shade))
        }
      }
    }
  }
  for (let i=0; i<field.length; i+=4) field[i+1] *= 1-field[i+2]/255
  return field
}
