import { horizon, slopes } from './climate.js'
import * as T from 'three'
import { random, clamp } from './trail.js'
import encoded from './babadag-data.js'

// Native east/south grid. Rotate about the summit into the rider's frame.
const width = 832,
  height = 640,
  summit = 1958
const west = 0.735,
  north = Math.sqrt(1 - west * west)
let heights
function geography(t) {
  if (!heights) {
    const bytes = atob(encoded)
    heights = new Uint16Array(width * height)
    for (let i = 0; i < heights.length; i++)
      heights[i] = bytes.charCodeAt(i * 2) + 256 * bytes.charCodeAt(i * 2 + 1)
  }
  // The coast stays at native resolution even when the triangle grid thins out.
  const pixels = new Uint8Array(heights.length * 4)
  const offsets = [-1, 1, -width, width, width + 1, width - 1, -width + 1, -width - 1]
  for (let i = 0; i < heights.length; i++) {
    const h = heights[i]
    pixels[4 * i] = h ? 255 : 0
    if (h) continue
    for (let d = 1; d <= 12; d++) {
      for (const delta of offsets) {
        if (heights[i + d * delta]) {
          pixels[4 * i + 1] = Math.round((255 * (13 - d)) / 12)
          break
        }
      }
      if (pixels[4 * i + 1]) break
    }
  }
  const map = new T.DataTexture(pixels, width, height)
  map.magFilter = map.minFilter = T.LinearFilter
  map.needsUpdate = true
  const sample = new T.Vector3()
  function point(i, j) {
    const e = (i - 649) * 24.88,
      south = (j - 430) * 30.83
    const x = north * e - west * south,
      z = west * e + north * south
    let y = heights[j * width + i] - summit
    // Cut a socket for the detailed collision ridge, feathered into the DSM.
    const s = clamp(-z, 0, t.end)
    const distance = Math.hypot(x, s + z)
    if (distance < 285) {
      const blend = T.MathUtils.smoothstep(distance, 85, 285)
      y = T.MathUtils.lerp(t.y(s) - 55 - distance * 0.76, y, blend)
    }
    return sample.set(x, y, z)
  }
  return { map, point }
}

const fragmentShader = `
uniform sampler2D shore, grain;
uniform vec3 sun, haze;
uniform bool night, morning, sunset;
uniform float seconds, storm, flash;
uniform int season,region;
${horizon}
${slopes}
varying vec3 p,norm;
varying vec2 coord;
float noiseAt(vec2 a){return texture2D(grain,a/256.).r;}
void main(){
  vec2 mask=texture2D(shore,coord).rg;
  float dist=distance(cameraPosition,p);
  float h=p.y+1958.;
  float m=noiseAt(p.xz*.013)*.6+noiseAt(p.xz*.049)*.4;
  vec3 n=normalize(norm);
  float light=.51+.57*max(0.,dot(n,sun))*daylight();
  float rock=smoothstep(.29,.56,1.-n.y+.35*m);
  float alpine=smoothstep(1310.,1840.,h+380.*(m-.5));
  vec3 pine=mix(vec3(.055,.18,.153),vec3(.34,.44,.226),m);
  float grove=noiseAt(p.xz*.0037);
  if(season==0)pine=mix(pine,vec3(.34,.57,.154),.45*grove);
  if(season==2)pine=mix(pine,vec3(.72,.382,.098),smoothstep(.34,.8,grove)*.82);
  vec3 cliff=escarpment(p,n,vec3(.69,.655,.57)*(.78+.4*m),grove,m);
  vec3 c=mix(pine,cliff,max(rock,alpine));
  c=seasonalSlope(c,n,h,335.,grove,m);
  if(season==3)c*=.94+.08*m;
  c=mix(vec3(.96,.855,.65),c,smoothstep(2.,18.,h));
  c*=light;
  float ripple=noiseAt(p.xz*vec2(.02,.16)+seconds*.24);
  vec3 sea=mix(vec3(.017,.222,.412),vec3(.044,.84,.803),pow(mask.g,1.65));
  sea+=.047*(ripple-.5)+.025*(m-.5);
  sea+=vec3(.45,.39,.27)*smoothstep(.88,1.,mask.g)*ripple;
  if(season==2)sea=mix(sea,vec3(.105,.247,.337),.44*storm);
  if(season==3)sea*=vec3(.91,.91,1.);
  c=mix(sea,c,smoothstep(.39,.55,mask.r));
  vec3 ray=normalize(p-cameraPosition);
  vec3 air=horizonLight(ray);
  if(morning||sunset)c*=vec3(1.,.83,.73);
  if(night){c*=vec3(.13,.21,.32);}
  float fog=1.-exp(-dist*(.000036+.000044*storm));
  vec2 margin=min(coord,1.-coord)*vec2(20700.,19730.);
  float edge=1.-smoothstep(60.,2400.,min(margin.x,margin.y));
  float fade=max(edge,smoothstep(9800.,16400.,dist));
  gl_FragColor=vec4(mix(c,air,mix(fog,1.,fade))+flash,1.);
}`

