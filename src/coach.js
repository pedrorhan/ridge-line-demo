import { bends } from './lines.js'
import { barIndex, modelIndex } from './kit.js'

// coach1 never recorded the handlebar. It cannot identify a comparable run.
export function comparisonKey(raceKey, kit) {
  return 'coach2.' + raceKey + '.' + modelIndex(kit) + '.' + barIndex(kit)
}

// Only shared, completed intervals are comparable, even after a fall.
const interval = 50, limit = 256
export function compare(times, previous, end) {
  if (!Array.isArray(previous) || previous.length > Math.min(limit,Math.ceil(end/interval)) ||
    previous.some((at,i) => !Number.isFinite(at) || at <= (previous[i-1] ?? 0))) return null
  let best, worst, total, lastMs = 0
  for (let i=0; i<Math.min(times.length,previous.length); i++) {
    const before = previous[i]
    const to = Math.min(end,(i+1)*interval)
    const ms = Math.round(times[i]*1000)-Math.round(before*1000)
    const part = {from:i*interval,to,delta:(ms-lastMs)/1000}
    // Show the exact total, but keep tiny differences out of coaching advice.
    if (part.delta < -.005 && (!best || part.delta < best.delta)) best=part
    if (part.delta > .005 && (!worst || part.delta > worst.delta)) worst=part
    total = {to,delta:ms/1000}
    lastMs = ms
  }
  return total ? {total,best,worst} : null
}

export function coach(t) {
  const times=[]
  let s=0, time=0, brakeTime=0, falling=false, flying=false
  let turns=0, clean=0, landings=0, smooth=0, saves=0, slides=0
  let nextTurn, dirty=false, edge=false, slide=0, unsafe=false
  let roughAt, wideAt, slipAt, slipTime=-Infinity, roughTime=-Infinity
  function findTurn(from) {
    // Keep the same apex grid as the visible riding line.
    const start=Math.floor(from/48)*48
    return bends(t,start-26).find(b=>b.at>=from && b.at<start+48) ?? {at:start+48, boundary:true}
  }
  function add(r,braking) {
    if (falling || r.time<=time && !r.fall) return
    let event
    falling=!!r.fall
    const dt=Math.max(0,r.time-time)
    if (braking) brakeTime+=dt
    while (!falling && times.length<limit && r.s>s && s<t.end) {
      const at=Math.min(t.end,(times.length+1)*interval)
      if (r.s<at) break
      times.push(time+dt*(at-s)/(r.s-s))
      if (at===t.end) break
    }
    time=r.time
    s=r.s
    if (!r.air && !falling && r.frontSlip>.45 && r.frontBrake>.25) {
      slipAt=Math.round(s)
      slipTime=time
    }
    if (flying && !r.air) {
      landings++
      if (!falling && r.recovery<=.13) smooth++
      else if (!falling) {
        roughAt=Math.round(s)
        roughTime=time
        event='Sert iniş'
      }
    }
    flying=!!r.air
    if (!nextTurn) nextTurn=findTurn(0)
    while (nextTurn.boundary && s>=nextTurn.at-5) nextTurn=findTurn(nextTurn.at)
    if (!nextTurn.boundary && s>=nextTurn.at-5) {
      dirty ||= falling || r.edge>.55 || r.frontSlip>.45 || r.recovery>.13
      if (falling || s>=nextTurn.at+5) {
        turns++
        if (!dirty) {
          clean++
          event ??= 'Viraj'
        }
        else wideAt=nextTurn.at
        dirty=false
        nextTurn=findTurn(nextTurn.at+1)
      }
    }
    if (falling || flying) {
      slide=0
      edge=false
      return
    }
    if (r.edge>.55) edge=true
    else if (edge && r.edge<.15) {
      saves++
      event='Toparlanma'
      edge=false
    }
    // A locked rear wheel alone isn't a controlled sideways slide.
    const lateral=Math.abs(r.side)
    if (!slide && lateral>.32 && r.rearSlip>.24) {
      slide=dt
      unsafe=false
    } else if (slide) {
      if (lateral<.14 && r.rearSlip<.15) {
        if (slide>=.12 && !unsafe && !edge && r.v>2) {
          slides++
          event='Kayma'
        }
        slide=0
      } else slide+=dt
    }
    if (slide && (edge || r.frontSlip>.45 || r.v<=2)) unsafe=true
    return event
  }
  function report(r,previous) {
    const change=compare(times,previous,t.end)
    let tip
    if (r.missedJump) tip='Kestirmede sıçrama kısa kaldı. Rampaya düz gir ve hızını koru.'
    else if (time-slipTime<1 && slipTime>=roughTime)
      tip=slipAt+' m’de ön teker fren altında kaydı. Frenlemeye daha erken başla ve ön freni kademeli bırak.'
    else if (falling && time-roughTime<1)
      tip=roughAt+' m’de sert indin. Yere değmeden önce bisikleti eğime paralel tut.'
    else if (falling) tip=Math.floor(s)+' m’de '+(r.dir<0?'sol':'sağ')+' kenarı aştın. Bu noktadan önce hızını azaltıp ortaya yönel.'
    else if (roughAt!=null) tip=roughAt+' m’de sert indin. Havada bisikletin açısını iniş eğimine yaklaştır.'
    else if (slipAt!=null) tip=slipAt+' m’de ön teker kaydı. Fren kuvvetini iki tekere dağıt.'
    else if (wideAt!=null) tip=wideAt+' m’deki virajı tekrar çalış. Hızını dönüşten önce ayarla.'
    else if (change?.worst) tip=change.worst.from+'–'+change.worst.to+' m arasında önceki sürüşün daha hızlıydı. Bu bölüme odaklan.'
    else tip=turns ? 'Tüm virajları temiz geçtin. Bir sonraki denemede çıkış hızını korumaya çalış.' : 'Viraja girmeden hızını ayarla ve çıkışa bak.'
    return {turns,clean,landings,smooth,saves,slides,brake:time?Math.round(100*brakeTime/time):0,times,change,tip}
  }
  return {add,report}
}
