import { posture } from './posture.js'
import { navigation } from './gps.js'
import { foldPanel, flutter, rainFinish, finish, garment } from './equipment.js'
import { painter, modelIndex, handlebars, barIndex } from './kit.js'
import { dropBar } from './dropbar.js'
import * as T from 'three'
import { headAngle } from './trail.js'
import { batch } from './batch.js'
const vec = (...v) => new T.Vector3(...v)
export function bike() {
  const scene = new T.Scene(),
    cam = new T.PerspectiveCamera(172, 1, 0.05, 8)

  const root = new T.Group()
  scene.add(root)
  // Cockpit coordinates are pitched up 57 degrees for the helmet view.
  // The 65 degree head angle is measured against level ground.
  const pitch = (57 * Math.PI) / 180
  const axis = vec(0, Math.sin(headAngle - pitch), Math.cos(headAngle - pitch))
  const pivot = new T.Group(),
    steering = new T.Group(),
    lowers = new T.Group()
  root.add(pivot)
  pivot.position.set(0, -0.31, -0.12)
  pivot.add(steering)
  steering.position.copy(pivot.position).negate()
  steering.add(lowers)
  const key = new T.DirectionalLight(0xffecd4, 3.1)
  key.position.set(3, 5, -2)
  scene.add(key, new T.HemisphereLight(0xe7f3ff, 0xedc09e, 1.65))
  const fill = new T.DirectionalLight(0xe4f1ff, 0.84)
  fill.position.set(-2, 3, 4)
  scene.add(fill)
  function paint(color, metalness = 0.1, roughness = 0.62) {
    return new T.MeshStandardMaterial({ color, metalness, roughness })
  }
  const coal = finish(paint(0x222c34, 0.55, 0.38), 'carbon'),
    rubber = finish(paint(0x2e3031, 0, 0.95), 'grip'),
    alloy = finish(paint(0x8c918e, 0.74, 0.29), 'brushed'),
    orange = paint(0xc48235, 0.56, 0.39),
    glove = finish(paint(0x695740, 0, 0.94), 'glove'),
    fabric = finish(paint(0x62523f, 0, 0.98), 'cloth'),
    jacket = finish(paint(0x2d4143, 0, 0.98), 'sleeve'),
    cuff = finish(paint(0x282c30, 0, 0.93), 'cuff'),
    gold = paint(0xba8038, 0.77, 0.28)
  const framePaint = finish(paint(0x222c34,.55,.38),'carbon')
  const tyrePaint = finish(paint(0x2e3031,0,.95),'tyre')
  const barPaint = finish(paint(0x222c34,.55,.38),'carbon')
  const tintKit = painter(framePaint,tyrePaint,gold,glove,barPaint)
  let mount = steering
  function part(geo, m, p, parent = mount) {
    const o = new T.Mesh(geo, m)
    o.position.set(...p)
    parent.add(o)
    return o
  }
  function rod(a, b, r, m, r2 = r, parent) {
    const v = vec(...b).sub(vec(...a))
    const o = part(
      new T.CylinderGeometry(r2, r, v.length(), 22, Math.max(1, Math.ceil(v.length() * 10))),
      m,
      a,
      parent,
    )
    o.position.addScaledVector(v, 0.5)
    o.quaternion.setFromUnitVectors(vec(0, 1, 0), v.normalize())
    return o
  }
  function hose(points, r, m, parent = mount) {
    return part(
      new T.TubeGeometry(new T.CatmullRomCurve3(points.map((p) => vec(...p))), 28, r, 12),
      m,
      [0, 0, 0],
      parent,
    )
  }
  const controls = []
  const body = {}
  // Rotate the sleeve about the wrist, leaving glove and brake linkage on the grip.
  function sleeve(mesh, side, x, y, z) {
    const wrist = new T.Group()
    wrist.position.set(side * x, y, z)
    mesh.parent.add(wrist)
    wrist.add(mesh)
    mesh.position.copy(wrist.position).negate()
    const crease = foldPanel(mesh,32,'cuff')
    controls.push((r) => {
      const flex = .09*body.bend+.048*body.brace+.046*body.tuck+.06*body.flex+.025*body.shift+
        .018*body.recoil+.014*body.heave-.011*side*body.stroke
      crease(.13+2.8*flex+.56*flutter(r,side)+.12*side*body.turn)
      wrist.rotation.set(-flex, side * flex + .055 * body.turn + .022*body.gaze,
        side * .42 * flex + .06 * body.turn - .038 * body.balance)
    })
  }
  const fingerFabric = finish(paint(0x483f33, 0, 0.92), 'finger')
  // Dropouts sit ahead of the steering axis, not on its centreline.
  const hub = new T.Group()
  lowers.add(hub)
  hub.position.set(0, -0.322, -0.674)
  hub.rotation.x = pitch
  const wheel = new T.Group()
  hub.add(wheel)
  wheel.scale.setScalar(0.755)
  part(new T.TorusGeometry(0.49, 0.058, 16, 80).rotateY(Math.PI / 2), tyrePaint, [0, 0, 0], wheel)
  const tread = new T.InstancedMesh(new T.BoxGeometry(0.026, 0.021, 0.033), tyrePaint, 240)
  const temp = new T.Object3D()
  for (let j = 0; j < 240; j++) {
    const k = (j % 3) - 1,
      a = ((j / 3) * Math.PI) / 40,
      b = 0.548 - k * k * 0.009
    temp.position.set(k * 0.035, b * Math.cos(a), b * Math.sin(a))
    temp.rotation.set(a, k * 0.28, -k * 0.52)
    temp.updateMatrix()
    tread.setMatrixAt(j, temp.matrix)
  }
  wheel.add(tread)
  rod([0, -0.3, -0.07], [0, -0.27, 0.16], 0.057, framePaint, 0.054, root)
  rod([0, -1.84, 0.89], [0, -0.29, 0.032], 0.066, jacket, 0.071, root)
  rod([0, -0.76, 0.27], [0, -0.53, 0.166], 0.08, framePaint, 0.078, root)
  // Low-profile headset with chamfered retaining ring and recessed socket.
  rod([0, -0.27, 0.16], [0, -0.257, 0.257], 0.05, coal, 0.042)
  rod([0, -0.257, 0.257], [0, -0.256, 0.264], 0.043, alloy)
  rod([0, -0.256, 0.264], [0, -0.255, 0.27], 0.041, rubber, 0.037)
  rod([0, -0.255, 0.27], [0, -0.255, 0.273], 0.014, alloy)
  part(new T.CylinderGeometry(0.008, 0.008, 0.005, 6), rubber, [0, -0.255, 0.275]).rotation.x =
    Math.PI / 2
  rod([0, -0.26, 0.25], [0, -0.392, 0.13], 0.046, coal)
  rod([0, -0.392, 0.13], [0, -0.392, -0.04], 0.075, coal)
  rod([-0.059, -0.392, 0.125], [0.059, -0.392, 0.125], 0.05, coal)
  for (const x of [-0.039, 0.039])
    for (const y of [-0.414, -0.37]) rod([x, y, 0.16], [x, y, 0.177], 0.011, alloy)
  rod([0, -0.31, -0.12], [0, -0.3, -0.07], 0.06, coal)
  rod([-0.11, -0.322, -0.674], [0.11, -0.322, -0.674], 0.026, alloy, 0.026, lowers)
  const grips = []
  const tubes = handlebars.filter(h=>!h.drop).map(() => {
    const tube = new T.Group()
    steering.add(tube)
    return tube
  })
  for (const d of [-1, 1]) {
    const p = (x, y, z) => [d * x, y, z]
    rod(p(0.098, -0.31, -0.12), p(0.098, -0.366, -0.52), 0.039, gold)
    rod(p(0.098, -0.342, -0.35), p(0.098, -0.378, -0.594), 0.052, coal, 0.04, lowers)
    rod(p(0.098, -0.378, -0.594), p(0.098, -0.322, -0.674), 0.04, coal, 0.035, lowers)
    rod(p(0.098, -0.34, -0.33), p(0.098, -0.344, -0.36), 0.056, orange, 0.056, lowers)
    rod(p(0, -0.31, -0.12), p(0.105, -0.31, -0.12), 0.054, coal)
    rod(p(0.102, -0.31, -0.12), p(0.102, -0.335, -0.065), 0.047, coal)
    rod(p(0.102, -0.335, -0.065), p(0.102, -0.34, -0.05), 0.034, d === 1 ? orange : alloy)
    for (const [i,tube] of tubes.entries()) {
      const {dx,dy} = handlebars[i]
      const path = [
        [p(0,-.392,0),p(.22,-.388,0),p(.43,-.32,.035),p(.87,-.32,.14)],
        [p(0,-.392,0),p(.19,-.392,.003),p(.43+dx,-.392,.035),p(.87+dx,-.392,.14)],
        [p(0,-.392,0),p(.177,-.392,0),p(.241,-.367,.005),p(.366,-.238,.02),
          p(.43+dx,-.32+dy,.035),p(.87+dx,-.32+dy,.14)],
      ][i]
      hose(path,[.031,.026,.035][i],barPaint,tube)
      hose([p(.51+dx,-.31+dy,.04),p(.4+dx,-.245+dy,-.26),p(.11,-.21,-.4),
        p(-.18,-.28,-.33),p(-.026,-.37,-.06)],.008,rubber,tube)
      hose([p(.58+dx,-.32+dy,.04),p(.4+dx,-.325+dy,-.26),p(.06,-.36,-.39),
        p(-.032,-.376,-.09)],.006,coal,tube)
    }
    // Move each glove, lever and brake pivot as a rigid assembly.
    const grip = new T.Group()
    steering.add(grip)
    grips.push({grip,d})
    mount = grip
    for (const x of [0.115, 0.145, 0.48, 0.54, 0.62, 0.86]) {
      rod(
        p(x, -0.32 - (x < 0.2 ? 0.071 : 0), x < 0.2 ? 0 : (x - 0.3) * 0.24),
        p(x + 0.014, -0.32 - (x < 0.2 ? 0.071 : 0), x < 0.2 ? 0 : (x - 0.3) * 0.24 + 0.003),
        x < 0.2 ? 0.036 : 0.047,
        x === 0.62 || x === 0.145 ? orange : alloy,
        undefined, x < .2 ? steering : grip,
      )
    }
    rod(p(0.61, -0.32, 0.077), p(0.91, -0.32, 0.15), 0.052, rubber)
    rod(p(0.46, -0.32, 0.048), p(0.59, -0.32, 0.078), 0.054, coal)
    rod(p(0.5, -0.32, 0.046), p(0.54, -0.228, -0.065), 0.036, coal)
    // Split bar clamp, machined edges and recessed fasteners.
    for (const x of [0.467, 0.565]) {
      const z = 0.048 + (x - 0.46) * 0.23
      rod(p(x, -0.32, z), p(x + 0.006, -0.32, z + 0.0014), 0.0555, x < 0.5 ? gold : rubber)
    }
    mount = steering
    for (let j = -3; j <= 3; j++) {
      const a = j * 0.29
      rod(
        p(0.102 + 0.019 * Math.sin(a), -0.34 + 0.019 * Math.cos(a), -0.049),
        p(0.102 + 0.03 * Math.sin(a), -0.34 + 0.03 * Math.cos(a), -0.049),
        0.0018,
        rubber,
      )
    }
    mount = grip
    const lever = new T.Group()
    grip.add(lever)
    lever.position.set(...p(0.537, -0.232, -0.055))
    const hinge = vec(0, -d * 0.75, -d * 0.6614).normalize()
    const stroke = 0.54
    hose(
      [
        p(0, 0, 0),
        p(0.047, 0.025, 0.011),
        p(0.136, 0.023, 0.056),
        p(0.206, 0.026, 0.07),
        p(0.225, 0.039, 0.074),
      ],
      0.013,
      alloy,
      lever,
    )
    rod(p(0.537, -0.232, -0.076), p(0.537, -0.232, -0.033), 0.021, coal)
    rod(p(0.537, -0.232, -0.033), p(0.537, -0.232, -0.027), 0.011, alloy)
    for (let j = 0; j < 5; j++) {
      const x = 0.587 + j * 0.009
      rod(
        p(x, -0.32, 0.073 + 0.24 * (x - 0.61)),
        p(x + 0.004, -0.32, 0.074 + 0.24 * (x - 0.61)),
        0.054,
        rubber,
      )
    }
    rod(p(0.48, -0.286, 0.079), p(0.48, -0.285, 0.098), 0.013, alloy)
    rod(p(0.48, -0.286, 0.098), p(0.48, -0.285, 0.1), 0.006, rubber)
    // Reservoir cap, bleed screw and reach adjuster stay on the grip.
    part(new T.BoxGeometry(.084,.035,.058),coal,p(.492,-.265,.036)).rotation.z=d*.14
    rod(p(.492,-.254,.034),p(.492,-.242,.034),.022,alloy)
    rod(p(.492,-.242,.034),p(.492,-.239,.034),.014,rubber)
    rod(p(.537,-.232,-.027),p(.537,-.232,-.018),.014,orange)
    part(new T.CylinderGeometry(.007,.007,.004,6),rubber,p(.537,-.232,-.018)).rotation.x=Math.PI/2
    const shell = (rings, mat, ripple) => part(garment(d, rings, ripple), mat, [0, 0, 0])
    sleeve(shell(
      [
        [1.65, -1.32, 0.968, 0.225, 0.218],
        [1.25, -0.886, 0.652, 0.18, 0.16],
        [1.056, -0.664, 0.471, 0.161, 0.145],
        [0.925, -0.535, 0.347, 0.122, 0.113],
        [0.87, -0.48, 0.308, 0.095, 0.094],
      ],
      jacket,
      1,
    ), d, .87, -.48, .308)
    shell(
      [
        [0.965, -0.576, 0.382, 0.126, 0.116],
        [0.958, -0.569, 0.377, 0.148, 0.137],
        [0.94, -0.551, 0.362, 0.149, 0.136],
        [0.906, -0.515, 0.334, 0.135, 0.124],
        [0.866, -0.473, 0.298, 0.119, 0.115],
        [0.85, -0.456, 0.277, 0.112, 0.109],
        [0.845, -0.451, 0.272, 0.087, 0.081],
      ],
      cuff,
      0.1,
    )
    shell(
      [
        [0.898, -0.505, 0.329, 0.087, 0.083],
        [0.828, -0.43, 0.26, 0.099, 0.092],
        [0.777, -0.36, 0.197, 0.135, 0.099],
        [0.749, -0.314, 0.143, 0.127, 0.068],
        [0.742, -0.292, 0.112, 0.103, 0.035],
        [0.742, -0.286, 0.092, 0.05, 0.002],
      ],
      glove,
      0.33,
    )
    // Full-finger glove. The three outer fingers stay wrapped around the grip.
    hose(
      [p(0.767, -0.37, 0.197), p(0.692, -0.38, 0.177), p(0.652, -0.37, 0.124), p(0.665, -0.343, 0.084)],
      0.041,
      fingerFabric,
    )
    for (let j = 0; j < 3; j++) {
      const x = 0.699 + j * 0.052,
        z = 0.129 + j * 0.013,
        y = -0.284 - j * 0.009
      hose(
        [
          p(x + 0.012, y - 0.074, z + 0.034),
          p(x, y + 0.021, z + 0.054),
          p(x - 0.004, y + 0.05, z + 0.008),
          p(x, y + 0.029, z - 0.056),
          p(x + 0.006, y - 0.034, z - 0.07),
          p(x + 0.003, y - 0.08, z - 0.037),
        ],
        0.029 - j * 0.001,
        fingerFabric,
      )
    }
    // Bend the index around the blade. The knuckle stays in the palm.
    const fingers = new T.Group()
    grip.add(fingers)
    function indexShape(amount) {
      const touch = vec(...p(0.125, 0.024, 0.052))
        .applyAxisAngle(hinge, stroke * amount)
        .add(lever.position)
      const points = [
        vec(...p(0.716, -0.355, 0.176)),
        vec(...p(0.66, -0.263, 0.167)),
        vec(...p(0.657, -0.208 - 0.025 * amount, 0.104 + 0.017 * amount)),
        touch.clone().add(vec(0, 0.035, 0.016)),
        touch.clone().add(vec(0, 0.017, -0.028)),
        touch.clone().add(vec(0, -0.027, -0.026)),
      ]
      const path = new T.CatmullRomCurve3(points)
      const tube = new T.TubeGeometry(path, 32, 0.029, 12)
      const pos = tube.attributes.position
      for (let i = 0; i <= 32; i++) {
        const t = i / 32,
          c = path.getPointAt(t)
        const radius = (1.16 - 0.34 * t - 0.079 * Math.cos(4 * Math.PI * t)) * Math.min(1, (32 - i) / 2)
        for (let j = 0; j <= 12; j++) {
          const k = i * 13 + j,
            v = vec().fromBufferAttribute(pos, k).sub(c).multiplyScalar(radius).add(c)
          pos.setXYZ(k, v.x, v.y, v.z)
        }
      }
      tube.computeVertexNormals()
      return tube
    }
    const open = indexShape(0),
      closed = indexShape(1)
    for (const key of ['position', 'normal']) open.morphAttributes[key] = [closed.attributes[key]]
    const index = part(open, fingerFabric, [0, 0, 0], fingers)
    controls.push((r) => {
      const pull = d < 0 ? r.frontBrake : r.rearBrake
      lever.quaternion.setFromAxisAngle(hinge, stroke * pull)
      index.morphTargetInfluences[0] = pull
    })
    mount = steering
    batch(grip)
    rod(p(0.04, -0.39, 0.022), p(0.04, -0.38, 0.06), 0.048, coal)
    for (const y of [-0.365, -0.416]) rod(p(0.04, y, 0.06), p(0.04, y, 0.071), 0.011, alloy)
  }
  const canvas = document.createElement('canvas')
  const drawMap = navigation(canvas)
  const map = new T.CanvasTexture(canvas)
  map.colorSpace = T.SRGBColorSpace
  map.anisotropy = 2
  const computer = new T.Group()
  steering.add(computer)
  computer.rotation.x = -.41
  computer.position.set(0,-.264,.353)
  rod([0,-.257,.271],[0,-.288,.301],.029,coal,.037,steering)
  rod([0,-.288,.301],[0,-.271,.337],.054,rubber,.054,steering)
  computer.scale.set(1.24,1.32,1)
  const bezel = new T.Shape()
  bezel.moveTo(-0.071, -0.065)
  bezel.lineTo(0.071, -0.065)
  bezel.quadraticCurveTo(0.086, -0.065, 0.086, -0.05)
  bezel.lineTo(0.086, 0.05)
  bezel.quadraticCurveTo(0.086, 0.065, 0.071, 0.065)
  bezel.lineTo(-0.071, 0.065)
  bezel.quadraticCurveTo(-0.086, 0.065, -0.086, 0.05)
  bezel.lineTo(-0.086, -0.05)
  bezel.quadraticCurveTo(-0.086, -0.065, -0.071, -0.065)
  part(
    new T.ExtrudeGeometry(bezel, {
      depth: 0.034,
      bevelSize: 0.005,
      bevelThickness: 0.005,
      bevelSegments: 3,
    }),
    rubber,
    [0, 0, -0.017],
    computer,
  )
  part(
    new T.PlaneGeometry(0.153, 0.114, 12, 10),
    new T.MeshBasicMaterial({ map, toneMapped: false }),
    [0, 0, 0.026],
    computer,
  )
  for (const side of [-1,1]) {
    for (const y of [-.028,.028])
      part(new T.BoxGeometry(.009,.03,.017),coal,[side*.091,y,.003],computer)
    rod([side*.042,-.062,.021],[side*.064,-.062,.021],.0026,orange,.0026,computer)
  }
  batch(computer)
  const xc = new T.Group(), dh = new T.Group()
  steering.add(xc,dh)
  xc.visible = dh.visible = false
  for (const side of [-1,1]) {
    // Split stem on the trail bike. The grips and brake pivots stay fixed.
    rod([side*.025,-.269,.225],[side*.18,-.388,.01],.019,framePaint,.014,xc)
    rod([side*.18,-.388,.01],[side*.21,-.388,.01],.037,alloy,.037,xc)
    rod([side*.098,-.31,-.12],[side*.098,-.265,.19],.041,gold,.041,dh)
    rod([side*.098,-.265,.19],[side*.098,-.26,.222],.045,coal,.044,dh)
    rod([side*.098,-.26,.222],[side*.098,-.259,.232],.026,framePaint,.025,dh)
  }
  rod([-.136,-.27,.155],[.136,-.27,.155],.042,framePaint,.042,dh)
  part(new T.BoxGeometry(.342,.026,.202),coal,[0,-.287,-.154],dh).rotation.x=-.21
  const drops = new T.Group()
  drops.position.set(0,-.392,0)
  drops.rotation.x = pitch
  drops.scale.setScalar(2.32)
  steering.add(drops)
  const drop = dropBar(drops,{carbon:coal,alloy,rubber,hands:{glove,fingerFabric,cuff,jacket,sleeve}})
  drops.visible = false
  controls.push(drop.brake)
  for (const tube of tubes) batch(tube)
  batch(xc)
  batch(dh)
  batch(root)
  batch(steering)
  batch(lowers)
  // Knee guards enter the lower corners at the top of each power stroke.
  const guard = finish(paint(0x333737, 0, 0.98), 'cloth')
  const knees = [-1, 1].map((side) => {
    const leg = new T.Group()
    scene.add(leg)
    const pad = new T.SphereGeometry(1, 28, 18)
    part(pad, jacket, [0, -0.114, 0.028], leg).scale.set(0.112, 0.226, 0.14)
    part(pad, rubber, [0, 0, 0], leg).scale.set(0.108, 0.12, 0.114)
    // A flattened shell with raised horizontal ribs over the stretch sleeve.
    part(pad, guard, [0, 0.026, 0.046], leg).scale.set(0.095, 0.093, 0.083)
    for (const y of [0.032, 0.054, 0.076]) {
      const z = 0.046 + 0.083 * Math.sqrt(1 - ((y - 0.026) / 0.093) ** 2)
      hose(
        [
          [-0.066, y - 0.012, z - 0.025],
          [0, y, z],
          [0.066, y - 0.012, z - 0.025],
        ],
        0.006,
        rubber,
        leg,
      )
    }
    rod([-0.027, 0.1, 0.09], [0.027, 0.1, 0.09], 0.004, fabric, 0.004, leg)
    batch(leg)
    return (r, depth) => {
      const rise = side * Math.sin(r.crank)
      leg.position.set(
        side * (.235+.022*rise-.014*Math.max(0,-side*body.stroke))+.017*body.turn+.011*body.balance,
        -.531+.125*rise-.135*r.pitch+.023*body.bend-.018*body.heave,
        depth - 0.565 + 0.044 * side * Math.cos(r.crank),
      )
      leg.rotation.z = side * 0.18 - r.lean * 0.27
    }
  })
  const frameGuard=rod([0,-.75,.265],[0,-.55,.175],.087,orange,.085,root)
  const brace=rod([-.43,-.32,.035],[.43,-.32,.035],.018,alloy)
  const flatBrace = hose([[-.335,-.392,.035],[-.271,-.319,.034],
    [0,-.312,.034],[.271,-.319,.034],[.335,-.392,.035]],.016,alloy)
  flatBrace.visible=false
  const rainResponse = rainFinish([tyrePaint, framePaint, coal, barPaint, rubber, alloy], [fingerFabric, glove, jacket, fabric, cuff, guard])
  function colorize(kit=[]) {
    tintKit(kit)
    const model = modelIndex(kit)
    const style = barIndex(kit)
    const {dx,dy} = handlebars[style]
    for (let i=0;i<tubes.length;i++) tubes[i].visible = i===style
    drops.visible = !!handlebars[style].drop
    drop.paint(barPaint,!!kit[7])
    for (const {grip,d} of grips) {
      grip.visible = !drops.visible
      grip.position.set(dx*d,dy,0)
    }
    brace.position.y = -.32+dy
    brace.scale.y = (.43+dx)/.43
    xc.visible = model===1
    dh.visible = model===2
    fingerFabric.color.copy(glove.color).multiplyScalar(.94)
    frameGuard.visible=!!kit[5]
    wheel.scale.x=.755*(kit[6]?1.22:1)
    brace.visible=!!kit[7] && style!==1 && !drops.visible
    flatBrace.visible=!!kit[7] && style===1
  }
  function update(r, dt, aspect, shake, mode, route, night, head, pose) {
    if (pose) Object.assign(body,pose)
    else posture(body,r,route)
    cam.rotation.set(head.pitch, -head.yaw, head.roll, 'YXZ')
    cam.position.x = head.lateral
    rainResponse(r)
    tyrePaint.userData.mud.value = r.frontDirt
    fingerFabric.userData.mud.value = glove.userData.mud.value = r.handDirt || 0
    framePaint.userData.mud.value = coal.userData.mud.value = r.dirt
    const portrait = T.MathUtils.smoothstep(1.45 - aspect, 0, 1)
    const wide = Math.max(aspect - 1.65, 0)
    cam.position.z = [1.24, 1.09, 1.015][mode] + portrait * 0.55 + 0.29 * wide - head.forward
    for (const animate of knees) animate(r, cam.position.z)
    const pumping = shake * Math.min(1, r.cadence / 4)
    const tumble = T.MathUtils.smoothstep(r.fall, 0, 0.82)
    root.position.x = r.dir * tumble * 0.31
    root.rotation.y = r.dir * tumble * 0.13
    root.rotation.x =
      -r.pitch * 0.33 + r.terrainPitch * 0.47 - tumble * (r.flight?.noseFirst ? 0.24 : 0.12)
    root.position.y =
      0.42 * r.bump +
      (r.pitch < 0 ? -0.36 : 0.24) * r.pitch +
      0.013 * pumping * Math.cos(r.crank * 2) +
      [0, -0.006, 0.031][mode] -
      portrait * 0.89 +
      0.043 * wide +
      (-head.lift) -
      0.3 * r.compression - .24*r.rearShock
    root.rotation.z =
      -r.dir * tumble * 0.38 +
      0.041 * pumping * Math.sin(r.crank) -
      r.lean * 0.46 +
      shake * .035 * body.balance
    for (const animate of controls) animate(r)
    pivot.quaternion.setFromAxisAngle(axis, -r.bar)
    lowers.position.copy(axis).multiplyScalar(r.compression)
    wheel.rotation.x = -(r.travel / 0.365) % (Math.PI * 2)
    if (drawMap(route, r, night)) map.needsUpdate = true
  }
  return { scene, cam, update, key, colorize }
}
