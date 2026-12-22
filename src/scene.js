import { rockfall } from './nature.js'
import { bikeSupport } from './support.js'
import { athlete } from './athlete.js'
import { course } from './course.js'
import { weather } from './weather.js'
import * as T from 'three'
import { RoomEnvironment } from './RoomEnvironment.js'
import { landscape } from './land.js'
import { lens } from './lens.js'
import { contact } from './contact.js'
import { bike } from './bike.js'
import { clamp, headAngle } from './trail.js'
export function createView(canvas) {
  const renderer = new T.WebGLRenderer({ canvas, antialias: true, powerPreference: 'high-performance' })
  renderer.autoClear = false
  renderer.shadowMap.type = T.PCFSoftShadowMap
  const optics = lens()
  const cockpit = bike(),
    cam = new T.PerspectiveCamera(75, 1, 0.048, 5200)
  optics.bind(cockpit.scene)
  const pmrem = new T.PMREMGenerator(renderer),
    room = new RoomEnvironment()
  const env = pmrem.fromScene(room, 0.04)
  room.dispose()
  pmrem.dispose()
  let needsBinding, updateCourse, world, land, t, key, q, ratio, updateContact
  let lamp, particles, stones
  const cockpitLights = cockpit.scene.children.filter((o) => o.isLight && o !== cockpit.key)
  const intensities = cockpitLights.map((o) => o.intensity)
  let model, roadHeight, ghost, tint
  const rig = bikeSupport()
  function contacts(r) {
    if (!r.fall && !r.air && roadHeight) return rig.solve(r, t, roadHeight)
  }
  function change(route, quality, season, period) {
    roadHeight = null
    ghost?.root.removeFromParent()
    model?.root.removeFromParent()
    if (world) {
      const resources = new Set([land.printsMap])
      world.traverse((o) => {
        if (o.geometry) resources.add(o.geometry)
        if (o.material) resources.add(o.material)
        if (o.material?.map) resources.add(o.material.map)
        if (o.isInstancedMesh) resources.add(o)
      })
      resources.forEach((o) => o.dispose())
      key.dispose()
      lamp?.dispose()
    }
    t = route
    cam.far = t.i >= 4 ? 27000 : 5200
    cam.updateProjectionMatrix()
    world = new T.Scene()
    const night = period === 3
    lamp = night ? new T.SpotLight(0xfff6e5, 46, 42, 0.63, 0.83, 1.72) : null
    if (lamp) {
      lamp.castShadow = true
      lamp.shadow.camera.near = 0.42
      lamp.shadow.bias = -0.00018
      lamp.shadow.normalBias = 0.012
      world.add(lamp, lamp.target)
    }
    stones = rockfall(world, t)
    particles = weather(world, season, night, lamp)
    land = landscape(world, t, season, period, lamp)
    updateContact = contact(world, t, season)
    key = new T.DirectionalLight([0xffd0a0, 0xffebcf, 0xffab73, 0x9cbfff][period], night ? 0.23 : 2.42)
    key.castShadow = !night
    Object.assign(key.shadow.camera, { left: -13, right: 13, top: 13, bottom: -13, near: 0.1, far: 85 })
    key.shadow.camera.updateProjectionMatrix()
    key.shadow.bias = -0.00042
    key.shadow.normalBias = 0.018
    world.add(key, key.target, new T.HemisphereLight(0xe7f5ff, 0xce8a68, night ? 0.19 : 1.6))
    updateCourse = course(world, t, period)
    configure(quality)
  }
  // Limit fragment cost on Retina/4K displays. Only sustained misses trigger
  // another resize. Pause, menu and tab-switch frames do not enter the sample.
  let ceiling, scale, elapsed, misses, stable
  function pace(dt) {
    if (dt <= 0 || dt >= 0.1) return
    elapsed += dt
    if (dt > 0.023) misses++
    if (elapsed < 0.75) return
    stable = misses === 0 ? stable + elapsed : 0
    let next = scale
    if (misses >= 5) next = Math.max(ceiling * 0.7, scale * 0.87)
    else if (stable > 8) {
      next = Math.min(ceiling, scale * 1.05)
      stable = 0
    }
    if (next !== scale) renderer.setPixelRatio((scale = next))
    elapsed = misses = 0
  }
  function configure(quality) {
    q = quality
    ratio = innerWidth / innerHeight
    const budget = [1000000, 1400000, 1850000][q]
    ceiling = Math.min(devicePixelRatio, [1, 1.5, 2][q], Math.sqrt(budget / (innerWidth * innerHeight)))
    scale = ceiling
    elapsed = misses = stable = 0
    renderer.setPixelRatio(scale)
    renderer.setSize(innerWidth, innerHeight, false)
    needsBinding = true
    renderer.toneMapping = q ? T.ACESFilmicToneMapping : T.NoToneMapping
    renderer.shadowMap.enabled = q > 0
    const size = q === 2 ? 2048 : 1024
    if (key.shadow.mapSize.x !== size) {
      key.shadow.map?.dispose()
      key.shadow.map = null
      key.shadow.mapSize.set(size, size)
    }
    if (lamp && lamp.shadow.mapSize.x !== size / 2) {
      lamp.shadow.map?.dispose()
      lamp.shadow.map = null
      lamp.shadow.mapSize.set(size / 2, size / 2)
    }
    world.environmentIntensity = lamp ? 0.04 : 1
    cockpitLights.forEach((l, i) => (l.intensity = intensities[i] * (lamp ? 0.21 : 1)))
    cockpit.key.intensity = lamp ? 0.66 : q ? 3.2 : 2.75
    cockpit.scene.environmentIntensity = lamp ? 0.085 : 0.66
    cockpit.key.color.copy(key.color)
    cockpit.key.position.copy(land.sun)
    cockpit.scene.environment = world.environment = q ? env.texture : null
  }
  const rollout = {}
  // Same articulated bike and terrain solver as cinema, without contact prints or shadows.
  function drawGhost(g, lead) {
    if (!ghost) {
      ghost = athlete()
      tint = new T.ShaderMaterial({
        transparent: true,
        depthWrite: false,
        uniforms: { fade: { value: 0 } },
        vertexShader: `
          varying float rim;
          void main(){
            vec4 p=modelViewMatrix*vec4(position,1.);
            rim=1.-abs(dot(normalize(normalMatrix*normal),normalize(p.xyz)));
            gl_Position=projectionMatrix*p;
          }`,
        fragmentShader: `
          uniform float fade;
          varying float rim;
          void main(){
            float edge=smoothstep(.25,.95,rim);
            gl_FragColor=vec4(mix(vec3(.035,.55,.77),vec3(.78,1.,1.),edge),fade*(.22+.46*edge));
          }`,
      })
      ghost.root.traverse((o) => {
        if (o.isMesh) {
          o.material = tint
          o.castShadow = o.receiveShadow = false
        }
      })
      optics.bind(ghost.root)
    }
    if (!ghost.root.parent) world.add(ghost.root)
    ghost.root.visible = true
    tint.uniforms.fade.value =
      T.MathUtils.smoothstep(lead, 1.4, 4) * (1 - T.MathUtils.smoothstep(lead, 30, 40))
    ghost.colorize(g.kit)
    ghost.pose(g, t, g.x, t.y(g.s) + g.ground, g.s, 0, 0, false, roadHeight)
  }
  // Keep the near plane clear even when roll, pitch or a replay orbit
  // moves the lens onto the uphill side of the falling bike.
  function clearRock() {
    const { x, z } = cam.position
    const floor = roadHeight.shell
    const surface = Math.max(
      floor(x, -z), floor(x - 0.12, -z), floor(x + 0.12, -z),
      floor(x, -z - 0.12), floor(x, -z + 0.12),
    )
    cam.position.y = Math.max(cam.position.y, surface + 0.36)
  }
  function draw(r, prefs, dt, film = null, rival = null, fly = 0) {
    if (ghost) ghost.root.visible = false
    const crash = r.fall>.23 && !!r.body && !film
    const approach = fly > 0.001
    if (model) model.root.visible = !!film || approach || crash
    const { s, fall: f } = r,
      shake = prefs.shake ? Math.min(1, r.v / 9) : 0
    // Roll across the line without adding to the recorded distance or time.
    const settle = T.MathUtils.smoothstep(r.arrival || 0, 0, 1.4)
    const coast =
      Math.min(5.7, (r.finishSpeed || 0) * 0.68) * (1 - (1 - Math.min(1, (r.arrival || 0) / 1.4)) ** 2)
    const flight = r.flight
    const x = flight?.x ?? r.x - r.offset * 0.36 * settle,
      along = flight?.s ?? s + coast,
      height = flight?.y ?? r.air?.y ?? t.y(s) + r.ground - 0.036 * coast
    updateCourse(r, dt, q)
    if (r.finishSpeed != null) {
      // Keep the wheel, shadow and handlebar display in sync during the runout.
      const remaining = 1 - settle
      r = Object.assign(rollout, r, {
        s: along,
        x,
        ground: height - t.y(along),
        travel: r.travel + coast,
        rearTravel: r.rearTravel + coast,
        v: r.finishSpeed * Math.max(0, 1 - r.arrival / 1.4),
        lean: r.lean * remaining,
        bar: r.bar * remaining,
        pitch: r.pitch * remaining,
        heading: r.heading * remaining,
        cadence: 0,
      })
    }
    const tip = T.MathUtils.smoothstep(f, 0, 0.62)
    const dive = T.MathUtils.smoothstep(f, 0.22, 1.52)
    const spin = flight?.spin ?? 0
    const impact = (flight?.impact ?? 0) * Math.sin(f * 41)
    const nose = flight?.noseFirst ? 1 : 0
    const roll = r.dir * (0.45 * tip + (1.23 + 0.23 * (1 - nose)) * dive) + spin * f * 0.32 + impact * 0.12
    const turn = r.dir * (0.32 * tip + 0.61 * dive) + spin * f * 0.4
    if (lamp) {
      // Bar mount above the fork. Follow the local grade, never auto-aim at the trail.
      const angle = r.heading + turn + Math.atan(Math.tan(r.bar) * Math.sin(headAngle))
      const drop =
        0.85 * tip +
        0.36 * dive -
        r.terrainPitch +
        0.135 +
        r.pitch * 0.82 +
        (t.y(s - 1) - t.y(s + 1)) * 0.5 * Math.cos(r.heading)
      lamp.position.set(
        x + 0.34 * Math.sin(r.heading) + 0.42 * Math.sin(r.lean),
        height + 1.04 + Math.max(0, -r.pitch) * 0.84 - r.compression - 0.53 * tip,
        -along - 0.34 * Math.cos(r.heading),
      )
      lamp.target.position.set(Math.sin(angle), -drop, -Math.cos(angle)).add(lamp.position)
    }
    stones(r, q)
    particles(r, t.y(r.s), q)
    roadHeight = land.update(s, q, r)
    if (needsBinding) {
      optics.bind(world)
      needsBinding = false
    }
    const mode = optics.set(cam, cockpit.cam, ratio, prefs.angle)
    const pitch = mode === 2 ? clamp(0.73 - 0.088 * (ratio - 0.5), 0.5, 0.73) : 0.44
    const h = height + 1.78 - 0.42 * tip - 0.51 * dive - r.compression * 0.55 - .33*r.rearShock,
      yaw = r.heading
    // At night only the handlebar light casts shadows. The daylight proxy
    // would project the bar and front wheel directly into its own beam.
    updateContact(r, dt, film || approach ? 0 : q, yaw, canvas.height, roadHeight, !lamp)
    if (film || approach || crash) {
      if (!model) model = athlete()
      if (!model.root.parent) {
        // The replay bike replaces the proxy and is reused across time changes.
        model.root.traverse((part) => {
          if (part.isMesh) part.castShadow = !lamp
        })
        world.add(model.root)
      }
      model.colorize(prefs.kit)
      land.patch(model.pose(r, t, x, height, along, roll, turn, !!lamp, roadHeight), r)
    }
    if (crash) {
      const b=r.body, high=flight.inner || flight.noseFirst
      const focusX=(b.x+x)*.5, focusS=(b.s+along)*.5
      const focusY=(Math.max(b.y,roadHeight.shell(b.x,b.s)+.91)+model.root.position.y)*.5
      cam.position.set(focusX+(flight.inner?0:r.dir*(high?3.2:4.7)),
        focusY+(high?5.7:2.1)+f, -focusS+(high?2.8:3.4)-1.7*f)
      if(flight.inner)cam.position.y=Math.max(cam.position.y,t.y(focusS)+3)
      clearRock()
      cam.lookAt(focusX,focusY,-focusS)
      optics.cinema(cam,ratio,55)
      renderer.clear()
      renderer.render(world,cam)
      return
    }
    if (film) {
      const side = film.side
      const progress = film.at / film.duration
      const swing =
        film.angle === 0 ? 0.67 + progress * 1.09 : film.angle === 1 ? 1.86 - 0.57 * progress : 2.39
      const distance = (film.angle === 1 ? 5.35 : film.angle === 2 ? 3.74 : 3.98) + 0.9 * tip
      // Keep the camera out on the open side of the cliff throughout a tumble.
      const a = side * swing - yaw * 0.48 * (1 - tip)
      const crane = film.jump ? 3.12 * Math.sin(progress * Math.PI) ** 2 : 0
      const rise = film.angle === 1 ? 3.8 - crane : film.angle === 2 ? 1.15 : 1.49 + 0.37 * progress
      cam.position.set(x + Math.sin(a) * distance, height + rise + f * 0.68, -along + Math.cos(a) * distance)
      if (flight?.inner) cam.position.y = Math.max(cam.position.y, t.y(-cam.position.z) + rise)
      if (f) clearRock()
      cam.lookAt(x, (f ? model.root.position.y - 0.365 : height) + 0.676 - 0.23 * tip, -along - 0.1)
      optics.cinema(cam, ratio, film.angle === 1 ? 35 : 42)
      key.target.position.set(x, height + 1, -along)
      key.position.copy(key.target.position).addScaledVector(land.sun, 40)
      renderer.clear()
      renderer.render(world, cam)
      return
    }
    if (!approach) land.patch(r.marks ? contacts(r) : null, r)
    if (rival && rival.s - s > 1.4 && rival.s - s < 40) drawGhost(rival, rival.s - s)
    const stroke = prefs.shake ? Math.min(1, r.cadence / 4) : 0
    const forward = -0.38 + 0.88 * Math.sin(r.pitch)
    cam.position.set(
      x + forward * Math.sin(yaw) * (1 - tip) + r.dir * (0.36 * tip + 0.22 * dive),
      h +
        stroke * 0.014 * Math.cos(2 * r.crank) +
        (r.pitch < 0 ? -0.54 : 0.64) * Math.sin(r.pitch) -
        1.42 * (1 - Math.cos(r.pitch)) +
        (0.018 + .009*r.grit) * shake * Math.sin(s * 5) -
        impact * 0.055,
      -along - forward * Math.cos(yaw) * (1 - tip),
    )
    cam.rotation.set(
      -pitch -
        r.pitch * (r.pitch < 0 ? 0.32 : 0.65) +
        0.47 * Math.atan(((t.y(s + 3) - t.y(s)) / 3) * Math.cos(yaw)) +
        0.45 * r.terrainPitch * (1 - tip) -
        (0.09 + 0.23 * nose) * tip -
        0.3 * dive +
        impact * 0.065 +
        0.21 * settle,
      -yaw - turn,
      stroke * 0.012 * Math.sin(r.crank) -
        r.lean * (prefs.shake ? 0.31 : 0.12) -
        roll * (prefs.shake ? 1 : 0.52),
      'YXZ',
    )
    // Hold a view of the departure point after the tumble, including replay exit.
    if (f > 1.57) {
      const center = t.x(s)
      cam.position.set(center + r.dir*6, t.y(s)+6.4, -s+9)
      cam.lookAt(center,t.y(s),-s-4)
      optics.cinema(cam,ratio,56)
    }
    if (flight?.inner && f <= 1.57) {
      // Tuck the camera between the two lips rather than rolling it into
      // the opposite wall. The final height check still handles ledges.
      const split = t.section(along).split
      if (split && split.gap > 0) {
        const middle = split.main + split.f.side * (split.wide + split.gap * 0.5)
        const tuck = T.MathUtils.smoothstep(t.y(along) - height, 0.15, 1.65)
        cam.position.x += (middle - cam.position.x) * tuck
        cam.position.z += (-along - cam.position.z) * tuck
      }
    }
    if (f) clearRock()
    if (approach) {
      // Arc past the rear wheel, then lift above the helmet before the cockpit cut.
      const sweep = T.MathUtils.smoothstep(fly, 0.015, 0.43)
      const radius = 0.35 + 3.9 * Math.sqrt(fly) + 24 * fly ** 3
      const angle = 0.86 * sweep - 0.27 * fly
      const over = 1 - T.MathUtils.smoothstep(fly, 0, 0.115)
      cam.position.set(
        x - radius * Math.sin(angle),
        height + 1.93 + 12 * fly ** 3 + 0.27 * over,
        -along + radius * Math.cos(angle) - 0.97 * over,
      )
      cam.lookAt(x, height + 0.88 + 0.71 * (1 - sweep) - 0.22 * over, -along - 0.42 - 2.1 * fly - 1.15 * over)
      optics.cinema(cam, ratio, 47 + 32 * (1 - sweep) + 14 * over)
    }
    key.target.position.set(t.x(s), h, -s - 5)
    key.position.copy(key.target.position).addScaledVector(land.sun, 40)
    renderer.clear()
    renderer.render(world, cam)
    if (f < 1.18 && !approach) {
      cockpit.colorize(prefs.kit)
      cockpit.update(r, dt, ratio, shake, mode, t, !!lamp)
      cockpit.cam.position.y = f * f * 2.52
      renderer.clearDepth()
      renderer.render(cockpit.scene, cockpit.cam)
    }
  }
  return { change, configure, draw, pace, contacts }
}
