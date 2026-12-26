import { transmission } from './drivetrain.js'
import { posture } from './posture.js'
import { sleeve } from './sleeve.js'
import { bikeSupport } from './support.js'
import { painter, modelIndex, handlebars, barIndex } from './kit.js'
import { dropBar } from './dropbar.js'
import * as T from 'three'
import { batch } from './batch.js'
import { foldPanel, flutter, rainFinish, finish, closeRings } from './equipment.js'
function fabric(color, sewn = false) {
  const m = paint(color, 0.92)
  m.vertexColors = sewn
  m.onBeforeCompile = (shader) => {
    shader.vertexShader =
      'varying vec3 threadPos;\n' +
      shader.vertexShader.replace(
        '#include <begin_vertex>',
        '#include <begin_vertex>\nthreadPos='+(sewn ? 'vec3(uv*vec2(.41,.594),0.)' : 'position')+';',
      )
    shader.fragmentShader =
      'varying vec3 threadPos;\n' +
      shader.fragmentShader.replace(
        '#include <color_fragment>',
        `
   #include <color_fragment>
   vec3 p=threadPos;
   float grain=fract(52.982*fract(dot(floor(p.xy*710.+p.z*213.),vec2(.06711,.005837))));
   float seam=sin(93.*p.y+7.*sin(8.*p.z)+4.*sin(13.*p.x)+sin(65.*p.z));
   float weave=1.-smoothstep(.35,1.2,length(fwidth(p))*710.);
   diffuseColor.rgb*=.94+.145*weave*(grain-.5)-.12*pow(max(0.,seam),10.);
   `,
      )
  }
  m.customProgramCacheKey = () => sewn ? 'rider-sleeve' : 'rider-weave'
  return m
}
function marking(g, word, color, x, y, z, w, h, angle = 0) {
  const canvas = document.createElement('canvas')
  canvas.width = 512
  canvas.height = 96
  const ctx = canvas.getContext('2d')
  ctx.font = 'italic 950 78px Arial'
  ctx.textAlign = 'center'
  ctx.fillStyle = color
  ctx.fillText(word, 256, 76, 500)
  const map = new T.CanvasTexture(canvas)
  map.colorSpace = T.SRGBColorSpace
  const ink = new T.MeshStandardMaterial({
    map,
    transparent: true,
    depthWrite: false,
    roughness: 0.58,
    alphaTest: 0.26,
  })
  const label = mesh(g, new T.PlaneGeometry(w, h), ink, x, y, z)
  label.rotation.set(0, (Math.sign(x) * Math.PI) / 2, angle, 'YXZ')
}
const V = (...a) => new T.Vector3(...a),
  up = V(0, 1, 0), xAxis = V(1,0,0),
  tau = Math.PI * 2
