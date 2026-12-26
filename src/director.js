// All decisions use tape time. A seek, a pause and a normal playback pass
// through the same camera path without a history-dependent spring.
const ease = x => {
  x = Math.max(0,Math.min(1,x))
  return x*x*(3-2*x)
}
const stamp = frame => frame.time + frame.fall

export function edit(frames, jump) {
  const first = stamp(frames[0])
  const duration = stamp(frames.at(-1))-first
  const at = i => stamp(frames[i])-first
  const crash = frames.findIndex(f => f.flight || f.fall > 0)
  let start, end, focus, event
  if (frames.cue) {
    event=frames.cue.event
    focus=Math.max(0,Math.min(duration,frames.cue.at-first))
    start=Math.max(0,focus-.24)
    end=Math.min(duration,focus+.16)
  } else if (!jump && crash >= 0) {
    start = focus = at(crash)
    end = Math.min(duration,focus+.48)
    event = 'Düşüş'
  } else {
    // Choose a single flight. A late landing may leave very little runout.
    let longest = 0
    for (let i=0; i<frames.length; i++) {
      if (!frames[i].air) continue
      const from = at(i)
      while (i+1<frames.length && frames[i+1].air) i++
      const to = at(Math.min(i+1,frames.length-1))
      const best = frames.peak != null && frames.peak-first >= from && frames.peak-first <= to
      if (!best && to-from <= longest) continue
      start = from
      end = to
      focus = best ? frames.peak-first : (from+to)/2
      longest = to-from
      if (best) break
    }
    if (jump || longest >= .22) event = 'Sıçrama'
  }
  if (!event || focus == null) {
    // Stay clear of the clip boundaries when choosing a turn.
    event = undefined
    let lean = .24
    focus = duration*.55
    for (let i=0; i<frames.length; i++) {
      if (at(i)<.75 || at(i)>duration-.75 || Math.abs(frames[i].lean)<=lean) continue
      lean = Math.abs(frames[i].lean)
      focus = at(i)
      event = 'Viraj'
    }
    start = end = focus
  }
  // Never cut through a launch, landing or separation from the bike.
  const cut = start-.42
  const clear = !frames.some((frame,i) => frame.air && Math.abs(at(i)-cut)<.18)
  const split = clear && duration>=2.6 && cut>=.92 && duration-cut>=1.2 ? cut : 0
  return {duration, start, end, focus, event, split}
}

export function pace(plan, at) {
  if (!plan.event) return .8
  if (['Çıkış','Köprü','Kestirme'].includes(plan.event)) return 1
  if (plan.event==='Finiş') return 1-.42*ease((at-plan.focus+.7)/.7)
  const weight = ease((at-plan.start+.53)/.53)*ease((plan.end+.6-at)/.6)
  return .9 - (plan.event==='Viraj' ? .32 : .55)*weight
}

const rigs={'Çıkış':6,'Köprü':4,'Kestirme':7,'Kayma':5,'Sert iniş':5,'Toparlanma':7,'Finiş':8}

// Azimuth is measured from behind the rider. Both shots stay on the
// same side of travel, so screen direction survives the edit.
export function shot(film) {
  const {at,angle,plan} = film
  const {duration,split,focus,event} = plan
  const progress = ease(at/Math.max(.01,duration))
  // Keep one rig for the duration of a highlight, including the landing.
  const rig=angle===3 ? rigs[event] : angle
  if (rig===4) return {arc:1.57,radius:5.6,rise:2.4,fov:35,lead:.14,track:0}
  if (rig===5) return {arc:1.28,radius:2.15,rise:.49,fov:39,lead:.48,low:1}
  if (rig===6) return {arc:2.98-.24*progress,radius:4.3,rise:1.64,fov:33,lead:.15}
  if (rig===7) return {arc:1.06,radius:7.8,rise:7.2,fov:34,lead:.82,track:.78}
  if (rig===8 && event==='Finiş') return {arc:1.02,radius:18,rise:7.6,fov:18,lead:.55,track:.85}
  if (rig===8) return {arc:1.73,radius:18,rise:6.5,fov:16,lead:.55,track:.32}
  if (angle===0) return {arc:.48+.33*progress, radius:4.55, rise:1.93, fov:38, lead:.61}
  if (angle===1) return {arc:1.18+.84*progress, radius:6.9, rise:5.3-1.4*progress, fov:35, lead:1.04}
  if (angle===2) return {arc:2.47-.42*progress, radius:3.65, rise:1.12, fov:40, lead:.24}
  if (split && at<split) {
    const u = ease(at/split)
    return {arc:.57+.38*u, radius:7.4-2*u, rise:4.6-2.53*u, fov:34, lead:.98}
  }
  const u = ease((at-split)/Math.max(.01,duration-split))
  const pass = Math.tanh((at-focus)*1.32)
  const jump = event==='Sıçrama'
  return {
    arc:1.57-(jump ? .52 : .77)*pass,
    radius:(jump ? 4.65 : 4.26)+.85*pass*pass,
    rise:(jump ? 1.02 : 1.32)+1.36*pass*pass+.54*u,
    fov:jump ? 35 : 37,
    lead:.43+.23*u,
  }
}
