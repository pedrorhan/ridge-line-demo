import * as T from 'three'

const up = new T.Vector3(0,1,0)
const tau = Math.PI*2
const pitch = .076*tau/38

// Both free chain runs meet the moving drivetrain in frame coordinates.
// A full pedal revolution advances an integer number of links, even on seek.
export function transmission(frame,swing,cage,stays,alloy) {
  const plates = new T.InstancedMesh(new T.BoxGeometry(.007,.011,.0048),alloy,96)
  plates.instanceMatrix.setUsage(T.DynamicDrawUsage)
  plates.frustumCulled = false
  frame.add(plates)
  const link = new T.Object3D(), delta = new T.Vector3()
  const end = new T.Vector3(), mid = new T.Vector3()
  const runs = [0,1,2].map(()=>{
    const part = new T.Mesh(new T.CylinderGeometry(.0024,.0024,1,6),alloy)
    frame.add(part)
    return part
  })
  const lower = new T.Vector3(.065,.268,.106)
  const upper = new T.Vector3(.065,.42,.106)
  let phase, count
  function span(mesh,a,b,dir) {
    delta.subVectors(b,a)
    const length = delta.length()
    mesh.position.copy(a).lerp(b,.5)
    mesh.scale.y = length
    mesh.quaternion.setFromUnitVectors(up,delta.normalize())
    if (!dir) return
    link.quaternion.copy(mesh.quaternion)
    let d = ((dir*phase+1)%1)*pitch
    for (;d<length;d+=pitch) {
      link.position.copy(a).addScaledVector(delta,d)
      link.updateMatrix()
      plates.setMatrixAt(count++,link.matrix)
    }
    phase = (phase-dir*length/pitch)%1
  }
  return r => {
    const drive = Math.min(1,(r.cadence||0)/7)
    const shock = T.MathUtils.clamp(r.shockSpeed||0,-2,2)
    const hit = r.landing||0
    const wave = Math.sin(34*((r.time||0)+(r.fall||0)))
    cage.rotation.x = .1*drive - 1.9*(r.rearShock||0) + .045*shock + .09*wave*hit
    const pivot = swing.position
    for(const stay of stays) {
      end.copy(stay.hub).sub(pivot).applyQuaternion(swing.quaternion).add(pivot)
      span(stay.mesh,end,stay.anchor,0)
    }
    count=0
    phase = (r.crank*38/tau)%1
    end.set(.065,.415,.54).sub(pivot).applyQuaternion(swing.quaternion).add(pivot)
    span(runs[0],upper,end,-1)
    end.set(0,-.082,.024).applyQuaternion(cage.quaternion).add(cage.position)
      .sub(pivot).applyQuaternion(swing.quaternion).add(pivot)
    mid.copy(lower).lerp(end,.5)
    mid.y -= .003+.007*(1-drive)+.003*shock+.009*wave*hit
    phase = (r.crank*38/tau)%1
    span(runs[1],lower,mid,1)
    span(runs[2],mid,end,1)
    plates.count=count
    plates.instanceMatrix.needsUpdate=true
  }
}