function group(p, x = 0, y = 0, z = 0) {
  const g = new T.Group()
  p?.add(g)
  g.position.set(x, y, z)
  return g
}
function mesh(g, geo, m, x = 0, y = 0, z = 0) {
  const o = new T.Mesh(geo, m)
  o.position.set(x, y, z)
  g.add(o)
  return o
}
function oval(g, m, x, y, z, w, h, d) {
  const o = mesh(g, new T.SphereGeometry(1, 24, 16), m, x, y, z)
  o.scale.set(w, h, d)
  return o
}
function box(g, m, x, y, z, w, h, d) {
  return mesh(g, new T.BoxGeometry(w, h, d), m, x, y, z)
}
function rod(g, m, a, b, r, t = r, n = 12) {
  const delta = V(...b).sub(V(...a))
  const o = mesh(g, new T.CylinderGeometry(t, r, delta.length(), n), m)
  o.position.copy(V(...a)).lerp(V(...b), 0.5)
  o.quaternion.setFromUnitVectors(up, delta.normalize())
  return o
}
function ring(g, m, x, y, z, r, d) {
  const o = mesh(g, new T.TorusGeometry(r, d, 12, 72), m, x, y, z)
  o.rotation.y = Math.PI / 2
  return o
}
function cable(g, m, pts, r = 0.003) {
  return mesh(g, new T.TubeGeometry(new T.CatmullRomCurve3(pts.map((p) => V(...p))), 28, r, 7), m)
}
// Tube ends stay crimped. Only the unsupported middle bows under load.
function flexible(g,m,pts,r,dx,dy,dz) {
  const tube = cable(group(g),m,pts,r)
  const geo = tube.geometry
  const target = geo.attributes.position.clone()
  for(let i=0;i<target.count;i++) {
    const u = geo.attributes.uv.getX(i)
    const weight = Math.sin(Math.PI*u)**2
    target.setXYZ(i,target.getX(i)+dx*weight,target.getY(i)+dy*weight,target.getZ(i)+dz*weight)
  }
  geo.morphAttributes.position=[target]
  tube.updateMorphTargets()
  return tube.morphTargetInfluences
}
// Elliptical cross-sections with independent sagittal offsets.
function shape(g, m, rows) {
  const p = [],
    uv = [],
    idx = [],
    N = 28
  const cloth = (m.customProgramCacheKey() === 'rider-weave' || m.vertexColors) && rows.length > 3
  if (cloth) {
    const dense = []
    for (let j = 1; j < rows.length; j++) {
      const a = rows[j - 1],
        b = rows[j]
      const count = Math.max(1, Math.ceil((b[0] - a[0]) * 46))
      for (let i = 0; i < count; i++)
        dense.push([0, 1, 2, 3].map((k) => (a[k] || 0) * (1 - i / count) + ((b[k] || 0) * i) / count))
    }
    rows = [...dense, rows.at(-1)]
  }
  for (let j = 0; j < rows.length; j++) {
    const [y, w, d, z = 0] = rows[j]
    for (let i = 0; i <= N; i++) {
      const a = (tau * i) / N,
        k = p.length / 3
      const bunch = Math.max(0, 1 - Math.abs(y - .14) * 7)
      const fold = cloth
        ? (0.0009 + bunch * .0015) * Math.sin(32 * y + 4 * Math.cos(a + y * 7)) +
          0.00065 * Math.sin(57 * y + 4 * Math.sin(a * 2 + 8 * y))
        : 0
      p.push((w + fold) * Math.sin(a), y, z + (d + fold) * Math.cos(a))
      uv.push(i / N, j / (rows.length - 1))
      if (i < N && j) idx.push(k - N - 1, k - N, k, k - N, k + 1, k)
    }
  }
  const geo = new T.BufferGeometry()
  geo.setAttribute('position', new T.Float32BufferAttribute(p, 3))
  geo.setAttribute('uv', new T.Float32BufferAttribute(uv, 2))
  geo.setIndex(idx)
  geo.computeVertexNormals()
  closeRings(geo, N)
  return mesh(g, geo, m)
}
// One continuous shell crosses the waistband. Blend orientations per ring
// so a chest twist does not shrink the abdomen or expose the shorts.
function jerseyFit(panel,pelvis,chest) {
  const geo=panel.geometry, pos=geo.attributes.position
  const rest=pos.clone(), colors=[], rings=[]
  const tint=new T.Color(), q=new T.Quaternion(), center=V(), v=V()
  for(let i=0;i<pos.count;i+=29){
    const y=pos.getY(i), blend=T.MathUtils.smoothstep(y,.019,.276)
    const slack=Math.max(0,1-Math.abs(y-.155)/.098)
    rings.push({i,y,blend,slack})
    for(let j=0;j<=28;j++){
      const binding=y>.049 && y<.074
      const gusset=(j===7 || j===21) && y>.075 && y<.38
      tint.setHex(binding ? 0x13191e : y<.074 ? 0x232930 : gusset ? 0x18343e : 0x1e4852)
      colors.push(tint.r,tint.g,tint.b)
    }
  }
  geo.setAttribute('color',new T.Float32BufferAttribute(colors,3))
  pos.setUsage(T.DynamicDrawUsage)
  geo.attributes.normal.setUsage(T.DynamicDrawUsage)
  geo.boundingSphere=new T.Sphere(new T.Vector3(0,1.2,0),1)
  return (r,load)=>{
    const wind=flutter(r)
    for(const {i,y,blend,slack} of rings) {
      q.slerpQuaternions(pelvis.quaternion,chest.quaternion,blend)
      center.lerpVectors(pelvis.position,chest.position,blend)
      for(let j=0;j<=28;j++){
        v.fromBufferAttribute(rest,i+j)
        if(slack){
          const a=j*tau/28
          const wrinkle=Math.sin(111*y+2*Math.cos(a)+1.2*Math.sin(3*a)+wind*2.4)
          const lift=slack*(.011+.044*load+.042*wind)
          v.x*=1+lift*wrinkle
          v.z*=1+lift*(wrinkle+.4*wind)
        }
        v.applyQuaternion(q).add(center)
        pos.setXYZ(i+j,v.x,v.y,v.z)
      }
    }
    pos.needsUpdate=true
    geo.computeVertexNormals()
    closeRings(geo,28)
  }
}
function paint(color, roughness = 0.72, metalness = 0.04) {
  return new T.MeshStandardMaterial({ color, roughness, metalness })
}
export function athlete(display = false) {
  const root = group(),
    frame = group(root)
  const carbon = paint(0x172027, 0.36, 0.52),
    alloy = paint(0xaeb7bc, 0.32, 0.74),
    black = paint(0x101314),
    gold = paint(0xd7953b, 0.29, 0.68),
    rust = finish(paint(0xce4b19, 0.32, 0.41),'carbon'), barPaint = paint(0x172027,.36,.52),
    bone = paint(0xe6ddc8, 0.47, 0.22),
    rubber = finish(paint(0x181819, 0.96), 'tyre'),
    rearRubber = finish(paint(0x181819, 0.96), 'tyre'),
    pants = fabric(0x232930),
    jersey = fabric(0x1e4852),
    suit = fabric(0xffffff,true),
    patch = fabric(0xb45932),
    glove = finish(paint(0x936e4a), 'glove'),
    shield = paint(0xea6521, 0.105, 0.69)
  const fork = group(frame, 0, 0.96, -0.31),
    slider = group(fork)
  function wheel(parent, z, tyre) {
    const w = group(parent, 0, 0.365, z)
    ring(w, tyre, 0, 0, 0, 0.331, 0.033)
    ring(w, carbon, 0, 0, 0, 0.295, 0.016)
    for (const side of [-1, 1]) {
      ring(w, black, 0.019 * side, 0, 0, 0.309, 0.004)
      ring(w, alloy, 0.014 * side, 0, 0, 0.29, 0.0015)
    }
    for (let j = 0; j < 60; j++) {
      const a = (tau * j) / 60
      for (const d of [-1, 0, 1]) {
        const b = a + (d ? 0.043 : 0),
          r = d ? 0.356 : 0.364
        const tread = box(
          w,
          tyre,
          d * 0.021,
          r * Math.cos(b),
          r * Math.sin(b),
          d ? 0.012 : 0.021,
          0.01,
          0.014,
        )
        tread.rotation.set(b, 0, -d * 0.53)
      }
    }
    for (let i = 0; i < 32; i++) {
      const a = (i * tau) / 32,
        b = a + (i % 4 < 2 ? 0.44 : -0.44)
      rod(
        w,
        carbon,
        [i % 2 ? 0.034 : -0.034, 0.025 * Math.cos(b), 0.025 * Math.sin(b)],
        [0, 0.287 * Math.cos(a), 0.287 * Math.sin(a)],
        0.00155,
        0.00155,
        5,
      )
    }
    rod(w, carbon, [-0.065, 0, 0], [0.065, 0, 0], 0.021)
    for (let j = 0; j < 6; j++) {
      const a = (tau * j) / 6
      rod(w, alloy, [-0.043, 0, 0], [-0.043, 0.091 * Math.cos(a), 0.091 * Math.sin(a)], 0.005)
      if (!j) for (let k = 0; k < 3; k++) ring(w, alloy, -0.043, 0, 0, 0.087 + 0.005 * k, 0.0026)
      for (const d of [-1, 1]) {
        const b = a + 0.058 * d
        box(
          w,
          j % 3 ? carbon : gold,
          0,
          0.295 * Math.cos(b),
          0.295 * Math.sin(b),
          0.034,
          0.025,
          0.021,
        ).rotation.x = b
      }
    }
    rod(w, alloy, [-0.073, 0, 0], [0.073, 0, 0], 0.011)
    for (let j = 0; j < 24; j++) {
      const a = (tau * j) / 24
      rod(
        w,
        black,
        [-0.046, 0.092 * Math.cos(a), 0.092 * Math.sin(a)],
        [-0.047, 0.092 * Math.cos(a), 0.092 * Math.sin(a)],
        0.0021,
      )
    }
    batch(w)
    return w
  }
  const swing = group(frame,0,.38,.082), links = group(swing,0,-.38,-.082)
  const rear = wheel(links, 0.54, rearRubber),
    front = wheel(slider, -0.64, rubber)
  // All components on the steering axis use frame-space design coordinates.
  slider.position.set(0, -0.96, 0.31)
  const bars = group(fork, 0, -0.96, 0.31)
  const bb = [0, 0.344, 0.106],
    seat = [0, 0.754, 0.228],
    head = [0, 0.865, -0.355]
  rod(frame, carbon, [0, 0.834, -0.369], [0, 0.96, -0.31], 0.042)
  rod(frame, carbon, seat, [0, 0.925, 0.28], 0.017)
  rod(frame, alloy, [0, 0.799, 0.24], [0, 0.877, 0.265], 0.014)
  oval(frame, black, 0, 0.925, 0.276, 0.074, 0.028, 0.146)
  const chassis = [group(frame),group(frame),group(frame)]
  const [enduro, xc, dh] = chassis
  const crowns = group(bars)
  xc.visible = dh.visible = crowns.visible = false
  rod(enduro, rust, bb, head, 0.042, 0.052, 24)
  rod(enduro, rust, seat, [0, 0.903, -0.33], 0.021, 0.035, 20)
  rod(enduro, rust, bb, seat, 0.026, 0.022)
  rod(enduro, carbon, [0, 0.66, 0.167], [0, 0.475, -0.014], 0.022)
  rod(enduro, carbon, [0, 0.694, 0.204], [0, 0.66, 0.167], 0.013)
  for (let i = 0; i < 8; i++)
    ring(enduro, gold, 0, 0.62 - 0.013 * i, 0.125 - 0.013 * i, 0.026, 0.004).rotation.set(-0.785, 0, 0)
  // Lightweight double triangle, straight air can and exposed piston.
  rod(xc, rust, bb, head, .031, .036, 20)
  rod(xc, rust, seat, [0,.927,-.323], .015, .022)
  rod(xc, rust, bb, seat, .02)
  rod(xc, carbon, [0,.674,.204], [0,.807,-.006], .016)
  rod(xc, alloy, [0,.744,.095], [0,.807,-.006], .011)
  rod(xc, black, [0,.674,.204], [0,.756,.075], .028)
  rod(xc, gold, [0,.736,.106], [0,.744,.093], .029)
  rod(xc, carbon, [0,.808,-.006], [0,.848,-.078], .014)

  // Low downhill top tube, reinforced head and linkage with upright coil.
  const coil=group(dh,0,.59,.033)
  const bend=[0,.648,-.058]
  rod(dh, rust, bb, head, .052, .065, 24)
  rod(dh, rust, bb, [0,.674,.2], .036, .028)
  rod(dh, carbon, [0,.668,.2], seat, .022)
  rod(dh, rust, [0,.607,.179], bend, .029, .039)
  rod(dh, rust, bend, [0,.916,-.327], .039, .046)
  rod(dh, carbon, [0,.713,.216], [0,.635,.026], .018, .026)
  rod(dh, black, [0,.628,.026], [0,.389,.067], .023)
  for(let i=0;i<10;i++)
    ring(coil, gold, 0,-.017*i,.003*i,.033,.005).rotation.set(-.17,0,0)
  for (const d of [-1,1]) {
    marking(xc,'YEL   /   XC','#0e2630',d*.035,.604,-.125,.297,.046,d*.847)
    marking(dh,'KAYA   07','#121f27',d*.062,.604,-.125,.39,.076,d*.847)
    rod(crowns, gold, [d*.058,.75,-.406], [d*.058,1.012,-.285], .021)
    rod(crowns, carbon, [d*.058,.998,-.29], [d*.058,1.024,-.279], .026)
    rod(crowns, carbon, [d*.058,.795,-.39], [d*.079,.88,-.45], .009)
    rod(crowns, carbon, [d*.058,.96,-.31], [d*.079,.94,-.43], .009)
  }
  rod(crowns, carbon, [-.083,.797,-.388], [.083,.797,-.388], .024)
  rod(crowns, carbon, [-.083,.985,-.302], [.083,.985,-.302], .019)
  box(crowns, bone, 0,.908,-.444,.198,.138,.012).rotation.x=.29
  marking(crowns,'07','#12202b',-.001,.908,-.46,.168,.094,0)
  crowns.children.at(-1).rotation.set(.29,Math.PI,0)
  const stayGroup=group(frame), stays=[]
  batch(coil)
  for (const g of [...chassis,crowns]) batch(g)
  for (const d of [-1, 1]) {
    marking(enduro, 'SIRT HATTI', '#231f1d', d * 0.05, 0.604, -0.125, 0.384, 0.067, d * 0.847)
    rod(frame, carbon, [d * 0.038, 0.352, 0.103], [d * 0.038, 0.424, 0.037], 0.014)
    rod(frame, alloy, [0, 0.345, 0.106], [d * 0.083, 0.345, 0.106], 0.032)
    rod(frame, gold, [d * 0.083, 0.345, 0.106], [d * 0.086, 0.345, 0.106], 0.018)
    const drop = [d * 0.063, 0.365, 0.54]
    rod(links, carbon, [d * 0.034, 0.38, 0.082], drop, 0.021, 0.012)
    stays.push({hub:V(...drop), anchor:V(d*.034,.656,.18),
      mesh:rod(stayGroup,carbon,[0,0,0],[0,1,0],.013,.02)})
    rod(frame, alloy, [0, 0.65, 0.18], [d * 0.047, 0.65, 0.18], 0.013)
    oval(slider, carbon, d * 0.058, 0.713, -0.426, 0.028, 0.012, 0.029)
    oval(bars, gold, d * 0.058, 0.961, -0.31, 0.018, 0.008, 0.017)
    rod(bars, gold, [d * 0.058, 0.94, -0.32], [d * 0.058, 0.595, -0.481], 0.017)
    rod(slider, carbon, [d * 0.058, 0.713, -0.426], [d * 0.058, 0.355, -0.601], 0.024, 0.019)
    rod(slider, rust, [d * 0.058, 0.634, -0.463], [d * 0.058, 0.495, -0.529], 0.0245)
    rod(slider, carbon, [d * 0.058, 0.37, -0.59], [d * 0.058, 0.365, -0.64], 0.022)
    rod(bars, carbon, [0, 0.935, -0.327], [d * 0.068, 0.935, -0.327], 0.026)
  }
  // Fixed calipers ride with the fork lowers and rear triangle, never the discs.
  for (const [mount,z,side] of [[slider,-.64,1],[links,.54,-1]]) {
    const center = z + side*.079
    box(mount,carbon,-.049,.412,center,.039,.069,.038).rotation.x=-side*.54
    for (const end of [-1,1]) {
      const y=.412+end*.019, at=center-side*end*.011
      rod(mount,alloy,[-.069,y,at],[-.073,y,at],.007,.007,6)
    }
    rod(mount,carbon,[-.058,.41,center],[-.058,side>0?.46:.373,center],.011)
  }
  let handle = handlebars[0]
  const brakeSets = []
  let dropControls
  const barSets = handlebars.map(({width,rise},i)=>{
    const set = group(bars)
    brakeSets[i]=[]
    if(handlebars[i].drop) {
      set.position.set(0,.985,-.373)
      dropControls=dropBar(set,{carbon,alloy,rubber:black})
      set.visible=false
      return set
    }
    for (const d of [-1,1]) {
      const end = (x,y,z) => [d*(x+width),y+rise,z]
      const tip = end(.24,1.025,-.352)
      if (i===0) rod(set,barPaint,[0,.985,-.373],tip,.017,.012)
      else cable(set,barPaint,i===1 ?
        [[0,.985,-.373],[d*.084,.985,-.37],tip] :
        [[0,.985,-.373],[d*.093,.985,-.373],[d*.183,1.064,-.36],tip],i===1?.013:.017)
      rod(set,black,end(.23,1.025,-.352),end(.395,1.03,-.33),.016)
      const lever = group(set,...end(.217,1.022,-.35))
      lever.name = "lever"+d
      rod(lever,alloy,[0,0,0],[d*.102,-.013,-.059],.006)
      oval(lever,alloy,d*.102,-.013,-.059,.008,.008,.008)
      batch(lever)
      const line = flexible(set,black,[end(.213,1.024,-.357),end(.155,.967,-.437),
        [d*.118,.891,-.384],[0,.834,-.369]],.003,.024,.008,-.021*d)
      brakeSets[i].push({d,lever,line})
      rod(set,gold,end(.38,1.03,-.33),end(.395,1.03,-.33),.017)
      rod(set,carbon,end(.224,1.02,-.348),end(.217,1.022,-.36),.021)
    }
    batch(set)
    set.visible=i===0
    return set
  })
  rod(bars, carbon, [0, 0.96, -0.31], [0, 0.986, -0.374], 0.026)
  box(bars, black, 0, 1.013, -0.367, 0.068, 0.025, 0.085)
  cable(
    slider,
    carbon,
    [
      [-0.058, 0.673, -0.443],
      [-0.046, 0.747, -0.477],
      [0, 0.762, -0.49],
      [0.046, 0.747, -0.477],
      [0.058, 0.673, -0.443],
    ],
    0.011,
  )
  ring(frame, carbon, 0.058, 0.344, 0.106, 0.076, 0.009)
  for (let i = 0; i < 8; i++)
    ring(links, alloy, 0.046 + 0.004 * i, 0.365, 0.54, 0.078 - i * 0.007, 0.003)
  rod(links, black, [.082,.365,.54], [.082,.292,.568], .014)
  const cage = group(links,.065,.292,.568)
  rod(cage,carbon,[.017,0,0],[.017,-.061,.024],.009)
  for (const [y,z] of [[0,0],[-.061,.024]]) {
    ring(cage,carbon,0,y,z,.021,.005)
    rod(cage,alloy,[-.005,y,z],[.028,y,z],.006,.006,6)
    rod(cage,carbon,[0,y-.021,z],[0,y+.021,z],.003)
  }
  rod(links,alloy,[.065,.365,.59],[.065,.292,.589],.003)
  rod(cage,alloy,[0,0,.021],[0,-.061,.045],.003)
  batch(cage)
  cage.name = "cage"
  coil.name = "coil"
  const alignChain = transmission(group(frame),swing,cage,stays,alloy)
  alignChain({crank:0})
  const crank = group(frame, 0, 0.344, 0.106)
  rod(crank, alloy, [-0.095, 0, 0], [0.095, 0, 0], 0.018)
  for (let i=0;i<4;i++) {
    const a = tau*(i+.5)/4, y = .073*Math.cos(a), z = .073*Math.sin(a)
    rod(crank,carbon,[.058,0,0],[.058,y,z],.012,.007)
    rod(crank,alloy,[.065,y,z],[.07,y,z],.005,.005,6)
  }
  const person = group(frame),
    pelvis = group(person),
    torso = group(person),
    helmet = group(torso, 0, 0.68, -0.045)
  pelvis.name='pelvis'
  torso.name='chest'
  helmet.name='helmet'
  const shirt = shape(person, suit, [
    [-.116,0,0,.013],[-.107,.081,.076,.018],[-.085,.126,.104,.02],
    [-.045,.161,.127,.011],[.009,.172,.124],[.048,.167,.12],
    [.051,.167,.12],[.072,.163,.117],[.075,.163,.117],
    [.094,.169,.12],[.108,.161,.114],
    [0.17, 0.156, 0.106],
    [0.25, 0.17, 0.113],
    [0.39, 0.198, 0.132],
    [0.462, .218, .122],
    [0.49, .204, .113],
    [.514,.168,.099],
    [.531,.114,.082],
    [0.542, 0.073, 0.07],
    [0.544, 0, 0],
  ])
  shirt.name='jersey'
  const waist = jerseyFit(shirt,pelvis,torso)
  // Taper the collar into the neck and extend the shoulder seams.
  shape(torso,black,[[.512,.114,.09],[.535,.108,.088],[.549,.084,.078]])
  for(const d of [-1,1]) oval(torso,jersey,.169*d,.45,0,.09,.079,.092)
  oval(torso, black, 0, 0.552, 0, 0.079, 0.112, 0.08)
  // Hydration pack, webbing, seam piping.
  oval(torso, carbon, 0, 0.327, 0.12, 0.133, 0.207, 0.071)
  oval(torso, pants, 0, 0.31, 0.157, 0.114, 0.158, 0.05)
  for (const d of [-1, 1]) {
    cable(
      torso,
      black,
      [
        [d * 0.106, 0.181, 0.1],
        [d * .164,.239,.006],
        [d * 0.151, 0.309, -0.081],
        [d * 0.13, 0.467, -0.089],
        [d * .119, .527, -.027],
        [d * .111, .516, .069],
        [d * 0.095, 0.435, 0.134],
      ],
      0.018,
    )
    cable(
      torso,
      patch,
      [
        [d * 0.058, 0.17, 0.172],
        [d * 0.103, 0.31, 0.179],
        [d * 0.076, 0.415, 0.175],
      ],
      0.006,
    )
  }
  // Suspended pocket, binding, grab loop and shoulder feed.
  shape(torso, jersey, [
    [.178,.048,.014,.18],[.216,.082,.028,.174],[.275,.092,.032,.18],
    [.336,.089,.026,.182],[.355,.074,.018,.18],
  ])
  cable(torso,black,[[-.08,.325,.193],[0,.342,.209],[.08,.325,.193]],.005)
  rod(torso,bone,[.047,.336,.206],[.058,.302,.21],.005)
  cable(torso,black,[[-.048,.49,.145],[0,.543,.132],[.048,.49,.145]],.009)
  const hose = flexible(torso,patch,[[.075,.435,.143],[.126,.518,.059],[.141,.49,-.068],
    [.151,.395,-.111],[.125,.316,-.114]],.008,.011,-.008,-.008)
  rod(torso,carbon,[.125,.316,-.114],[.114,.29,-.115],.013)
  for (const d of [-1,1]) {
    rod(torso,bone,[0,.291,.214],[d*.044,.262,.213],.006)
    cable(torso,black,[[d*.059,.234,.159],[d*.105,.211,.116],[d*.156,.22,0],
      [d*.126,.25,-.065],[d*.049,.273,-.082]],.012)
    box(torso,carbon,d*.115,.21,.103,.031,.041,.025).rotation.y=d*.59
    cable(torso,patch,[[d*.065,.421,.18],[0,.391,.205],[d*.075,.354,.183]],.004)
    cable(torso,pants,[[d*.128,.159,.016],[d*.165,.263,.03],[d*.181,.369,.049],
      [d*.13,.49,.076]],.009)
  }
  // Full-face shell, projecting peak, mirrored goggles and chin guard.
  oval(helmet, black, 0, 0, 0, 0.122, 0.148, 0.144)
  oval(helmet, pants, 0,-.064,-.104,.092,.062,.064)
  shape(helmet, bone, [
    [-0.077, 0.119, 0.123, 0.018],
    [0.006, 0.14, 0.156, 0.014],
    [0.076, 0.137, 0.164, 0.007],
    [0.123, 0.109, 0.126],
    [0.15, 0.064, 0.079],
    [0.16, 0, 0],
  ])
  // Goggle strap follows the rear shell and meets the temple plates.
  shape(helmet, black, [
    [-.024,.134,.149,.016],[-.006,.141,.156,.015],[.018,.143,.159,.014],
  ])
  shape(helmet, rust, [[.006,.144,.16,.014],[.013,.144,.16,.014]])
  box(helmet,carbon,0,-.005,.175,.048,.051,.012)
  box(helmet,bone,0,-.005,.182,.027,.009,.004)
  oval(helmet, carbon, 0, 0.007, -0.106, 0.136, 0.069, 0.073)
  shape(helmet, shield, [
    [-0.041, 0.077, 0.04, -0.145],
    [-0.024, 0.112, 0.069, -0.133],
    [0.03, 0.125, 0.072, -0.131],
    [0.051, 0.106, 0.05, -0.127],
  ])
  cable(
    helmet,
    black,
    [
      [-0.125, 0.041, -0.091],
      [-0.077, 0.053, -0.159],
      [0, 0.056, -0.183],
      [0.077, 0.053, -0.159],
      [0.125, 0.041, -0.091],
    ],
    0.009,
  )
  cable(
    helmet,
    black,
    [
      [-0.12, -0.025, -0.098],
      [-0.062, -0.034, -0.166],
      [0, -0.02, -0.181],
      [0.062, -0.034, -0.166],
      [0.12, -0.025, -0.098],
    ],
    0.008,
  )
  oval(helmet, carbon, 0, 0.082, -0.154, 0.146, 0.013, 0.12).rotation.x = -0.09
  oval(helmet, rust, 0, 0.09, -0.156, 0.141, 0.009, 0.117).rotation.x = -0.09
  oval(helmet, carbon, 0, -0.102, -0.156, 0.101, 0.041, 0.069)
  for (const d of [-1, 1]) {
    rod(helmet, carbon, [d * 0.105, -0.022, 0.007], [d * 0.071, -0.104, -0.167], 0.041, 0.033)
    oval(helmet, black, d * 0.13, -0.011, -0.017, 0.012, 0.036, 0.103).rotation.x = 0.19
    marking(helmet, 'SL   /   01', '#fff7e0', d * 0.144, -0.003, 0.002, 0.144, 0.033)
    rod(helmet,carbon,[d*.123,.067,-.067],[d*.137,.067,-.067],.017)
    rod(helmet,alloy,[d*.137,.067,-.067],[d*.14,.067,-.067],.008,.008,6)
    oval(helmet, rust, d * 0.113, 0.073, 0.047, 0.014, 0.029, 0.083).rotation.z = -d * 0.51
    for (let j = 0; j < 3; j++)
      oval(helmet, black, d * 0.134, 0.043, 0.005 + 0.028 * j, 0.006, 0.015, 0.008).rotation.x = -0.42
    oval(helmet, black, d * 0.086, 0.124, 0.015, 0.019, 0.011, 0.086).rotation.z = -d * 0.6
    oval(helmet, black, d * 0.042, 0.151, 0.001, 0.012, 0.008, 0.059)
    oval(helmet, black, d * 0.07, 0.061, 0.144, 0.028, 0.013, 0.015)
    for (let j = 0; j < 3; j++)
      box(helmet, alloy, d * (0.012 + j * 0.016), -0.101, -0.224 + j * 0.003, 0.005, 0.024, 0.004)
  }
  // Two-segment IK keeps hands on the steered grips and soles on the pedals.
  const bodyMotion = {}
  const limbs = []
  function joint(a, b, hint, L, M) {
    const dir = b.clone().sub(a),
      len = dir.length()
    dir.normalize()
    const x = (len * len + L * L - M * M) / (2 * len)
    const perp = hint.addScaledVector(dir, -hint.dot(dir)).normalize()
    return a
      .clone()
      .addScaledVector(dir, x)
      .addScaledVector(perp, Math.sqrt(Math.max(0.0001, L * L - x * x)))
  }
  function segment(material, rows, zone) {
    const part = group(person)
    const panel = shape(part, material, rows)
    if (zone) part.name = zone
    const fold = zone && foldPanel(panel,28,zone)
    return (a, b, load) => {
      if (fold) fold(load)
      part.position.copy(a)
      const line = b.clone().sub(a)
      part.scale.y = line.length()
      part.quaternion.setFromUnitVectors(up, line.normalize())
    }
  }
  for (const d of [-1, 1]) {
    rod(crank, carbon, [d * 0.093, 0, 0], [d * 0.093, -d * 0.17, 0], 0.019, 0.014)
    // The spindle belongs to the bike even when the rider lets go.
    const platform = group(crank, d*.15, -d*.17, 0)
    rod(platform,alloy,[-d*.058,0,0],[d*.05,0,0],.009)
    for (const edge of [-1,1]) {
      const x=edge*.046, z=edge*.047
      box(platform,carbon,x,0,0,.012,.014,.103)
      box(platform,carbon,0,0,z,.092,.014,.012)
      for (const pin of [-.035,0,.035])
        rod(platform,alloy,[x,.005,pin],[x,.01,pin],.0026,.0026,6)
    }
    box(platform,carbon,0,0,0,.017,.014,.091)
    batch(platform)
    platform.name = "platform"+d
    const hand = group(person)
    hand.name = "hand"+d
    oval(hand, glove, 0, 0, 0, 0.061, 0.043, 0.056)
    oval(hand, black, 0, -0.015, 0, 0.059, 0.031, 0.057)
    oval(hand,glove,-d*.044,-.025,.014,.021,.023,.04)
    for (let j=1;j<4;j++) {
      const x=d*(-.038+.022*j)
      oval(hand,glove,x,-.026,-.033,.011,.026,.017)
      oval(hand,black,x,-.047,-.02,.011,.012,.021)
    }
    const finger = group(hand)
    const reach = rod(finger,glove,[0,0,0],[0,1,0],.012,.009,9)
    const distal = rod(finger,glove,[0,0,0],[0,1,0],.01,.009,8)
    const bendPoint = V()
    const fingertip = oval(finger,black,0,0,0,.011,.012,.012)
    fingertip.name = 'index'+d
    const knuckle=V(-d*.036,-.01,-.033)
    const tip=V(), direction=V()
    batch(hand)
    const foot = group(person), knee = group(person)
    foot.name = "shoe"+d
    oval(foot, black, 0, 0.017, 0.035, 0.059, 0.021, 0.139)
    oval(foot, pants, 0, 0.051, 0.035, 0.058, 0.049, 0.134)
    box(foot, black, 0, 0.012, 0.044, 0.111, 0.02, 0.198)
    oval(foot, black, 0, 0.083, 0.086, 0.054, 0.045, 0.059)
    for (let i = 0; i < 4; i++)
      rod(foot, black, [-0.036, 0.087, -0.027 + i * 0.021], [0.036, 0.09, -0.016 + i * 0.021], 0.004)
    oval(foot, carbon, 0, 0.046, -0.052, 0.054, 0.034, 0.047)
    for (let j = 0; j < 3; j++)
      box(foot, bone, d * 0.057, 0.047, 0.022 + j * 0.015, 0.004, 0.025, 0.005).rotation.x = -0.46
    cable(foot,black,[[-.053,.042,.051],[-.038,.085,.048],[0,.101,.049],
      [.038,.085,.048],[.053,.042,.051]],.012)
    rod(foot,patch,[d*.049,.07,.048],[d*.06,.075,.048],.016)
    rod(foot,black,[d*.057,.074,.048],[d*.063,.077,.048],.01)
    for (let i=0;i<7;i++) box(foot,black,0,.001,i*.03-.05,.094,.009,.017)
    batch(foot)
    oval(knee, black, 0, 0, 0, 0.083, 0.091, 0.082)
    shape(knee, carbon, [
      [-0.101, 0.054, 0.056],
      [-0.061, 0.076, 0.076, -0.008],
      [0.032, 0.084, 0.085, -0.011],
      [0.07, 0.077, 0.071],
      [0.088, 0.065, 0.066],
    ])
    for (let j = 0; j < 3; j++) oval(knee, black, 0, 0.012 + j * 0.014, -0.094, 0.046, 0.004, 0.005)
    box(knee, patch, d * 0.082, 0.016, -0.024, 0.007, 0.036, 0.012)
    oval(knee, black, 0, -0.076, 0, 0.074, 0.026, 0.072)
    const dressArm = sleeve(person,suit,d)
    const thigh = segment(pants, [
      [-0.11, 0.056, 0.064],
      [0, 0.091, 0.099],
      [0.21, 0.098, 0.103],
      [0.46, 0.092, 0.094],
      [0.65, 0.085, 0.09],
      [0.73, 0.088, 0.09],
      [0.78, 0.088, 0.087],
      [0.8, 0.07, 0.072],
      [1, 0.066, 0.066],
    ], 'thigh')
    const calf = segment(pants, [
      [0, 0.071, 0.072],
      [0.19, 0.068, 0.071],
      [0.4, 0.067, 0.065],
      [0.7, 0.049, 0.046],
      [1, 0.041, 0.044],
    ], 'knee')
    const sock = segment(black, [
      [0.69, 0.056, 0.056],
      [0.97, 0.046, 0.048],
    ])
    const hem = segment(black, [
      [0.69, 0.089, 0.092],
      [0.77, 0.09, 0.091],
    ])
    batch(knee)
    limbs.push((r, release) => {
      const load = Math.max(0,-d*bodyMotion.stroke)
      foot.rotation.x = .08*d*Math.sin(r.crank) + .09*load - .072*bodyMotion.brace - .035*bodyMotion.bend
      platform.rotation.x = foot.rotation.x - crank.rotation.x
      const pedal = platform.position.clone()
        .applyQuaternion(crank.quaternion)
        .add(crank.position)
        .add(V(-d*.014,.014,0).applyQuaternion(foot.quaternion))
      pedal.lerp(V(d * 0.28, 0.38 + d * 0.22, 0.47 + 0.18 * d), release)
      foot.position.copy(pedal)
      const ankle = pedal.clone().add(V(0, 0.084, 0.083).applyQuaternion(foot.quaternion)),
        hip = V(.095*d,0,0).applyQuaternion(pelvis.quaternion).add(pelvis.position)
      const k = joint(hip, ankle, V(d*(.133-.063*load)+.08*bodyMotion.balance+.075*bodyMotion.turn, 0, -1), 0.436, 0.439)
      knee.position.copy(k)
      const fold = T.MathUtils.clamp((.86-hip.distanceTo(ankle))/.42,0,1)
      thigh(hip,k,.64*fold+.21*load+.31*flutter(r,d))
      knee.rotation.x = .5*(Math.atan2(hip.z-k.z,hip.y-k.y)-Math.atan2(ankle.z-k.z,k.y-ankle.y))
      knee.rotation.y = -.1*d*(1-load)
      calf(k, ankle,fold)
      sock(k, ankle)
      hem(hip, k)
      const shoulder = V(d * 0.184, 0.45, 0)
        .applyQuaternion(torso.quaternion)
        .add(torso.position)
      const wrist = V((.332+handle.width)*d, .081+handle.rise, handle.drop ? -.126 : -.011)
        .applyQuaternion(fork.quaternion)
        .add(fork.position)
      wrist.lerp(shoulder.clone().add(V(d * 0.35, 0.12 * d, -0.33)), release)
      hand.position.copy(wrist)
      hand.quaternion.copy(fork.quaternion)
      if (handle.drop) hand.rotateY(-d*1.4*(1-release))
      hand.rotateX(-0.95 * release)
      // Lever contact in palm space. The palm itself stays centred on the grip.
      const pull = (d<0 ? r.frontBrake : r.rearBrake) || 0
      if (handle.drop) {
        tip.set(.009*d,-.035,-.021).applyAxisAngle(xAxis,-.25*pull)
          .add(V(-.012*d,-.033,-.057)).applyAxisAngle(up,d*1.4)
      } else {
        tip.set(.083*d,-.011,-.048).applyAxisAngle(up,-d*.29*pull)
          .add(V(-.115*d,-.019,-.029))
      }
      tip.lerp(V(-.038*d,-.054,-.025),release)
      fingertip.position.copy(tip)
      bendPoint.copy(knuckle).lerp(tip,.52)
      bendPoint.z -= .012+.005*pull
      bendPoint.y += .008
      direction.subVectors(bendPoint,knuckle)
      reach.position.copy(knuckle).lerp(bendPoint,.5)
      reach.scale.y=direction.length()+.005
      reach.quaternion.setFromUnitVectors(up,direction.normalize())
      direction.subVectors(tip,bendPoint)
      distal.position.copy(bendPoint).lerp(tip,.5)
      distal.scale.y=direction.length()+.005
      distal.quaternion.setFromUnitVectors(up,direction.normalize())
      const flex = .34 * bodyMotion.bend + .18 * bodyMotion.brace + .22 * bodyMotion.tuck + .42*bodyMotion.flex
      const inside = d * (bodyMotion.turn + .24*bodyMotion.gaze)
      // Protract the shoulder on a long reach before the arm locks straight.
      const distance=shoulder.distanceTo(wrist)
      if (distance>.568) shoulder.lerp(wrist,(distance-.568)/distance)
      const e = joint(shoulder, wrist, V(d * (.78 + .52*flex + .22*inside),
        -.52 + .49*flex - .26*inside, 1.14 - .13*flex), .305, .289)
      dressArm(shoulder,e,wrist,r)
    })
  }
  for (const g of [frame, bars, helmet, torso, slider, links, crank]) batch(g)
  const led = paint(0xe4edf5)
  rod(bars, led, [0, 1.015, -0.412], [0, 1.015, -0.427], 0.022)
  batch(bars)
  const surfaces = new Set()
  root.traverse((o) => {
    if (o.isMesh) {
      o.castShadow = o.receiveShadow = true
      surfaces.add(o.material)
    }
  })
  if (display) person.visible = false
  const rig = bikeSupport()
  let nightMode
  const guard=rod(frame,patch,[0,.374,.079],[0,.533,-.061],.047,.05)
  const brace=rod(bars,alloy,[-.24,1.025,-.352],[.24,1.025,-.352],.009)
  const flatBrace=group(bars)
  cable(flatBrace,alloy,[[-.196,.985,-.352],[-.15,1.025,-.352],
    [0,1.031,-.352],[.15,1.025,-.352],[.196,.985,-.352]],.008)
  guard.visible=brace.visible=flatBrace.visible=false
  const tintKit=painter(rust,rubber,gold,glove,barPaint)
  const rainResponse = rainFinish([rust, rubber, rearRubber, barPaint], [glove, jersey, suit, pants])
  function colorize(kit=[]) {
    tintKit(kit)
    const model = modelIndex(kit)
    for (let i=0;i<chassis.length;i++) chassis[i].visible = model===i
    const style = barIndex(kit)
    handle = handlebars[style]
    dropControls.paint(barPaint,!!kit[7])
    for (let i=0;i<barSets.length;i++) barSets[i].visible = i===style
    brace.position.y = 1.025+handle.rise
    brace.scale.y = (.24+handle.width)/.24
    crowns.visible = model===2
    guard.scale.x = guard.scale.z = model===2 ? 1.26 : model===1 ? .79 : 1
    rearRubber.color.copy(rubber.color)
    guard.visible=!!kit[5]
    rear.scale.x=front.scale.x=kit[6]?1.22:1
    brace.visible=!!kit[7] && style!==1 && !handle.drop
    flatBrace.visible=!!kit[7] && style===1
  }
  const centre = V(), offset = V(), rotation = new T.Quaternion()
  return {
    root, colorize,
    hips: target => pelvis.getWorldPosition(target),
    pose(r, t, x, y, s, roll, turn, night, roadHeight) {
      if (night !== nightMode) {
        nightMode = night
        for (const m of surfaces) {
          m.emissive.copy(m.color).multiply(new T.Color(0.36, 0.52, 0.87))
          m.emissiveIntensity = night ? 0.33 : 0
        }
        led.emissiveIntensity = night ? 4 : 0
      }
      rainResponse(r)
      rubber.userData.mud.value = r.frontDirt || 0
      rearRubber.userData.mud.value = r.rearDirt || 0
      glove.userData.mud.value = r.handDirt || 0
      rust.userData.mud.value = r.dirt || 0
      const fallTime = r.fall
      if (handle.drop) dropControls.brake(r)
      else for(const {d,lever,line} of brakeSets[handlebars.indexOf(handle)]) {
        lever.rotation.y = -d*.29*((d<0 ? r.frontBrake : r.rearBrake)||0)
        line[0]=T.MathUtils.clamp(2*r.bar+.7*d*r.compression,-1,1)
      }
      const contacts = rig.solve(r, t, roadHeight, x, y, s, roll, turn)
      root.position.copy(rig.root.position)
      root.rotation.copy(rig.root.rotation)
      frame.position.y = -0.365
      fork.quaternion.copy(rig.fork)
      slider.position.copy(rig.slider)
      front.rotation.x = -r.travel / 0.365
      swing.rotation.x = -Math.asin((r.rearShock||0)/.458)
      coil.scale.y = T.MathUtils.clamp(1-2.8*(r.rearShock||0),.61,1.08)
      alignChain(r)
      rear.rotation.x = -(r.rearTravel ?? r.travel) / 0.365
      // The right crank is modelled pointing down. Match the cockpit and shadow
      // at phase zero (pedal aft), then rotate forward about -X.
      crank.rotation.x = -Math.PI / 2 - r.crank
      const { brace, bend, balance, turn: corner, tuck, gaze, shift, flex, sight, steady,
        stroke, heave, recoil } = posture(bodyMotion, r, t)
      const drive = Math.min(1, r.cadence / 7)*(1-brace)*(r.air || r.fall ? 0 : 1)
      const swingHip = drive*Math.sin(r.crank)
      const breath = Math.sin((r.time+fallTime)*3.8)
      const crouch = .095*bend+.061*flex+.054*brace+.035*tuck+.024*recoil
      hose[0] = T.MathUtils.clamp(.58*corner+.32*bend+.23*flutter(r)+.12*recoil,-1,1)
      // Hip travel is bounded by the saddle. Absorb the rest through the spine,
      // knees and elbows instead of lowering the shorts through the seat.
      pelvis.position.set(
        -.012*gaze-.021*balance-.027*corner+.013*swingHip,
        1.0695+Math.max(0,.045*heave+.011*drive*stroke*stroke-.023*bend-.016*flex),
        .239+.025*shift+.043*brace+.015*tuck+.072*Math.abs(r.pitch),
      )
      pelvis.rotation.set(-.22-.065*brace+.055*bend,.063*stroke-.026*corner,.055*swingHip+.039*corner)
      torso.position.copy(pelvis.position)
      torso.position.z-=.013+.011*brace
      torso.rotation.set(
        -.836-crouch-.038*shift-.049*heave-.061*(handle.drop?1:0)+.009*breath+.14*Math.abs(r.pitch),
        -.32*r.bar-.072*corner-.065*gaze-.046*stroke,
        -.026*swingHip+.107*corner+.055*balance,
      )
      waist(r,.17+.24*brace+.26*flex+.19*bend+.11*Math.abs(stroke))
      helmet.rotation.set(-torso.rotation.x - .15 - .105*sight - .035*brace - .032*bend-.018*recoil,
        -.78 * r.bar + (1-.48*steady)*(-.079*corner + .019*balance - .17*gaze), r.lean * .32 + .055 * corner)
      const release = T.MathUtils.smoothstep(fallTime, 0.08, 0.46)
      person.position.set(0,0,0)
      person.rotation.set(0,0,0)
      if (r.body) {
        // Rotate around the hips in world space, independent of the bike.
        const b=r.body, blend=T.MathUtils.smoothstep(fallTime,.08,.46)
        const floor=roadHeight.shell
        const y=Math.max(b.y, Math.max(floor(b.x,b.s),floor(b.x-.38,b.s),
          floor(b.x+.38,b.s),floor(b.x,b.s-.5),floor(b.x,b.s+.5))+.91)
        centre.set(b.x,y,-b.s)
        frame.worldToLocal(centre)
        rotation.setFromEuler(new T.Euler(b.angle,-r.heading,-r.dir*fallTime*2.1,'YXZ'))
        frame.getWorldQuaternion(person.quaternion).invert().multiply(rotation)
        rotation.copy(person.quaternion)
        person.quaternion.identity().slerp(rotation,blend)
        offset.set(0,1,0).applyQuaternion(person.quaternion)
        person.position.set(0,1,0).lerp(centre,blend).sub(offset)
      }
      for (const pose of limbs) pose(r, release)
      return contacts
    },
  }
}
