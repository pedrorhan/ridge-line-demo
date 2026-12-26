import { drift, windSpeed } from './wind.js'
import { precipitation } from './storm.js'
import * as T from 'three'
import { random } from './trail.js'

// World-space precipitation recycles inside a box surrounding the rider.
export function weather(world, season, night, lamp) {
  if (season === 2) {
    const rain = rainfall(world, night, lamp),
      leaves = windblown(world, season, night)
    return (r, y, q) => {
      rain(r, q)
      leaves(r, y, q)
    }
  }
  if (season !== 3) return windblown(world, season, night)
  const rng = random(9681),
    count = 1180
  const positions = new T.BufferAttribute(new Float32Array(count * 3), 3)
  const seeds = Float32Array.from({ length: count * 3 }, () => rng())
  const geometry = new T.BufferGeometry()
  geometry.setAttribute('position', positions)
  geometry.setAttribute('flakeSeed', new T.BufferAttribute(seeds,3))
  const mat = new T.PointsMaterial({
    color: 0xe4efff,
    size: 0.029,
    transparent: true,
    depthWrite: false,
    opacity: night ? 0.38 : 0.61,
  })
  mat.onBeforeCompile = (shader) => {
    shader.vertexShader = 'attribute vec3 flakeSeed;\n' + shader.vertexShader.replace(
      '#include <logdepthbuf_vertex>',
      'gl_PointSize *= .65 + .88 * flakeSeed.z;\n#include <logdepthbuf_vertex>',
    )
    shader.fragmentShader = shader.fragmentShader.replace(
      '#include <opaque_fragment>',
      `
      diffuseColor.a*=1.-smoothstep(.18,.5,length(gl_PointCoord-.5));
      #include <opaque_fragment>`,
    )
  }
  const flakes = new T.Points(geometry, mat)
  flakes.frustumCulled = false
  world.add(flakes)
  const wrap = (x, n) => x - n * Math.floor(x / n)
  return (r, y, q) => {
    const travel = drift(r,season)

    geometry.setDrawRange(0, Math.floor(count * (0.17 + 0.83 * r.intensity) * [0.21, 0.58, 1][q]))
    const t = r.time + r.fall
    for (let i = 0; i < geometry.drawRange.count; i++) {
      const seed = seeds[i * 3]
      const phase = seed * 12
      const x = seeds[i * 3 + 1] * 16 + travel + Math.sin(phase + t * (1.2+seed)) * .36
      const z = seeds[i * 3 + 2] * 22 + t * 0.28
      positions.setXYZ(
        i,
        r.x + wrap(x - r.x, 16) - 8,
        y + wrap(phase - t * (.81 + .98*seeds[i*3+1]) - y, 10) - 3,
        -r.s - wrap(z - r.s, 22) - 0.9,
      )
    }
    positions.needsUpdate = true
  }
}

// Independent speed and height seeds prevent the drops converging into a sheet.
// Draw soft streaks in one pass, with motion relative to the moving bicycle.
function rainfall(world, night, lamp) {
  const rng = random(2569)
  const count = 4300
  const quad = new T.PlaneGeometry(1, 1)
  const geo = new T.InstancedBufferGeometry()
  geo.index = quad.index
  geo.setAttribute('position', quad.attributes.position)
  const seeds = Float32Array.from({ length: count * 4 }, () => rng())
  geo.setAttribute('seed', new T.InstancedBufferAttribute(seeds, 4))
  const uniforms = {
    time: { value: 0 },
    velocity: { value: new T.Vector3() },
    weatherFlow: { value: new T.Vector3() },
    origin: { value: new T.Vector3() },
    aim: { value: new T.Vector3() },
  }
  const mat = new T.ShaderMaterial({
    uniforms,
    transparent: true,
    depthWrite: false,
    side: T.DoubleSide,
    forceSinglePass: true,
    vertexShader: `
    attribute vec4 seed;
    uniform float time;
    uniform vec3 origin,aim,velocity,weatherFlow;
    varying float visibility;
    varying vec2 streak;
    void main(){
      vec3 box=vec3(24.,18.,26.);
      vec3 wind=vec3(.25*(seed.z-.5),-7.4-3.1*seed.w,.26);
      vec3 delta=mod(seed.xyz*box+wind*time+vec3(weatherFlow.x,0.,0.)-cameraPosition,box)-vec3(12.,8.,24.);
      vec3 p=cameraPosition+delta;
      float d=length(delta);
      float beam=smoothstep(.78,.994,dot(normalize(p-origin),aim));
      float edges=(1.-smoothstep(9.,12.,abs(delta.x)))*(1.-smoothstep(6.,9.,abs(delta.y-1.)));
      visibility=edges*smoothstep(.85,2.8,d)*(1.-smoothstep(9.,23.,d))
        *(.24+.23*seed.w)*${night ? '(.34+.82*beam)' : '.86'};
      visibility*=weatherFlow.z;
      vec3 motion=(wind+vec3(weatherFlow.y,0.,0.)-velocity)*.019;
      vec3 side=normalize(cross(delta,motion)+vec3(.00001));
      p+=motion*position.y+side*position.x*(.005+.0029*d);
      streak=position.xy*2.;
      gl_Position=projectionMatrix*viewMatrix*vec4(p,1.);
    }`,
    fragmentShader: `
    varying float visibility;
    varying vec2 streak;
    void main(){
      float fade=(1.-smoothstep(.0,1.,abs(streak.x)))*(1.-smoothstep(.28,1.,abs(streak.y)));
      gl_FragColor=vec4(.77,.865,.98,visibility*fade);
    }`,
  })
  const drops = new T.Mesh(geo, mat)
  drops.frustumCulled = false
  world.add(drops)
  return (r, q) => {
    const rain = precipitation(r,2)
    drops.visible = rain > 0
    if (!drops.visible) return
    uniforms.time.value = r.time + r.fall + (r.rainDelay || 0)
    uniforms.weatherFlow.value.set(drift(r,2),windSpeed(r,2),Math.min(1,.5+.74*rain))
    const dx = Math.sin(r.heading), ds = Math.cos(r.heading)
    uniforms.velocity.value.set(r.air?.vx ?? r.v*dx + r.side*ds, r.air?.vy ?? r.v*Math.sin(r.terrainPitch),
      -(r.air?.vs ?? r.v*ds - r.side*dx))
    if (lamp) {
      uniforms.origin.value.copy(lamp.position)
      uniforms.aim.value.subVectors(lamp.target.position, lamp.position).normalize()
    }
    geo.instanceCount = Math.ceil([1250, 2670, count][q] * Math.min(1, rain/.85))
  }
}

