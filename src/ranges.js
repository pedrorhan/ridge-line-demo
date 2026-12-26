import { horizon, slopes } from './climate.js'
import * as T from 'three'
import { grids, xs, zs } from './range-data.js'
import { locations } from './locations.js'
import { random, clamp } from './trail.js'
import { forest } from './babadag.js'
import { landmarks } from './landmarks.js'

// Shared geological colours on the local outcrops and the far valley walls.
export const strata = `
vec3 bedding(vec3 p,float noiseValue){
  float h=p.y+.17*p.x-.11*p.z+9.*sin(p.x*.032+p.z*.017)+2.*noiseValue;
  // Filter the continuous phase, including the wrap from chalk into red clay.
  float phase=h*.025+.14*sin(h*.12);
  float width=fwidth(phase);
  float aa=min(.06,.5*width);
  float u=fract(phase);
  vec3 red=vec3(.53,.202,.123);
  vec3 c=mix(red,vec3(.92,.51,.258),smoothstep(.12-aa,.14+aa,u));
  c=mix(c,vec3(.926,.806,.56),smoothstep(.38-aa,.415+aa,u));
  c=mix(c,vec3(.56,.52,.39),smoothstep(.575-aa,.59+aa,u));
  c=mix(c,vec3(.65,.318,.201),smoothstep(.73-aa,.748+aa,u));
  c=mix(c,vec3(.94,.793,.627),smoothstep(.9-aa,.935+aa,u));
  c=mix(c,red,smoothstep(.96-aa,1.,u));
  return mix(c,vec3(.745,.506,.337),smoothstep(.065,.37,width));
}
`
const fragmentShader =
  strata +
  `
uniform sampler2D grain;
uniform vec3 sun,haze;
uniform bool night,morning,sunset;
uniform float seconds,storm,flash,altitude;
uniform int season,region;
${horizon}
${slopes}
varying vec3 p,norm;
varying float wet;
float grainAt(vec2 v){return texture2D(grain,v/256.).r;}
float fbm(vec2 a){return .54*grainAt(a)+.28*grainAt(a*2.13)+.18*grainAt(a*5.09);}
void main(){
  vec3 n=normalize(norm);
  float d=distance(p,cameraPosition);
  float h=p.y+altitude;
  vec2 q=p.xz+p.y*vec2(.48,.66);
  float m=fbm(q*.006);
  float fine=fbm(q*.097);
  float slope=1.-n.y;
  float light=.49+.65*max(0.,dot(n,sun))*daylight();
  float fissure=fbm(vec2(p.x+p.z*.72,p.y*.29)*.074);
  light*=.85+.28*fissure;
  vec3 meadow=mix(vec3(.109,.235,.126),vec3(.602,.655,.29),m);
  vec3 cliff=vec3(.678,.629,.561);
  float line=2100.;
  if(region==5){
    meadow=mix(vec3(.036,.188,.134),vec3(.48,.687,.25),m);
    cliff=vec3(.445,.463,.45);
    line=2770.;
  }else if(region==6){
    line=1920.;
    cliff=mix(vec3(.502,.418,.356),vec3(.93,.874,.767),m);
    cliff*=.84+.28*fbm(vec2(q.x*.058,p.y*.022)+fine);
  }else if(region==7){
    line=2580.;
    meadow=mix(vec3(.236,.295,.174),vec3(.715,.617,.346),m);
    cliff=vec3(.446,.327,.28);
  }else if(region==8){
    meadow=mix(vec3(.465,.427,.217),vec3(.927,.733,.508),m);
    cliff=mix(vec3(.846,.484,.394),vec3(.98,.847,.67),smoothstep(.31,.63,m));
    line=1140.;
  }else if(region==9){
    meadow=mix(vec3(.044,.123,.087),vec3(.346,.476,.208),m);
    cliff=mix(vec3(.235,.259,.251),vec3(.624,.596,.497),m);
    cliff*=.64+.57*fissure;
    line=2360.;
  }else if(region==10){
    line=585.;
    meadow=mix(vec3(.364,.395,.211),vec3(.948,.723,.43),m);
    cliff=bedding(p,fine);
  }else{
    line=2570.;
    meadow=mix(vec3(.094,.281,.194),vec3(.645,.76,.34),m);
    cliff=mix(vec3(.58,.507,.466),vec3(.975,.895,.793),m);
    cliff*=.94+.14*grainAt(vec2((p.x+p.z)*.046,p.y*.009));
  }
  if(season==2)meadow=mix(meadow,vec3(.8,.42,.117),.22+.51*m);
  if(season==0)meadow=mix(meadow,vec3(.39,.61,.17),.27+.25*m);
  float stone=max(smoothstep(.09,.36,slope+.23*(m-.5)),smoothstep(line-180.,line+170.,h+160.*(m-.5)));
  cliff=escarpment(p,n,cliff,m,fissure);
  vec3 c=mix(meadow,cliff,stone)*(.72+.28*m+.27*fine);
  float frost=season==3?max(140.,altitude-1320.):line+(season==0?270.:570.);
  c=seasonalSlope(c,n,h,frost,m,fine);
  c*=light;
  if(wet>.02){
    vec3 lake=mix(vec3(.032,.187,.328),vec3(.117,.581,.64),1.-smoothstep(.35,1.,wet));
    float wave=grainAt(p.xz*vec2(.014,.11)+seconds*.24);
    lake+=.087*(wave-.5)+vec3(.52,.43,.26)*pow(max(0.,dot(normalize(cameraPosition-p),reflect(-sun,vec3(0.,1.,0.)))),18.)*wave*beam;
    c=mix(c,lake,smoothstep(.24,.59,wet));
  }
  vec3 ray=normalize(p-cameraPosition);
  vec3 air=horizonLight(ray);
  float fog=1.-exp(-d*(.000119+.00014*storm));
  if(region==5){
    // View ray through a moving inversion layer under the crest.
    vec3 through=p-cameraPosition;
    float u=clamp((-350.-cameraPosition.y)/min(-.01,through.y),0.,1.);
    vec2 cloud=(cameraPosition.xz+through.xz*u+vec2(seconds*4.,0.))*.0019;
    float body=fbm(cloud)+.14*fbm(cloud*7.);
    float veil=(1.-smoothstep(-490.,-225.,p.y-245.*(body-.5)))*smoothstep(215.,710.,d);
    c=mix(c,mix(vec3(.51,.61,.685),vec3(1.,.993,.95),body),veil*.965);
    fog=1.-exp(-d*.000224);
  }
  if(morning||sunset)c*=sunset?vec3(1.14,.787,.64):vec3(1.04,.913,.827);
  if(night){c*=vec3(.147,.212,.344);}
  float margin=min(9000.-abs(p.x),min(p.z+9000.,3600.-p.z));
  float fade=max(1.-smoothstep(400.,2150.,margin),smoothstep(5400.,8660.,d));
  gl_FragColor=vec4(mix(c,air,mix(fog,1.,fade))+flash,1.);
}`

