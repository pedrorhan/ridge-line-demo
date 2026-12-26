import { locate, space, plankHz, plankSpacing } from './acoustics.js'
import { windSpeed } from './wind.js'
import { precipitation } from './storm.js'
import { wheelCue } from './feedback.js'
let mechanical, ctx, out, wind, gravel, tick, breathe, rainfall, rumble, buses, environment
// Prepare independent PCM buffers in idle menu slices, without opening an
// audio device. A different device rate or an immediate start uses the same
// generator synchronously. Only the first interaction creates AudioContext.
const noisePool = []
let voiceNoise
function makeNoise(rate, throat) {
  const buf = new AudioBuffer({ length: rate * 3, sampleRate: rate, numberOfChannels: 1 })
  const data = buf.getChannelData(0)
  for (let i = 0; i < data.length; i++) data[i] = Math.random() * 2 - 1
  // Irregular glottal pulses colour only the voiced portion of the exhale.
  if (throat) {
    let phase = 0
    for (let i = 0; i < data.length; i++) {
      const time = i / rate
      phase += ((107 + 5 * Math.sin(13 * time) + 3 * Math.sin(39 * time) + data[i] * 9) * 2 * Math.PI) / rate
      data[i] *= 0.61 + 0.39 * Math.sin(phase)
    }
  }
  return buf
}

function primeAudio(deadline) {
  if (ctx) return
  if (deadline.timeRemaining() > 8) {
    if (!voiceNoise) voiceNoise = makeNoise(48000, true)
    else noisePool.push(makeNoise(48000, false))
  }
  if (noisePool.length < 22) requestIdleCallback(primeAudio)
}
if (typeof requestIdleCallback === 'function' && typeof AudioBuffer === 'function')
  requestIdleCallback(primeAudio)

function noise(type, hz, resonance = 1, throat = false, stereo = false, response = .1, bus = out) {
  const src = ctx.createBufferSource(),
    filter = ctx.createBiquadFilter(),
    amp = ctx.createGain()
  const ready = throat ? voiceNoise : noisePool.pop()
  const buf = ready?.sampleRate === ctx.sampleRate ? ready : makeNoise(ctx.sampleRate, throat)
  src.buffer = buf
  src.loop = true
  filter.type = type
  filter.Q.value = resonance
  filter.frequency.value = hz
  amp.gain.value = 0
  src.connect(filter).connect(amp)
  const pan = stereo && ctx.createStereoPanner?.()
  if (pan) amp.connect(pan).connect(bus)
  else amp.connect(bus)
  src.start()
  return (v, f, side = 0) => {
    if (pan) pan.pan.setTargetAtTime(side, ctx.currentTime, 0.15)
    amp.gain.setTargetAtTime(v, ctx.currentTime, resonance > 1 ? 0.024 : 0.07)
    filter.frequency.setTargetAtTime(f, ctx.currentTime, response)
  }
}
export function sound() {
  if (!window.AudioContext) return
  if (!ctx) {
    ctx = new AudioContext()
    out = ctx.createGain()
    out.gain.value=0
    out.connect(ctx.destination)
    buses = acousticBuses()
    environment = surroundings()
    wind = noise('lowpass', 450, 1, false, true)
    gravel = noise('bandpass', 800, 1, false, false, .04, buses.frame)
    tick = noise('highpass', 5000, 1, false, false, .03, buses.frame)
    rainfall = noise('highpass', 3200)
    rumble = noise('lowpass', 110, 1, false, true)
    breathe = respiration()
    mechanical = rideSounds()
    noisePool.length = 0
    voiceNoise = null
  }
  if (ctx.state === 'suspended') ctx.resume()
}
let idle = false
export function mix(volume, r, brake, soft, route, dt = 0, model = 0, listener, pace = 1) {
  if (!ctx) return
  // Send the fade once. Running muted rides still advance respiration.
  const fade = r.arrival == null ? 1 : Math.max(0, 1 - r.arrival / 2.3)
  const quiet = (!route && (r.arrival == null || !fade)) || (!volume && !dt)
  if (quiet && idle) return
  idle = quiet
  const v = r.v / 16,
    a = r.fall || r.air ? 0 : v
  const field = route && space(r,route,listener)
  buses.update(field)
  const rolling = mechanical(r,route,brake,model,listener,pace)
  environment(r,route,listener,field)
  out.gain.setTargetAtTime(
    (route || r.arrival != null ? volume : 0) * fade,
    ctx.currentTime,
    0.04,
  )
  const breath = breathe(r, route, dt, soft) || 0
  const rain = route?.season === 2 ? precipitation(r,2) : 0
  const crosswind = windSpeed(r,route?.season)/3
  const breeze = Math.abs(crosswind)
  const duck = 1 - .34*breath
  const right = field?.worldRight ?? 1
  const air = field?.air ?? 1
  const focus = field?.close ?? 1
  rainfall(rain * 0.058 * duck, 3400 - 1200 * rain)
  const delay = r.time + r.fall - r.lightning - 1.5
  rumble(delay > 0 && delay < 4 ? 0.68 * Math.exp(-delay) * Math.min(1, delay * 12) : 0, 125, -.42*right)
  wind(
    (.06 + v*.30*focus + breeze*.18 + r.fall*.36) * duck*air,
    (340 + v*530 + breeze*290 + r.fall*670)*(.66+.34*air),
    right*Math.tanh(r.offset*.38 + crosswind*.62),
  )
  if (r.flight) {
    const scrape = 0.43 * Math.exp(-r.fall * 10) + r.flight.impact * 0.68
    gravel(scrape, 480 + scrape * 970)
  } else
    gravel(
      duck *
        a * rolling * (1-.23*Number(brake)) *
        (route?.season === 3 ? 0.14 : soft ? 0.45 : 0.28) *
        (0.83 + 0.17 * Math.sin(r.s * 24)),
      (160 + v * 380) * (model === 2 ? .68 : 1),
    )
  tick(a * (r.s % 1 < 0.17 ? 0.022 : 0.004), 4600)
}