// World-space clusters of airborne dust or tumbling dry leaves. Shared
// geometry and fixed seeds allow seeking in either direction during replays.
function windblown(world, season, night) {
  const autumn = season === 2
  const count = autumn ? 52 : 72
  const rng = random(8234)
  const geo = new T.InstancedBufferGeometry()
  const quad = new T.PlaneGeometry(1, 1)
  geo.index = quad.index
  geo.setAttribute('position', quad.attributes.position)
  geo.setAttribute('uv', quad.attributes.uv)
  const seeds = Float32Array.from({ length: 4 * count }, () => rng())
  geo.setAttribute('seed', new T.InstancedBufferAttribute(seeds, 4))
  const uniforms = {
    time: { value: 0 },
    strength: { value: 0 },
    level: { value: 0 },
    drift: { value: 0 },
  }
  const mat = new T.ShaderMaterial({
    uniforms,
    transparent: true,
    depthWrite: false,
    side: T.DoubleSide,
    forceSinglePass: true,
    defines: autumn ? { LEAVES: 1 } : {},
    vertexShader: `
      attribute vec4 seed;
      uniform float time,strength,level,drift;
      varying vec2 vUv;
      varying float fade,tint;
      void main(){
        float t=time+seed.w*45.;
        float phase=t*2.2+seed.x*11.;
        vec2 origin=seed.xz*vec2(16.,25.)+vec2(drift+.53*sin(phase),.28*time);
        vec2 offset=mod(origin-cameraPosition.xz,vec2(16.,25.))-vec2(8.,25.);
        float range=length(offset);
        fade=smoothstep(1.5,3.,range)*(1.-smoothstep(14.,24.,range))*(1.-smoothstep(5.,8.,abs(offset.x)));
        vec3 p=vec3(cameraPosition.x+offset.x,level,cameraPosition.z+offset.y);
        vUv=uv*2.-1.;
        tint=seed.w;
        #ifdef LEAVES
          float y=mod(seed.y*6.-time*1.49-level,6.);
          p.y+=y-1.65+.28*sin(phase);
          float a=t*(2.2+seed.w*3.);
          vec2 xy=position.xy*vec2(.078,.145)*(.7+.66*seed.z);
          xy.x*=.16+.84*abs(cos(phase*2.));
          xy=mat2(cos(a),sin(a),-sin(a),cos(a))*xy;
          fade*=smoothstep(.2,1.3,y)*(1.-smoothstep(4.9,6.,y));
          tint+=.15*cos(phase*2.);
        #else
          p.y+=.12+seed.y*1.3+.23*sin(phase*.6)+.086*offset.y;
          float lift=.5+.5*sin(phase*.46);
          vec2 xy=position.xy*vec2(2.8,.69)*(.36+.85*seed.w);
          xy.y+=xy.x*.13*cos(phase*.55);
          fade*=strength*lift*lift*.138*smoothstep(.2,2.1,abs(offset.x));
        #endif
        vec4 mv=viewMatrix*vec4(p,1.);
        mv.xy+=xy;
        gl_Position=projectionMatrix*mv;
      }`,
    fragmentShader: `
      varying vec2 vUv;
      varying float fade,tint;
      void main(){
        vec2 p=vUv;
        #ifdef LEAVES
          p.x+=.21*p.y*p.y;
          float edge=abs(p.x)+p.y*p.y;
          float alpha=1.-smoothstep(.67,.97,edge);
          vec3 c=mix(vec3(.43,.19,.064),vec3(.98,.68,.19),tint);
          c*=.81+.19*smoothstep(-.1,.1,p.x)+.18*(1.-smoothstep(.01,.07,abs(p.x)));
        #else
          float alpha=pow(max(0.,1.-dot(p,p)),3.);
          vec3 c=mix(vec3(.84,.65,.44),vec3(.99,.89,.71),tint);
        #endif
        gl_FragColor=vec4(c*${night ? '.34' : '1.'},fade*alpha);
      }`,
  })
  const mesh = new T.Mesh(geo, mat)
  mesh.frustumCulled = false
  world.add(mesh)
  return (r, y, q) => {
    const time = r.time + r.fall
    const pulse = 0.5 + 0.5 * Math.sin(0.89 * time + 0.7 * Math.sin(time * 0.38))
    const gust = Math.min(1, Math.abs(windSpeed(r,season)) * .6)
    uniforms.strength.value = season === 0 ? 0.12 + 0.88 * gust : 0.08 + 0.92 * gust * (.65+.35*pulse)
    uniforms.time.value = time
    uniforms.drift.value = drift(r,season)
    uniforms.level.value = y
    geo.instanceCount = [14, 32, count][q]
    mesh.visible = !r.fall && (autumn || uniforms.strength.value > 0.11)
  }
}
