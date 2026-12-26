import { horizon, slopes } from './climate.js'
import { biome } from './biome.js'
import * as T from 'three'
import { random } from './trail.js'

// A single indexed mesh for all eroded stacks. The spires are scenic additions.
function stacks(scene, t, ground, uniforms) {
  const rng = random(700 + t.i),
    positions = [],
    colours = [],
    triangles = []
  const fairy = t.i === 8,
    alpine = t.i === 11
  const profile = biome(t.i)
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
          [0.72, 0.69],
          [0.87, 0.48],
          [1, 0],
        ]
    const taper = Array.from({ length: sides }, () => 0.72 + 0.46 * rng())
    const tilt = (rng() - 0.5) * 0.22
    const base = positions.length / 3
    for (let row = 0; row < rings.length; row++) {
      const [level, radius] = rings[row]
      for (let i = 0; i < sides; i++) {
        const angle = (i * Math.PI * 2) / sides
        const shoulder = Math.sin(3*angle+x*.04)+.45*Math.cos(5*angle+z*.032)
        const tooth = Math.max(0,level-.45)*shoulder
        const rad = radius * r * (taper[i] + .12*rng() + (fairy ? 0 : .49*tooth))
        const noise = rng()
        const rise = fairy ? .046*noise : row===6 ? 0 : .058*noise+.14*tooth
        positions.push(
          x + rad * Math.cos(angle) + tilt * r * level,
          y + h * (level + rise),
          z + rad * Math.sin(angle) * 0.84,
        )
        colour.setHex(
          fairy ? (row >= 4 ? 0x805344 : 0xf2c79c) : profile.stone,
        )
        colour.multiplyScalar((0.57 + 0.42 * rng()) * (row === 3 ? 0.76 : 1))
        colours.push(colour.r, colour.g, colour.b)
        if (row) {
          const k = base + row * sides + i,
            next = base + row * sides + ((i + 1) % sides)
          if (fairy || row<6) triangles.push(k - sides, k, next)
          triangles.push(next, next - sides, k - sides)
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
  // The same illumination, bed axis and airborne haze as the surrounding DEM.
  const wall = new T.ShaderMaterial({
    uniforms, vertexColors:true,
    vertexShader: `
      varying vec3 vRock, pigment;
      void main(){
        vRock=position;
        pigment=sqrt(color);
        gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);
      }`,
    fragmentShader: `
      varying vec3 vRock,pigment;
      uniform sampler2D grain;
      uniform int region,season;
      uniform vec3 sun,haze;
      uniform bool night,morning,sunset;
      uniform float storm,flash,snowpack;
      ${horizon}
      ${slopes}
      void main(){
        vec3 n=normalize(cross(dFdx(vRock),dFdy(vRock)));
        vec2 q=vRock.xz+vRock.y*vec2(.46,-.35);
        float broad=texture2D(grain,q*.00019).r;
        float grainValue=texture2D(grain,q*.0018).r;
        float shear=dot(vRock.xz,vec2(.023,.037))+.86*broad+.21*grainValue;
        float joint=(1.-smoothstep(.01,.105,abs(fract(shear)-.5)))*(1.-smoothstep(.05,.4,fwidth(shear)));
        vec3 c=escarpment(vRock,n,pigment,broad,grainValue);
        c*=.78+.29*broad+.17*grainValue-.24*joint;
        if(season==3){
          float deposit=smoothstep(.12,.65,n.y+.36*(broad-.5)+.24*(grainValue-.5)+.2*(snowpack-.5));
          c=mix(c,vec3(.83,.89,.97),deposit);
        }else if(season==2)c*=1.-.19*storm;
        c*=.49+.65*max(0.,dot(n,sun))*daylight();
        if(morning||sunset)c*=sunset?vec3(1.14,.787,.64):vec3(1.04,.913,.827);
        if(night)c*=vec3(.147,.212,.344);
        vec3 ray=vRock-cameraPosition;
        float fog=1.-exp(-length(ray)*(.000119+.00014*storm));
        gl_FragColor=vec4(mix(c,horizonLight(normalize(ray)),fog)+flash,1.);
      }`,
  })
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
  if ([6, 8, 9, 11].includes(t.i)) stacks(scene, t, ground, uniforms)
  if (t.i === 8 && !uniforms.night.value) return balloons(scene)
}