function grid(t, quality, heights) {
  const coordinates = [],
    water = [],
    indices = [],
    trees = []
  const rng = random(1952 + t.i)
  const stride = [3, 2, 1][quality]
  const columns = xs.map((_, i) => i).filter((i) => i % stride === 0 || Math.abs(xs[i]) <= 480)
  const rows = zs.map((_, j) => j).filter((j) => j % stride === 0 || Math.abs(zs[j] + 850) <= 1430)
  const wooded = [5, 9, 11].includes(t.i)
  const alt = locations[t.i].alt
  for (const j of rows)
    for (const i of columns) {
      const x = xs[i],
        z = zs[j],
        s = clamp(-z, 0, t.end)
      const raw = heights[j * xs.length + i]
      const dist = Math.hypot(x, z + s)
      const natural = (raw & 32767) - alt
      // Shape only the near riding corridor. Preserve the surveyed valley beyond it.
      const gorge = t.i === 9 || t.i === 6
      const axis = 194 + 38 * Math.sin(z * 0.007 + x * 0.003) + 14 * Math.cos(z * 0.018)
      const cut = gorge ? (t.i === 9 ? 204 : 158) * Math.exp(-(((dist - axis) / 95) ** 2)) : 0
      const apron =
        t.y(s) -
        45 -
        cut -
        0.16 * dist +
        9 * Math.sin(x * 0.034 + z * 0.016) +
        6 * Math.cos(z * 0.063 - x * 0.018)
      const y = dist < 440 ? T.MathUtils.lerp(apron, natural, T.MathUtils.smoothstep(dist, 65, 440)) : natural
      const k = water.length,
        a = k - columns.length
      coordinates.push(x, y, z)
      water.push(raw >> 15)
      if (!i || !j) continue
      indices.push(a - 1, k - 1, a, a, k - 1, k)
      if (
        (t.i === 5 && y < -263) ||
        !wooded ||
        Math.abs(x) < 142 ||
        Math.abs(x) > 1320 ||
        z > 330 ||
        z < -3000 ||
        (gorge && dist < 270 && cut < 129) ||
        y > -104 ||
        y < -1200
      )
        continue
      const density = Math.floor((t.i === 9 ? 6 : 4) * rng())
      for (let n = 0; n < density; n++) {
        let u = rng(),
          v = rng()
        const origin = u + v > 1 ? a - 1 : k
        if (origin === k) {
          u = 1 - u
          v = 1 - v
        }
        const pos = [0, 1, 2].map(
          (d) =>
            (1 - u - v) * coordinates[3 * origin + d] +
            u * coordinates[3 * a + d] +
            v * coordinates[3 * (k - 1) + d],
        )
        const h = 6 + 10 * rng(), tint = rng()
        const margin = Math.min(1320 - Math.abs(pos[0]), 330 - pos[2], pos[2] + 3000,
          -104 - pos[1], pos[1] + 1200, t.i === 5 ? pos[1] + 263 : Infinity)
        if (margin > 0 && h < 6 + 10 * T.MathUtils.smoothstep(margin, 0, t.i === 5 ? 60 : 185))
          trees.push([...pos, h, tint])
      }
    }
  const g = new T.BufferGeometry()
  g.setAttribute('position', new T.Float32BufferAttribute(coordinates, 3))
  g.setAttribute('lake', new T.Float32BufferAttribute(water, 1))
  g.setIndex(indices)
  g.computeVertexNormals()
  return { g, trees }
}

