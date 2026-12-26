import * as T from 'three'
import { closeRings, flutter } from './equipment.js'

// Signed metres from the elbow. Extra rings keep the contrasting jersey
// panels sewn into the moving surface, even on the inside of a tight bend.
const profile = [
  [-.305,.056],[-.286,.075],[-.266,.082],[-.222,.077],[-.191,.074],
  [-.189,.074],[-.155,.072],[-.153,.072],[-.144,.072],[-.142,.072],
  [-.119,.07],[-.098,.068],[-.077,.065],[-.06,.063],[-.044,.062],
  [-.03,.061],[-.015,.06],[0,.06],[.016,.06],[.032,.061],[.05,.062],
  [.068,.062],[.087,.061],[.106,.06],[.126,.058],[.149,.056],
  [.169,.053],[.187,.051],[.202,.05],[.204,.05],[.218,.049],
  [.22,.049],[.231,.049],[.268,.044],[.289,.037],
]
const sides = 24
const angles = Array.from({length:sides+1},(_,i)=>{
  const a = (i%sides)*2*Math.PI/sides
  return { x:Math.cos(a), y:Math.sin(a), seam:Math.cos(a*3+.5) }
})

export function sleeve(parent,material,side) {
  const upper = new T.Bone(), lower = new T.Bone()
  upper.name = 'cuff'
  lower.name = 'elbow'
  parent.add(upper,lower)
  const geo = new T.BufferGeometry(), indices = [], colors = [], uv = []
  const pos = new T.BufferAttribute(new Float32Array(profile.length*(sides+1)*3),3)
  pos.setUsage(T.DynamicDrawUsage)
  const tint = new T.Color()
  for (const [j,[s]] of profile.entries()) {
    for (const [i,{y}] of angles.entries()) {
      const k=j*(sides+1)+i
      const outside = y<-.41 && Math.abs(s)<.073
      tint.setHex(s>=.22 || outside ? 0x1b2328 :
        s>=-.189 && s<=-.155 || s>=.204 ? 0xb45932 :
        s>=-.153 && s<=-.144 ? 0xe6ddc8 : 0x1e4852)
      colors.push(tint.r,tint.g,tint.b)
      uv.push(i/sides,(s+.305)/.594)
      if (j && i) indices.push(k-sides-2,k-1,k,k-sides-2,k,k-sides-1)
    }
  }
  geo.setAttribute('position',pos)
  geo.setAttribute('normal',new T.BufferAttribute(new Float32Array(pos.array.length),3).setUsage(T.DynamicDrawUsage))
  geo.setAttribute('color',new T.Float32BufferAttribute(colors,3))
  geo.setAttribute('uv',new T.Float32BufferAttribute(uv,2))
  geo.setIndex(indices)
  // Fixed conservative bound in rider coordinates, including released arms.
  geo.boundingSphere=new T.Sphere(new T.Vector3(0,1.27,0),1.45)
  const panel=new T.Mesh(geo,material)
  panel.name='sleeve'+side
  parent.add(panel)
  const up=new T.Vector3(0,1,0), a=new T.Vector3(), b=new T.Vector3()
  const normal=new T.Vector3(), radial=new T.Vector3(), inside=new T.Vector3()
  const center=new T.Vector3(), point=new T.Vector3()
  function aim(bone,from,to,axis) {
    bone.position.copy(from)
    bone.scale.y=axis.subVectors(to,from).length()
    bone.quaternion.setFromUnitVectors(up,axis.normalize())
  }
  return (shoulder,elbow,wrist,r)=>{
    aim(upper,shoulder,elbow,a)
    aim(lower,elbow,wrist,b)
    // The transported side axis is constant on this planar two-bone chain.
    normal.crossVectors(a,b)
    if (normal.lengthSq()<1e-10) normal.set(1,0,0).addScaledVector(a,-a.x)
    normal.normalize()
    inside.crossVectors(normal,a)
    const angle=Math.acos(T.MathUtils.clamp(a.dot(b),-1,1))
    const half=Math.tan(angle*.5)
    const radius=Math.min(.084,.155/Math.max(.001,half)), cut=radius*half
    const fold=T.MathUtils.smoothstep(angle,.35,2.15), wind=flutter(r,side)
    let k=0
    for (const [s,width] of profile) {
      if (Math.abs(s)>=cut || cut<1e-6) {
        const axis=s<0?a:b
        center.copy(lower.position).addScaledVector(axis,s)
        radial.crossVectors(normal,axis)
      } else {
        // Tangent circular fillet. The inner radius stays clear of the crease.
        const phase=angle*(.5+.5*s/cut)
        const sn=Math.sin(phase), cs=Math.cos(phase)
        center.copy(lower.position).addScaledVector(a,radius*sn-cut).addScaledVector(inside,radius*(1-cs))
        radial.copy(inside).multiplyScalar(cs).addScaledVector(a,-sn)
      }
      const bunch=Math.max(0,1-Math.abs(s-.015)/.153)
      const loose=T.MathUtils.smoothstep(s,-.3,-.19)*(1-T.MathUtils.smoothstep(s,.18,.225))
      for (const {x,y,seam} of angles) {
        const wrinkle=Math.sin(133*s+2.1*x+1.4*seam+wind*1.6)
        const depth=loose*(.012+.038*wind+.088*fold*bunch*Math.max(0,y))
        const size=width*(1+depth*wrinkle)
        point.copy(center).addScaledVector(normal,size*x)
          .addScaledVector(radial,size*y*(.94+.08*bunch)-.006*wind*loose)
        pos.setXYZ(k++,point.x,point.y,point.z)
      }
    }
    pos.needsUpdate=true
    geo.computeVertexNormals()
    closeRings(geo,sides)
  }
}
