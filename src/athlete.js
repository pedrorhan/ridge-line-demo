import { bikeSupport } from './support.js'
import { painter, modelIndex, handlebars, barIndex } from './kit.js'
import { dropBar } from './dropbar.js'
import * as T from 'three'
import { batch } from './batch.js'
import { finish } from './equipment.js'
function fabric(color) {
  const m = paint(color, 0.92)
  m.onBeforeCompile = (shader) => {
    shader.vertexShader =
      'varying vec3 threadPos;\n' +
      shader.vertexShader.replace(
        '#include <begin_vertex>',
        '#include <begin_vertex>\nthreadPos=position;',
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
   diffuseColor.rgb*=.94+.145*(grain-.5)-.12*pow(max(0.,seam),10.);
   `,
      )
  }
  m.customProgramCacheKey = () => 'rider-weave'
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
  up = V(0, 1, 0),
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
  mesh(g, new T.TubeGeometry(new T.CatmullRomCurve3(pts.map((p) => V(...p))), 28, r, 7), m)
}
// Elliptical cross-sections with independent sagittal offsets.
function shape(g, m, rows) {
  const p = [],
    uv = [],
    idx = [],
    N = 28
  const cloth = m.customProgramCacheKey() === 'rider-weave' && rows.length > 3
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
      const fold = cloth
        ? 0.0009 * Math.sin(32 * y + 4 * Math.cos(a + y * 7)) +
          0.00075 * Math.sin(57 * y + 4 * Math.sin(a * 2 + 8 * y))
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
  return mesh(g, geo, m)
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
  const bend=[0,.648,-.058]
  rod(dh, rust, bb, head, .052, .065, 24)
  rod(dh, rust, bb, [0,.674,.2], .036, .028)
  rod(dh, carbon, [0,.668,.2], seat, .022)
  rod(dh, rust, [0,.607,.179], bend, .029, .039)
  rod(dh, rust, bend, [0,.916,-.327], .039, .046)
  rod(dh, carbon, [0,.713,.216], [0,.635,.026], .018, .026)
  rod(dh, black, [0,.628,.026], [0,.389,.067], .023)
  for(let i=0;i<10;i++)
    ring(dh, gold, 0,.589-.017*i,.033+.003*i,.033,.005).rotation.set(-.17,0,0)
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
  for (const g of [...chassis,crowns]) batch(g)
  for (const d of [-1, 1]) {
    marking(enduro, 'SIRT HATTI', '#231f1d', d * 0.05, 0.604, -0.125, 0.384, 0.067, d * 0.847)
    rod(frame, carbon, [d * 0.038, 0.352, 0.103], [d * 0.038, 0.424, 0.037], 0.014)
    rod(frame, alloy, [0, 0.345, 0.106], [d * 0.083, 0.345, 0.106], 0.032)
    rod(frame, gold, [d * 0.083, 0.345, 0.106], [d * 0.086, 0.345, 0.106], 0.018)
    const drop = [d * 0.063, 0.365, 0.54]
    rod(links, carbon, [d * 0.034, 0.38, 0.082], drop, 0.021, 0.012)
    rod(frame, carbon, drop, [d * 0.034, 0.656, 0.18], 0.013, 0.02)
    rod(frame, alloy, [0, 0.65, 0.18], [d * 0.047, 0.65, 0.18], 0.013)
    oval(slider, carbon, d * 0.058, 0.713, -0.426, 0.028, 0.012, 0.029)
    oval(bars, gold, d * 0.058, 0.961, -0.31, 0.018, 0.008, 0.017)
    rod(bars, gold, [d * 0.058, 0.94, -0.32], [d * 0.058, 0.595, -0.481], 0.017)
    rod(slider, carbon, [d * 0.058, 0.713, -0.426], [d * 0.058, 0.355, -0.601], 0.024, 0.019)
    rod(slider, rust, [d * 0.058, 0.634, -0.463], [d * 0.058, 0.495, -0.529], 0.0245)
    rod(slider, carbon, [d * 0.058, 0.37, -0.59], [d * 0.058, 0.365, -0.64], 0.022)
    rod(bars, carbon, [0, 0.935, -0.327], [d * 0.068, 0.935, -0.327], 0.026)
  }
  let handle = handlebars[0]
  let dropControls
  const barSets = handlebars.map(({width,rise},i)=>{
    const set = group(bars)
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
      rod(set,alloy,end(.217,1.022,-.35),end(.319,1.009,-.409),.006)
      cable(set,black,[end(.213,1.024,-.357),end(.135,.974,-.503),
        [-d*.073,.859,-.45],[0,.834,-.369]])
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
  rod(frame, black, [0.075, 0.365, 0.54], [0.075, 0.231, 0.592], 0.014)
  ring(frame, carbon, 0.075, 0.231, 0.592, 0.024, 0.008)
  for (const y of [0.271, 0.417])
    rod(frame, alloy, [0.065, y, 0.106], [0.065, y > 0.3 ? 0.414 : 0.209, y > 0.3 ? 0.54 : 0.592], 0.003)
  const crank = group(frame, 0, 0.344, 0.106)
  rod(crank, alloy, [-0.095, 0, 0], [0.095, 0, 0], 0.018)
  const person = group(frame),
    torso = group(person),
    helmet = group(torso, 0, 0.68, -0.045)
  shape(torso, jersey, [
    [-0.06, 0.11, 0.09],
    [0, 0.17, 0.125],
    [0.095, 0.159, 0.115],
    [0.17, 0.156, 0.106],
    [0.25, 0.17, 0.113],
    [0.39, 0.198, 0.132],
    [0.485, 0.211, 0.114],
    [0.512, 0.184, 0.088],
    [0.542, 0.073, 0.07],
    [0.544, 0, 0],
  ])
  oval(torso, pants, 0, 0.002, 0, 0.178, 0.123, 0.132)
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
        [d * 0.151, 0.309, -0.081],
        [d * 0.13, 0.467, -0.089],
        [d * 0.119, 0.505, 0.02],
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
  box(torso, bone, 0, 0.303, 0.208, 0.087, 0.013, 0.006)
  // Full-face shell, projecting peak, mirrored goggles and chin guard.
  oval(helmet, black, 0, 0, 0, 0.122, 0.148, 0.144)
  shape(helmet, bone, [
    [-0.077, 0.119, 0.123, 0.018],
    [0.006, 0.14, 0.156, 0.014],
    [0.076, 0.137, 0.164, 0.007],
    [0.123, 0.109, 0.126],
    [0.15, 0.064, 0.079],
    [0.16, 0, 0],
  ])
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
  function segment(material, rows) {
    const part = group(person)
    shape(part, material, rows)
    return (a, b) => {
      part.position.copy(a)
      const line = b.clone().sub(a)
      part.scale.y = line.length()
      part.quaternion.setFromUnitVectors(up, line.normalize())
    }
  }
  for (const d of [-1, 1]) {
    rod(crank, carbon, [d * 0.093, 0, 0], [d * 0.093, -d * 0.17, 0], 0.019, 0.014)
    const hand = group(person)
    oval(hand, glove, 0, 0, 0, 0.061, 0.043, 0.056)
    oval(hand, black, 0, -0.015, 0, 0.059, 0.031, 0.057)
    for (let j = 0; j < 4; j++)
      oval(hand, glove, d * (-0.038 + 0.022 * j), -0.026, -0.033, 0.013, 0.027, 0.019)
    batch(hand)
    const foot = group(person),
      knee = group(person),
      elbow = group(person)
    box(foot, carbon, 0, -0.015, 0, 0.115, 0.024, 0.102)
    oval(foot, black, 0, 0.017, 0.035, 0.059, 0.021, 0.139)
    oval(foot, pants, 0, 0.051, 0.035, 0.058, 0.049, 0.134)
    box(foot, black, 0, 0.012, 0.044, 0.111, 0.02, 0.198)
    oval(foot, black, 0, 0.083, 0.086, 0.054, 0.045, 0.059)
    for (let i = 0; i < 4; i++)
      rod(foot, black, [-0.036, 0.087, -0.027 + i * 0.021], [0.036, 0.09, -0.016 + i * 0.021], 0.004)
    oval(foot, carbon, 0, 0.046, -0.052, 0.054, 0.034, 0.047)
    for (let j = 0; j < 3; j++)
      box(foot, bone, d * 0.057, 0.047, 0.022 + j * 0.015, 0.004, 0.025, 0.005).rotation.x = -0.46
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
    oval(elbow, jersey, 0, 0, 0, 0.063, 0.061, 0.063)
    const thigh = segment(pants, [
      [-0.11, 0.064, 0.07],
      [0, 0.091, 0.099],
      [0.21, 0.099, 0.096],
      [0.46, 0.094, 0.088],
      [0.65, 0.085, 0.09],
      [0.73, 0.088, 0.09],
      [0.78, 0.088, 0.087],
      [0.8, 0.07, 0.072],
      [1, 0.066, 0.066],
    ])
    const calf = segment(pants, [
      [0, 0.071, 0.072],
      [0.19, 0.068, 0.071],
      [0.4, 0.067, 0.065],
      [0.7, 0.049, 0.046],
      [1, 0.041, 0.044],
    ])
    const sleeve = segment(jersey, [
      [-0.24, 0, 0],
      [-0.17, 0.06, 0.06],
      [0, 0.086, 0.085],
      [0.32, 0.078, 0.073],
      [0.59, 0.071, 0.068],
      [0.86, 0.063, 0.066],
      [1, 0.06, 0.06],
    ])
    const arm = segment(jersey, [
      [0, 0.058, 0.057],
      [0.29, 0.064, 0.059],
      [0.6, 0.052, 0.053],
      [0.96, 0.043, 0.04],
      [1, 0.037, 0.037],
    ])
    const stripe = segment(bone, [
      [0.51, 0.077, 0.074],
      [0.54, 0.076, 0.073],
    ])
    const sock = segment(black, [
      [0.69, 0.056, 0.056],
      [0.97, 0.046, 0.048],
    ])
    const hem = segment(black, [
      [0.69, 0.089, 0.092],
      [0.77, 0.09, 0.091],
    ])
    const band = segment(patch, [
      [0.38, 0.079, 0.077],
      [0.5, 0.077, 0.074],
    ])
    const cuff = segment(black, [
      [0.77, 0.052, 0.051],
      [0.97, 0.045, 0.046],
    ])
    limbs.push((r, release) => {
      const pedal = V(d * 0.136, -d * 0.17, 0)
        .applyQuaternion(crank.quaternion)
        .add(crank.position)
      pedal.lerp(V(d * 0.28, 0.38 + d * 0.22, 0.47 + 0.18 * d), release)
      foot.position.copy(pedal)
      foot.rotation.x = 0.08 * d * Math.sin(r.crank)
      const ankle = pedal.clone().add(V(0, 0.084, 0.083)),
        hip = torso.position.clone().add(V(0.095 * d, 0, 0))
      const k = joint(hip, ankle, V(0.15 * d, 0, -1), 0.436, 0.439)
      knee.position.copy(k)
      thigh(hip, k)
      calf(k, ankle)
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
      if (handle.drop) hand.rotateY(d*1.4*(1-release))
      hand.rotateX(-0.95 * release)
      const e = joint(shoulder, wrist, V(d, 0.13, 0.95), 0.305, 0.289)
      elbow.position.copy(e)
      sleeve(shoulder, e)
      stripe(shoulder, e)
      band(shoulder, e)
      arm(e, wrist)
      cuff(e, wrist)
    })
  }
  for (const g of [frame, bars, helmet, torso, slider, crank]) batch(g)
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
    pose(r, t, x, y, s, roll, turn, night, roadHeight) {
      if (night !== nightMode) {
        nightMode = night
        for (const m of surfaces) {
          m.emissive.copy(m.color).multiply(new T.Color(0.36, 0.52, 0.87))
          m.emissiveIntensity = night ? 0.33 : 0
        }
        led.emissiveIntensity = night ? 4 : 0
      }
      rubber.userData.mud.value = r.frontDirt || 0
      rearRubber.userData.mud.value = r.rearDirt || 0
      glove.userData.mud.value = rust.userData.mud.value = r.dirt || 0
      const fallTime = r.fall
      if (handle.drop) dropControls.brake(r)
      const contacts = rig.solve(r, t, roadHeight, x, y, s, roll, turn)
      root.position.copy(rig.root.position)
      root.rotation.copy(rig.root.rotation)
      frame.position.y = -0.365
      fork.quaternion.copy(rig.fork)
      slider.position.copy(rig.slider)
      front.rotation.x = -r.travel / 0.365
      swing.rotation.x = -Math.asin((r.rearShock||0)/.458)
      rear.rotation.x = -(r.rearTravel ?? r.travel) / 0.365
      // The right crank is modelled pointing down. Match the cockpit and shadow
      // at phase zero (pedal aft), then rotate forward about -X.
      crank.rotation.x = -Math.PI / 2 - r.crank
      const pump = Math.min(1, r.cadence / 6)
      torso.position.set(
        0.022 * pump * Math.sin(r.crank),
        1.015 + 0.014 * pump * Math.cos(2 * r.crank) - 0.07 * r.landing + 0.046 * r.pitch,
        0.234 + (r.pitch < 0 ? -0.38 : 0.28) * r.pitch,
      )
      torso.rotation.set(
        -0.79 - 0.06 * r.landing + (r.pitch < 0 ? -0.27 : 0.15) * r.pitch,
        -0.35 * r.bar,
        0.048 * pump * Math.sin(r.crank),
      )
      helmet.rotation.set(-torso.rotation.x - 0.15, -0.78 * r.bar, r.lean * 0.32)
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