function terrain(point, quality, trees) {
  const rng = random(1409)
  // Keep summit cells dense on all tiers.
  function axis(length, center) {
    const values = []
    for (let i = 0; i < length - 1;) {
      values.push(i)
      i += Math.abs(i - center) < 80 ? 1 : [5, 3, 2][quality]
    }
    return [...values, length - 1]
  }
  const cols = axis(width, 625),
    rows = axis(height, 410)
  // Allocate the final GPU arrays once. Avoid growing and copying million-entry
  // JS arrays on every scene change, especially on the dense coastal grid.
  const count = cols.length * rows.length
  const positions = new Float32Array(count * 3)
  const uv = new Float32Array(count * 2)
  const IndexArray = count > 65535 ? Uint32Array : Uint16Array
  const indices = new IndexArray(6 * (cols.length - 1) * (rows.length - 1))
  let vertex = 0,
    offset = 0
  for (const j of rows)
    for (const i of cols) {
      const k = vertex++,
        a = k - cols.length
      const { x, y, z } = point(i, j)
      positions[3 * k] = x
      positions[3 * k + 1] = y
      positions[3 * k + 2] = z
      uv[2 * k] = (i + 0.5) / width
      uv[2 * k + 1] = (j + 0.5) / height
      if (!i || !j) continue
      indices[offset++] = a - 1
      indices[offset++] = k - 1
      indices[offset++] = a
      indices[offset++] = a
      indices[offset++] = k - 1
      indices[offset++] = k
      if (Math.abs(x) > 1600 || Math.abs(x) < 125 || z > 400 || z < -3000 || y > -235 || y < -1700) continue
      // Distribute conifers directly on the two indexed faces.
      const density = 1 + Math.floor(4 * rng())
      for (let b = 0; b < density; b++) {
        let u = rng(),
          v = rng()
        const base = u + v > 1 ? a - 1 : k
        if (base === k) {
          u = 1 - u
          v = 1 - v
        }
        const pos = [0, 1, 2].map(
          (d) =>
            (1 - u - v) * positions[3 * base + d] + u * positions[3 * a + d] + v * positions[3 * (k - 1) + d],
        )
        const h = 5 + 10 * rng(), tint = rng()
        const margin = Math.min(1600 - Math.abs(pos[0]), 400 - pos[2], pos[2] + 3000,
          -235 - pos[1], pos[1] + 1700)
        if (margin > 0 && h < 5 + 10 * T.MathUtils.smoothstep(margin, 0, 310))
          trees.push([...pos, h, tint])
      }
    }
  const g = new T.BufferGeometry()
  g.setAttribute('position', new T.BufferAttribute(positions, 3))
  g.setAttribute('uv', new T.BufferAttribute(uv, 2))
  g.setIndex(new T.BufferAttribute(indices, 1))
  g.computeVertexNormals()
  return g
}

export function forest(trees, q, season) {
  const count = Math.floor(trees.length * [0.27, 0.6, 1][q])
  // Irregular skirts share one mesh. The two overlapping tiers rotate
  // independently so neighbouring crowns do not repeat the same outline.
  const sides = q ? 8 : 5
  const verts = [0,.5,0, 0,-.5,0], colors = [1.15,1.15,1.08, .36,.41,.4], indices = []
  for (let j=0; j<sides; j++) {
    const a=j*Math.PI*2/sides, r=.87+.13*Math.cos(j*2.71)
    verts.push(Math.sin(a)*r, -.27+.11*Math.sin(j*4.3), Math.cos(a)*r)
    const c=.72+.18*Math.sin(j*1.82)
    colors.push(c,c+.045,c)
    const k=2+j, next=2+(j+1)%sides
    indices.push(0,k,next, 1,next,k)
  }
  const shape = new T.BufferGeometry()
  shape.setAttribute('position',new T.Float32BufferAttribute(verts,3))
  shape.setAttribute('color',new T.Float32BufferAttribute(colors,3))
  shape.setIndex(indices)
  shape.computeVertexNormals()
  const mesh = new T.InstancedMesh(shape, new T.MeshLambertMaterial({vertexColors:true}), count * 2)
  const matrix = new T.Matrix4(), scale = new T.Vector3(),
    color = new T.Color()
  for (let i = 0; i < count; i++) {
    const [x, y, z, h, tint] = trees[Math.floor((i * trees.length) / count)]
    for (let layer = 0; layer < 2; layer++) {
      const radius = h * (layer ? .23 : .33) * (.82+.38*tint)
      matrix.makeRotationY(6.28*tint+layer*1.74)
      matrix.scale(scale.set(radius, h * (layer ? .68 : .94), radius*.9))
      matrix.setPosition(x, y + h * (layer ? 0.67 : 0.21), z)
      mesh.setMatrixAt(i * 2 + layer, matrix)
      const top = season === 0 ? 0x71a843 : season === 2 ? (tint > .51 ? 0xc07829 : 0x786036) :
        season === 3 ? 0xe3edf6 : 0x42714a
      color.setHex(layer ? top : season === 3 ? 0x697f86 : season === 2 ? 0x493b23 : 0x1b4537)
      mesh.setColorAt(i * 2 + layer, color.multiplyScalar(0.56 + 0.6 * tint))
    }
  }
  return mesh
}

export function babadag(scene, t, uniforms) {
  const { map, point } = geography(t)
  const material = new T.ShaderMaterial({
    uniforms: { ...uniforms, shore: { value: map } },
    vertexShader: `
      varying vec3 p,norm;
      varying vec2 coord;
      void main(){
        p=position;norm=normal;coord=uv;
        gl_Position=projectionMatrix*viewMatrix*vec4(p,1.);
      }`,
    fragmentShader,
  })
  material.addEventListener('dispose', () => map.dispose())
  let lod, ground, pines
  return (quality) => {
    if (lod === quality) return
    lod = quality
    if (ground) {
      scene.remove(ground, pines)
      ground.geometry.dispose()
      pines.geometry.dispose()
      pines.material.dispose()
      pines.dispose()
    }
    const trees = []
    ground = new T.Mesh(terrain(point, quality, trees), material)
    pines = forest(trees, quality, t.season)
    scene.add(ground, pines)
  }
}