export function ranges(scene, t, uniforms) {
  const data = atob(grids[t.i])
  const heights = new Uint16Array(data.length / 2)
  for (let i = 0; i < heights.length; i++)
    heights[i] = data.charCodeAt(2 * i) + 256 * data.charCodeAt(2 * i + 1)
  const material = new T.ShaderMaterial({
    uniforms: { ...uniforms, altitude: { value: locations[t.i].alt } },
    vertexShader: `
      attribute float lake;
      varying vec3 p,norm;
      varying float wet;
      void main(){
        p=position;norm=normal;wet=lake;
        gl_Position=projectionMatrix*viewMatrix*vec4(p,1.);
      }`,
    fragmentShader,
  })
  const animate = landmarks(scene, t, uniforms, (x, z) => {
    const i = xs.findIndex((v) => v >= x),
      j = zs.findIndex((v) => v >= z)
    return (heights[j * xs.length + i] & 32767) - locations[t.i].alt
  })
  let lod, ground, pines
  return (quality) => {
    animate?.(uniforms.seconds.value, quality)
    if (lod === quality) return
    lod = quality
    if (ground) {
      scene.remove(ground)
      ground.geometry.dispose()
      if (pines) {
        scene.remove(pines)
        pines.geometry.dispose()
        pines.material.dispose()
        pines.dispose()
      }
    }
    const { g, trees } = grid(t, quality, heights)
    ground = new T.Mesh(g, material)
    scene.add(ground)
    if (trees.length) {
      pines = forest(trees, quality, t.season)
      scene.add(pines)
    }
  }
}
