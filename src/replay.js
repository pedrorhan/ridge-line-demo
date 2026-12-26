import { edit, pace } from './director.js'
import { prints } from './prints.js'
// Retain a rolling five seconds and a bounded set of highlights.
// No video capture, GPU readback or writes to browser storage.
const fields =
  'time rearShock shockSpeed forkSpeed dirt handDirt frontDirt rearDirt grit side fall x s ground heading lean bar pitch compression terrainPitch travel rearTravel skid crank cadence v offset wet weatherWear filmWater pools moisture snowpack rainDelay intensity gust windTravel frontBrake rearBrake frontSlip rearSlip edge landing slip bump'.split(
    ' ',
  )
const extras = ['x', 's', 'y', 'spin', 'impact', 'vy', 'vs', 'vx']
const stamp = (r) => r.time + r.fall
function copy({ point, ...a }) {
  return { ...a, air: a.air && { ...a.air }, flight: a.flight && { ...a.flight }, body:a.body && {...a.body} }
}
export function recorder() {
  const ring = Array.from({ length: 640 }, () => ({ point: {} }))
  const highlights = new Map(), pending = new Map()
  let bridge, cuts
  let cursor, count, peak, best, clip, marks
  function reset() {
    cursor = count = best = 0
    highlights.clear()
    pending.clear()
    bridge = cuts = 0
    peak = clip = null
    marks = prints()
  }
  reset()
  function recent(seconds=5) {
    const out = [],
      end = stamp(ring[(cursor + ring.length - 1) % ring.length])
    for (let j = count; j > 0; j--) {
      const item = ring[(cursor + ring.length - j) % ring.length]
      if (stamp(item) >= end - seconds) out.push(copy(item))
    }
    out.marks = marks
    return out
  }
  // Delay selection until the exit is on tape. Copy only when a category
  // improves. Never retain a reference to a reusable ring slot.
  function nominate(event, at, score) {
    if (score <= (pending.get(event)?.score ?? highlights.get(event)?.cue.score ?? -1)) return
    pending.set(event,{event,at,score})
  }
  function collect(now) {
    for (const [name,cue] of pending) {
      if (now < cue.at+1.22) continue
      pending.delete(name)
      const frames = recent(now-cue.at+1.55)
      if (frames.length<3 || frames.at(-1).fall || frames.at(-1).air) continue
      if (frames[0].air && frames[0].time>0) continue
      frames.marks=prints(marks)
      frames.cue=cue
      highlights.set(name,frames)
    }
  }
  function summary(won) {
    if (count<3) return []
    const tail=recent()
    const last=stamp(tail.at(-1))
    let begin=tail.findIndex(f=>stamp(f)>=last-2.85)
    while (begin>0 && tail[begin].air) begin--
    const ending=tail.slice(begin)
    ending.marks=marks
    if (won) ending.cue={event:'Finiş',at:last}
    const selected=[ending]
    const choices=[...highlights.values()]
    if (clip && !clip.at(-1).fall && !clip.at(-1).air) choices.push(clip)
    const priority=['Sıçrama','Toparlanma','Kayma','Kestirme','Sert iniş','Köprü','Viraj','Çıkış']
    const rank=frames=>priority.indexOf(frames.cue?.event ?? 'Sıçrama')
    for (const frames of choices.sort((a,b)=>rank(a)-rank(b))) {
      if (selected.length===4) break
      if (selected.some(other=>stamp(frames[0])<=stamp(other.at(-1)) && stamp(other[0])<=stamp(frames.at(-1)))) continue
      selected.push(frames)
    }
    return selected.sort((a,b)=>stamp(a[0])-stamp(b[0]))
  }
  function add(r, t, contacts, event) {
    if (!r.fall) {
      if (event) nominate(event, r.time-(event==='Viraj' ? Math.min(.7,5/Math.max(1,r.v)) : 0), r.v)
      if (r.shortcuts>cuts) {
        cuts=r.shortcuts
        nominate('Kestirme',r.time-.5,r.v)
      }
      const deck=t.bridge?.(r.s)
      if (bridge<0 && deck>=0 && deck<1 && r.v>=9 && !r.air) nominate('Köprü',r.time,r.v)
      bridge=deck
      if (r.s>=6 && !highlights.has('Çıkış') && !pending.has('Çıkış')) nominate('Çıkış',r.time,0)
    }
    marks.record(r, t, contacts)
    if (clip && stamp(r) < clip.until) clip.marks.record(r, t, contacts)
    if (count && r.s!==t.end && stamp(r) - stamp(ring[(cursor + ring.length - 1) % ring.length]) < 0.008) return
    const frame = ring[cursor]
    for (const k of fields) frame[k] = r[k]
    frame.soil = r.soil
    frame.dir = r.dir
    frame.lightning = r.lightning
    frame.body = r.body ? {...r.body,point:null} : null
    frame.frontOff = r.frontOff
    frame.rearOff = r.rearOff
    frame.frontSoil = r.frontSoil
    frame.rearSoil = r.rearSoil
    frame.nature = r.nature
    frame.wild = r.wild
    frame.balloons = r.balloons
    frame.film = r.film
    const pos = r.air || r.flight
    frame.air = r.air ? frame.point : null
    frame.flight = r.flight ? frame.point : null
    if (pos) {
      for (const k of extras) frame.point[k] = pos[k] ?? 0
      frame.point.noseFirst = pos.noseFirst
      frame.point.inner = pos.inner
    }
    count = Math.min(count + 1, ring.length)
    cursor = (cursor + 1) % ring.length
    if (pending.size) collect(stamp(r))
    if (r.air) {
      const h = r.air.y - t.y(r.s) - r.ground
      if (h > 0.055 && h > (peak?.h || best)) peak = { h, at: r.time }
    }
    if (peak && !r.air) {
      if (!r.fall && r.landing > 0) {
        best = peak.h
        clip = recent().filter((a) => a.time > peak.at - 1.65)
        clip.peak = peak.at
        clip.marks = prints(marks)
        clip.until = peak.at + 1.65
      }
      peak = null
    } else if (clip && stamp(r) < clip.until) clip.push(copy(frame))
  }
  return {
    reset,
    add,
    recent,
    summary,
    get marks() {
      return marks
    },
    get jump() {
      return clip
    },
    get ready() {
      return count > 2
    },
  }
}