// One respiratory cycle shared by slow exertion and fast, anticipatory stress.
// A sharp intake can interrupt a long exhale, but never plays a second voice.
function respiration() {
  // A short, airy voiced onset separates a human "hah" from the wind.
  const throat = ctx.createOscillator(),
    voice = ctx.createGain()
  const harmonics = new Float32Array([0, 1, 0.49, 0.28, 0.23, 0.26, 0.11, 0.067, 0.04, 0.044, 0.034])
  throat.setPeriodicWave(ctx.createPeriodicWave(new Float32Array(harmonics.length), harmonics))
  voice.gain.value = 0
  throat.connect(voice).connect(buses.head)
  throat.start()
  const chest = noise('bandpass', 480, 2.3, true, false, .1, buses.head)
  const mouth = noise('bandpass', 1100, 2.6, false, false, .1, buses.head)
  const nose = noise('bandpass', 2350, 3.1, false, false, .1, buses.head)
  const approach = (a, b, dt, tau) => a + (b - a) * (1 - Math.exp(-dt / tau))
  const pulse = (x) => (x <= 0 || x >= 1 ? 0 : Math.sin(Math.PI * x) ** 0.78)
  let previous,
    load = 0,
    tension = 0,
    phase = 0,
    variation = 1,
    alert = false
  return (r, route, dt, soft) => {
    if (previous !== r) {
      previous = r
      load = tension = phase = 0
      alert = false
      variation = 1
    }
    if (!route || r.fall) {
      voice.gain.setTargetAtTime(0, ctx.currentTime, 0.025)
      chest(0, 480)
      mouth(0, 1100)
      nose(0, 2350)
      return
    }
    const climb = route.y(r.s + 1) - route.y(r.s)
    const effort = Math.min(1, (r.cadence / 9.8) * (0.92 + Math.max(-0.28, climb * 1.6) + (soft ? 0.19 : 0)))
    load = approach(load, effort, dt, effort > load ? 6 : 9)
    const ahead = route.section(r.s + r.v * 0.88)
    const danger = Math.min(
      1,
      Math.max(
        r.edge * 1.22,
        r.slip * 8,
        Math.min(1, r.v / 3) * Math.max(route.section(r.s).pinch, ahead.pinch * 0.87, (0.94 - ahead.w) * 1.4),
      ),
    )
    tension = approach(tension, danger, dt, danger > tension ? 0.135 : 1.52)
    if (!alert && tension > 0.49) {
      alert = true
      if (phase > 0.31) phase = 0
    }
    if (tension < 0.23) alert = false
    const bpm = Math.min(55, 14 + 26 * load + 25 * tension)
    phase += (dt * bpm * variation) / 60
    if (phase >= 1) {
      phase -= 1
      variation = 0.925 + 0.15 * Math.random()
    }
    const intake = phase / (0.37 - 0.155 * tension)
    const release = (phase - 0.415 - 0.055 * tension) / (0.494 - 0.106 * tension)
    const inhale = pulse(intake) * (0.77 + 0.52 * tension)
    const exhale = pulse(release) * (1.31 - 0.73 * release)
    const gain = (0.085 + 0.32 * load + 0.2 * tension) * variation
    const onset = pulse(release * 2.1)
    const gasp = pulse(intake * 1.74) * tension
    const pitch =
      (126 + 21 * tension - 28 * Math.min(1, Math.max(0, release)) + 6 * Math.sin(r.time * 24)) * variation
    throat.frequency.setTargetAtTime(pitch, ctx.currentTime, 0.021)
    voice.gain.setTargetAtTime(gain * (0.091 * onset + 0.043 * gasp), ctx.currentTime, 0.024)
    chest(gain * (1.86 * exhale + 0.37 * inhale), 520 + 124 * load - 139 * release)
    mouth(gain * (0.67 * exhale + 0.91 * inhale), 910 + 280 * inhale + 182 * tension + 87 * exhale)
    nose(gain * (0.39 + 0.56 * tension) * inhale, 1830 + 650 * tension + 360 * inhale)
    return Math.min(1, (inhale + exhale) * (0.48 + load + tension))
  }
}

