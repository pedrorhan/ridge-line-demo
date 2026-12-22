let mechanical, ctx, out, wind, gravel, brakes, tick, breathe, rainfall, spray, rumble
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
  if (noisePool.length < 11) requestIdleCallback(primeAudio)
}
if (typeof requestIdleCallback === 'function' && typeof AudioBuffer === 'function')
  requestIdleCallback(primeAudio)

function noise(type, hz, resonance = 1, throat = false, stereo = false) {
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
  if (pan) amp.connect(pan).connect(out)
  else amp.connect(out)
  src.start()
  return (v, f, side = 0) => {
    if (pan) pan.pan.setTargetAtTime(side, ctx.currentTime, 0.15)
    amp.gain.setTargetAtTime(v, ctx.currentTime, resonance > 1 ? 0.024 : 0.07)
    filter.frequency.setTargetAtTime(f, ctx.currentTime, 0.1)
  }
}
export function sound() {
  if (!window.AudioContext) return
  if (!ctx) {
    ctx = new AudioContext()
    out = ctx.createGain()
    out.connect(ctx.destination)
    wind = noise('lowpass', 450, 1, false, true)
    gravel = noise('bandpass', 800)
    brakes = noise('bandpass', 1800)
    tick = noise('highpass', 5000)
    rainfall = noise('highpass', 3200)
    spray = noise('bandpass', 1650)
    rumble = noise('lowpass', 110)
    breathe = respiration()
    mechanical = rideSounds()
    noisePool.length = 0
    voiceNoise = null
  }
  if (ctx.state === 'suspended') ctx.resume()
}
export function mix(volume, r, brake, soft, route, dt = 0, model = 0) {
  if (!ctx) return
  const v = r.v / 16,
    a = r.fall || r.air ? 0 : v
  mechanical(r, route, brake, model)
  out.gain.setTargetAtTime(
    volume * (r.arrival != null ? Math.max(0, 1 - r.arrival / 2.3) : 1),
    ctx.currentTime,
    0.04,
  )
  const breath = breathe(r, route, dt, soft) || 0
  const rain = route?.season === 2 ? r.intensity : 0
  const breeze = Math.abs(r.gust || 0)
  const duck = 1 - 0.34 * breath
  rainfall(rain * 0.058 * duck, 3400 - 1200 * rain)
  spray(((r.wet || 0) * 0.112 + (r.rearSlip || 0) * 0.084) * a, 1430 + v * 770)
  const delay = r.time + r.fall - r.lightning - 1.5
  rumble(delay > 0 && delay < 4 ? 0.68 * Math.exp(-delay) * Math.min(1, delay * 12) : 0, 125)
  wind(
    (0.065 + v * 0.31 + breeze * 0.22 + r.fall * 0.45) * duck,
    340 + v * 530 + breeze * 290 + r.fall * 670,
    Math.tanh(r.offset * 0.75 + r.gust * 0.43),
  )
  if (r.flight) {
    const scrape = 0.43 * Math.exp(-r.fall * 10) + r.flight.impact * 0.68
    gravel(scrape, 480 + scrape * 970)
  } else
    gravel(
      duck *
        a *
        (route && Math.abs(route.bridge(r.s)) < 6 ? 0 : route?.season === 3 ? 0.14 : soft ? 0.45 : 0.28) *
        (0.83 + 0.17 * Math.sin(r.s * 24)),
      (160 + v * 380) * (model === 2 ? .68 : 1),
    )
  brakes(brake ? a * 0.095 : 0, 1350 + v * 810)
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
  throat.connect(voice).connect(out)
  throat.start()
  const chest = noise('bandpass', 480, 2.3, true)
  const mouth = noise('bandpass', 1100, 2.6)
  const nose = noise('bandpass', 2350, 3.1)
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
function loop(seconds, sample, stereo = false) {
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
  if (pan) gain.connect(pan).connect(out)
  else gain.connect(out)
  src.start()
  return (amount, rate = 1, side = 0) => {
    gain.gain.setTargetAtTime(amount, ctx.currentTime, 0.022)
    src.playbackRate.setTargetAtTime(Math.max(0.15, rate), ctx.currentTime, 0.035)
    if (pan) pan.pan.setTargetAtTime(side, ctx.currentTime, 0.13)
  }
}
import { soils } from './ground.js'
function rideSounds() {
  const rand = () => 2 * Math.random() - 1
  const hub = loop(0.1, (t) => {
    const x = t % 0.01
    return (rand() + 0.5 * Math.sin(18500 * x)) * Math.exp(-x * 1150)
  })
  const boards = loop(0.12, (t) => {
    const x = t % 0.03
    return (Math.sin(970 * x) + 0.5 * rand()) * Math.exp(-145 * x)
  })
  const rotor = loop(
    1,
    (t) =>
      (0.65 + 0.2 * Math.sin(2 * Math.PI * 7 * t)) *
      (Math.sin(2 * Math.PI * 162 * t) + 0.38 * Math.sin(2 * Math.PI * 337 * t) + 0.35 * rand()),
    true,
  )
  const forkAir = noise("bandpass",1460,1), damper = noise("lowpass",280,1)
  const contact = noise("bandpass",1000,1.6)
  const chain = noise('bandpass', 3100, 3)
  const thump = noise('lowpass', 170, 1.4)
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
  })
  return (r, route, brake, model) => {
    const heavy = model === 2
    const active = route && !r.fall
    const speed = active ? r.v / 9 : 0
    const pan = active ? r.dronePan || 0 : 0
    const timber = active && !r.air && Math.abs(route.bridge(r.s)) < 6
    forkAir(active ? .045*Math.min(1,Math.abs(r.forkSpeed)) : 0,1460)
    damper(active ? (heavy ? .26 : .17)*Math.min(1,Math.abs(r.shockSpeed)) : 0,heavy ? 182 : 280)
    const band = soils[Math.round(r.soil)]?.[4]
    contact(band && !r.air ? (heavy ? .15 : .12)*speed : 0,(band || 500)*(heavy ? .75 : 1))
    rotor(0.035 * pan * pan, 1 + 0.024 * Math.sin(3 * r.time), pan)
    boards(timber ? 0.12 * Math.min(1, speed) : 0, speed)
    hub(!brake && r.cadence < 0.65 ? 0.052 * Math.min(1, speed) : 0, speed * (model === 1 ? 1.42 : 1))
    chain(speed * (0.003 * r.cadence + 0.27 * r.landing + Math.min(0.06, Math.abs(r.bump))), 3150)
    thump(active ? 0.87 * r.landing : 0, (135 + 120 * r.landing) * (heavy ? .72 : 1))
    const crowd = r.arrival != null ? 1 : active ? Math.max(0, 1 - (route.end - r.s) / 46) ** 2 : 0
    cheers(0.27 * crowd)
  }
}