export function take(frames, jump) {
  const first = stamp(frames[0]),
    last = frames.at(-1)
  const plan = edit(frames,jump)
  const anchor=frames.reduce((a,b)=>Math.abs(stamp(b)-first-plan.focus)<Math.abs(stamp(a)-first-plan.focus)?b:a)
  const pose = copy(frames[0])
  pose.replay = true
  pose.marks = frames.marks
  const side = last.dir || 1
  let i = 0
  function sample(seconds) {
    const now = seconds >= plan.duration ? stamp(last) : first + Math.max(0,seconds)
    while (i > 0 && stamp(frames[i]) > now) i--
    while (i < frames.length - 1 && stamp(frames[i + 1]) <= now) i++
    const a = frames[i],
      b = frames[i + 1] ?? a,
      u = Math.max(0, Math.min(1, (now - stamp(a)) / (stamp(b) - stamp(a) || 1)))
    for (const k of fields) pose[k] = a[k] + (b[k] - a[k]) * u
    if (b.crank < a.crank) pose.crank += Math.PI * 2 * u
    pose.frontOff = a.frontOff
    pose.rearOff = a.rearOff
    pose.frontSoil = a.frontSoil
    pose.rearSoil = a.rearSoil
    pose.soil = a.soil
    // Flash and thunder share one event timestamp, including backward seeks.
    pose.lightning = a.lightning
    pose.nature = a.nature
    pose.dir = b.dir
    pose.body = a.body && {...a.body}
    if (pose.body && b.body) for (const key of ['x','s','y','angle'])
      pose.body[key] += u*(b.body[key]-pose.body[key])
    for (const k of ['air', 'flight']) {
      const p = a[k],
        q = b[k]
      pose[k] = p ? { ...p } : null
      if (p && q) for (const n of extras) pose[k][n] += u * (q[n] - p[n])
    }
    // Filter steering chatter over recorded time, including the frames
    // ahead of the playhead. Never advance the rider to steer the camera.
    let sum = 0, weight = 0
    for (let j=i; j>=0 && now-stamp(frames[j])<.25; j--) {
      const w = .25-(now-stamp(frames[j]))
      sum += w*frames[j].heading
      weight += w
    }
    for (let j=i+1; j<frames.length && stamp(frames[j])-now<.25; j++) {
      const w = .25-(stamp(frames[j])-now)
      sum += w*frames[j].heading
      weight += w
    }
    pose.cameraHeading = weight ? sum/weight : pose.heading
    return pose
  }
  // Visit the recorded contact history without moving the pose cursor.
  // The longest-lived droplets decay in 1/1.9 seconds.
  function spray(seconds, visit) {
    const now = seconds >= plan.duration ? stamp(last) : first + Math.max(0,seconds)
    let j = i
    while (j>0 && stamp(frames[j])>now-.54) j--
    for (j++; j<frames.length && stamp(frames[j])<=now; j++) {
      visit(frames[j], stamp(frames[j])-stamp(frames[j-1]), j)
    }
  }
  return {
    anchor,
    spray,
    sample,
    pose,
    side,
    jump,
    plan,
    duration: plan.duration,
    at: 0,
    paused: false,
    angle: 3,
    rate: 0,
    get speed() { return this.rate || pace(plan,this.at) },
  }
}

// One transport clock, separate samplers. No interpolation across edits.
export function montage(clips) {
  let duration=0
  const chapters=clips.map(frames=>{
    const scene=take(frames,frames.peak!=null)
    const start=duration
    duration+=scene.duration
    return {start,scene,event:scene.plan.event,focus:start+scene.plan.focus}
  })
  return {
    chapters, duration, at:0, paused:false, angle:3, rate:0,
    get chapter() { return chapters.findLast(c=>this.at>=c.start) ?? chapters[0] },
    get plan() { return this.chapter },
    get pose() { return this.chapter.scene.pose },
    get speed() {
      const {start,scene}=this.chapter
      return this.rate || pace(scene.plan,this.at-start)
    },
    sample(at) {
      this.at=Math.min(duration,Math.max(0,at))
      const {start,scene}=this.chapter
      scene.angle=this.angle
      scene.at=this.at-start
      return scene.sample(scene.at)
    },
  }
}