// Pre-render transients once. Ratchet and plank frequency follow wheel travel,
// so a slow frame cannot skip clicks or build up a queue of audio nodes.
function loop(seconds, sample, stereo = false, bus = out) {
  const src = ctx.createBufferSource(),
    gain = ctx.createGain()
  const buf = ctx.createBuffer(1, Math.round(ctx.sampleRate * seconds), ctx.sampleRate)
  const data = buf.getChannelData(0)
  for (let i = 0; i < data.length; i++) data[i] = sample(i / ctx.sampleRate)
  src.buffer = buf
  src.loop = true
  gain.gain.value = 0
  src.connect(gain)
  const pan = stereo && ctx.createStereoPanner?.()
  if (pan) gain.connect(pan).connect(bus)
  else gain.connect(bus)
  src.start()
  return (amount, rate = 1, side = 0) => {
    gain.gain.setTargetAtTime(amount, ctx.currentTime, 0.022)
    src.playbackRate.setTargetAtTime(Math.max(0, rate), ctx.currentTime, 0.035)
    if (pan) pan.pan.setTargetAtTime(side, ctx.currentTime, 0.055)
  }
}
import { soils } from './ground.js'
function tyreVoice(rear) {
  const bus = rear ? buses.rear : buses.front
  const cue = {}
  const tread = noise('bandpass', 900, 1.6, false, false, .018, bus)
  const disc = noise('bandpass', 1600, 1.8, false, false, .032, bus)
  const slide = noise('bandpass', 700, 1.3, false, false, .025, bus)
  return (r, route, speed, heavy) => {
    wheelCue(cue, r, route, rear)
    const { down, type, deck, slip, brake, hit, water } = cue
    const rate = down ? Math.min(1.65, speed) : 0
    const { powder, clay, ice } = cue
    const band = powder ? 640 : soils[type]?.[4] || 0
    const load = (rear ? .94 : 1) * (1 + .42 * hit)
    const texture = powder ? (.49+.3*powder)*(1+.18*Math.sin(39*cue.s)) :
      ice ? .28+.46*slip : 1
    tread(band ? rate * load * (heavy ? .10 : .082) * (1 - .36 * slip) * texture : 0,
      (band || 500) * (heavy ? .75 : 1) * (.88 + .12 * rate))
    // A locked disc stops singing as the sliding tyre takes over.
    disc(.047 * rate * brake * (1 - .87 * slip), (rear ? 970 : 1760) + 425 * rate)
    const grit = deck ? 480 : powder ? 540 : type === 2 ? 320 : ice ? 3350 : rear ? 720 : 1220
    const peel = clay * (.019 + .014 * Math.sin(23*cue.s)) * (1-slip)
    const pitch = grit + (1890 - grit)*water
    slide(rate * ((ice ? .105 : .085)*slip + .047*water + peel)*load,
      pitch + (380-pitch)*clay + 180*rate)
    return cue
  }
}

