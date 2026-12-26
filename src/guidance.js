import { preview } from './lines.js'

function currentHazard(t,r,a) {
  if (r.frontSoil===5 || r.rearSoil===5) return 'ice'
  if (t.season===2 && r.wet>.34 && a.patch>.55 && !a.deck) return 'leaves'
  if (!a.quick && a.pinch>.45) return 'narrow'
  if (Math.abs(r.gust)>.37) return r.gust>0 ? 'gustR' : 'gustL'
  if (a.soft) return 'soft'
}

// One direction and one terrain cue can coexist. Keep them in fixed
// positions when urgency changes, so the arrows never swap with the terrain.
function roadCue(bend,danger,active) {
  const ice = active==='ice'
  const surface = ice || !danger ? active : danger.id
  const meters = danger && !ice ? Math.ceil(danger.distance) : undefined
  let speed
  if (!ice) {
    if (bend?.brake) speed = bend.next?.brake ? Math.min(bend.limit,bend.next.limit) : bend.limit
    if (danger?.brake) speed = Math.min(speed ?? Infinity,danger.target)
  }
  const target = speed == null ? undefined : Math.floor(speed*3.6)
  if (bend) {
    const id = (target == null ? 'bend' : 'slow') + (bend.side>0 ? 'R' : 'L')
    return {id,value:Math.ceil(bend.distance),target,next:bend.next?.side,surface,meters}
  }
  if (surface) return {id:surface,value:meters,target}
}

// Read only after the simulation step. No steering, braking or replay state.
export function guidance(t,r,pedal) {
  if (r.fall) return
  if (r.air) {
    if (Math.abs(r.pitch)>.28) return {id:r.pitch>0 ? 'lift' : 'lower'}
    return
  }
  if (!pedal && r.v<.1) return {id:'pedal'}
  if (r.edge>.55) return {id:r.offset>0 ? 'left' : 'right'}
  if (r.recovery>.13) return {id:'impact'}
  const a = t.section(r.s,r.x)
  const {bend,danger,edge} = preview(t,r,a)
  if (edge) return {id:edge>0 ? 'left' : 'right'}
  const active = currentHazard(t,r,a)
  if (active==='ice') return roadCue(bend,danger,active)
  if (r.charge) return {id:'charge',value:Math.round(100*r.charge/.38)}
  if (a.quick && a.split.ramp<0 && a.split.ramp>-22)
    return {id:r.v<9 ? 'speed' : 'hold',value:Math.ceil(-a.split.ramp)}
  const fork = t.upcoming(r.s)
  if (fork && !bend?.brake && !danger?.brake && !danger?.type &&
      fork.a-r.s<Math.max(12,r.v*2.1) && r.s<fork.a+(fork.b-fork.a)*.23)
    return {id:'fork'+fork.side+Boolean(fork.jump),value:r.s<fork.a ? Math.ceil(fork.a-r.s) : undefined}
  if (bend || danger) return roadCue(bend,danger,active)
  if (r.pitch<-.15) return {id:'manual'}
  if (r.time-r.cutAt<1.6) return {id:'done'}
  if (active) return {id:active}
  if (t.i===0 && !r.controlled && r.s<12) return {id:'turn'}
}