function rideSounds() {
  const rand = () => 2 * Math.random() - 1
  const hub = loop(0.1, (t) => {
    const x = t % 0.01
    return (rand() + 0.5 * Math.sin(18500 * x)) * Math.exp(-x * 1150)
  },false,buses.rear)
  // Two plank resonances. Separate loop phases for the 1.18 m wheelbase.
  const timberVoice = rear => loop(.24,t=>{
    const x = (t + (rear ? .03*(1-(1.18 % plankSpacing)/plankSpacing) : 0))%.03
    return (Math.sin((rear ? 816 : 1050)*x)+.48*rand())*Math.exp(-143*x)
  },false,rear ? buses.rear : buses.front)
  const frontBoard=timberVoice(false), rearBoard=timberVoice(true)
  const rotor = loop(
    1,
    (t) =>
      (0.65 + 0.2 * Math.sin(2 * Math.PI * 7 * t)) *
      (Math.sin(2 * Math.PI * 162 * t) + 0.38 * Math.sin(2 * Math.PI * 337 * t) + 0.35 * rand()),
    true,
  )
  const forkAir = noise('bandpass',1460,1,false,false,.035,buses.front), damper = noise('lowpass',280,1,false,false,.035,buses.rear)
  const frontVoice = tyreVoice(false), rearVoice = tyreVoice(true)
  const chain = noise('bandpass',3100,3,false,false,.04,buses.rear)
  const thump = noise('lowpass',170,1.4,false,false,.035,buses.frame)
  const cheers = loop(3, (t) => {
    const x = t % 0.37
    return (
      rand() * (0.15 + 0.49 * Math.exp(-80 * x) + 0.36 * Math.exp(-95 * (t % 0.211))) +
      (t > 0.8 && t < 1.58
        ? 0.17 *
          Math.sin(2 * Math.PI * 1320 * t + 88 * Math.sin(6 * t)) *
          Math.sin((Math.PI * (t - 0.8)) / 0.78)
        : 0)
    )
  },true)
  return (r, route, brake, model, listener, pace) => {
    const heavy = model === 2
    const active = route && !r.fall
    const speed = active ? r.v / 9 : 0
    const drone = active && listener?.drone
    const source = drone?.visible ? locate(listener,drone.position.x,drone.position.y,drone.position.z,6) : null
    const front = frontVoice(r, route, speed, heavy)
    const rear = rearVoice(r, route, speed, heavy)
    const rate = plankHz(r,pace)*.03
    forkAir(.052 * Math.min(1, Math.abs(front.stroke)), front.stroke > 0 ? 1080 : 1860)
    damper((heavy ? .26 : .17) * Math.min(1, Math.abs(rear.stroke)),
      (heavy ? 182 : 280) * (rear.stroke > 0 ? 1 : 1.55))
    rotor(source ? .029*source.gain**2*drone.scale.x : 0, 1+.024*Math.sin(3*r.time), source?.pan ?? 0)
    frontBoard(front.deck ? .105*Math.min(1,speed) : 0,rate)
    rearBoard(rear.deck ? .095*Math.min(1,speed) : 0,rate)
    hub(!brake && r.cadence < 0.65 ? 0.052 * Math.min(1, speed) : 0, Math.max(.15,speed * (model === 1 ? 1.42 : 1)))
    chain(speed * (0.003 * r.cadence + 0.27 * r.landing + Math.min(0.06, Math.abs(r.bump))), 3150)
    thump(active ? 0.87 * r.landing : 0, (135 + 120 * r.landing) * (heavy ? .72 : 1))
    const crowd = r.arrival != null ? 1 : active ? Math.max(0, 1 - (route.end - r.s) / 46) ** 2 : 0
    const finish = crowd && route ? locate(listener,route.x(route.end),route.y(route.end)+1,-route.end,21) : null
    cheers(.25*crowd*(finish?.gain ?? 1),1,.55*(finish?.pan ?? 0))
    return .5 * (Number(front.down && !front.deck) + Number(rear.down && !rear.deck))
  }
}

// The two short, filtered returns have no feedback. Their maximum lifetime
// is bounded even when a film is paused or the playhead jumps.
function acousticBuses() {
  const direct=ctx.createBiquadFilter(), send=ctx.createGain(), head=ctx.createGain()
  direct.type='lowpass'
  direct.Q.value=-3
  direct.connect(out)
  direct.connect(send)
  send.gain.value=0
  head.connect(out)
  for (const [time,side,level] of [[.028,-.72,1],[.051,.68,.71]]) {
    const delay=ctx.createDelay(.06), filter=ctx.createBiquadFilter(), amp=ctx.createGain()
    delay.delayTime.value=time
    filter.type='lowpass'
    filter.frequency.value=side<0 ? 3200 : 2050
    amp.gain.value=level
    send.connect(delay).connect(filter).connect(amp)
    const pan=ctx.createStereoPanner?.()
    if (pan) {
      pan.pan.value=side
      amp.connect(pan).connect(out)
    } else amp.connect(out)
  }
  function channel() {
    const gain=ctx.createGain(), pan=ctx.createStereoPanner?.()
    if (pan) gain.connect(pan).connect(direct)
    else gain.connect(direct)
    return {gain,pan}
  }
  const front=channel(), rear=channel(), frame=channel()
  function move(bus,level,side) {
    bus.gain.gain.setTargetAtTime(level,ctx.currentTime,.038)
    bus.pan?.pan.setTargetAtTime(side,ctx.currentTime,.043)
  }
  return {
    front:front.gain,rear:rear.gain,frame:frame.gain,head,
    update(field) {
      if (!field) {
        send.gain.setTargetAtTime(0,ctx.currentTime,.02)
        return
      }
      const {presence,close,echo,tone,front:a,rear:b}=field
      move(front,presence*a.gain,a.pan)
      move(rear,presence*b.gain,b.pan)
      move(frame,presence*close,(a.pan+b.pan)*.5)
      head.gain.setTargetAtTime(close**2,ctx.currentTime,.06)
      direct.frequency.setTargetAtTime(Math.min(.46*ctx.sampleRate,tone),ctx.currentTime,.08)
      send.gain.setTargetAtTime(echo,ctx.currentTime,.07)
    }
  }
}

function surroundings() {
  const leaves=noise('bandpass',2100,1.2,false,true)
  const loose=noise('bandpass',890,2,false,true,.018)
  const wings=noise('bandpass',590,1.6,false,true,.025)
  const left=noise('lowpass',510,1,false,true), right=noise('lowpass',510,1,false,true)
  return (r,route,listener,field)=>{
    const season=route?.season
    const gust=route ? Math.min(1,Math.abs(windSpeed(r,season))/3) : 0
    const foliage=field && season!==3 ? field.shelter : 0
    leaves(foliage*(.013+.048*gust)*(1-.65*r.filmWater),1250+1480*gust,field?.rustle ?? 0)
    const spread=field ? (.033+.06*gust)*field.air : 0
    left(spread,410+310*gust,-.83)
    right(spread,410+310*gust,.83)
    const e=route && r.nature
    const age=e ? r.time+r.fall-e.at : -1
    const bird=listener?.bird
    if (e?.bird && bird?.visible && age>=0 && age<6) {
      const p=bird.position, source=locate(listener,p.x,p.y,p.z,8)
      const flap=Math.exp(-3.2*(age-2.61)**2)*(.5+.5*Math.cos(28*age))
      wings(.095*flap*source.gain,520+450*flap,source.pan)
    } else wings(0,590)
    if (e && !e.bird && age>=0 && age<1.64) {
      const along=e.s+age*.87
      const width=route.section(along).w
      const fall=Math.max(0,age-.52)
      const edge=width*(.46+.54*Math.min(1,age/.52)**1.5)
      const source=locate(listener,route.x(along)+e.side*(edge+2.3*fall),
        route.y(along)-4.905*fall*fall,-along,7)
      const scatter=(.48+.52*Math.sin(38*age)**2)*Math.min(1,age*13,2*(1.64-age))
      loose(.19*source.gain*scatter,1340-480*age,source.pan)
    } else loose(0,890)
  }
}
