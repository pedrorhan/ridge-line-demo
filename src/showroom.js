import * as T from 'three'
import { handlebars, barIndex } from './kit.js'
import { bike } from './bike.js'
import { athlete } from './athlete.js'
import { RoomEnvironment } from './RoomEnvironment.js'

// Orthographic framing keeps the component at the same scale during inspection.
// Target x, y, z, view width, camera azimuth and elevation.
const views = [
  [0,.62,-.07,1.18,1.4,.12], [0,.54,-.73,.66,.79,.36],
  [0,.69,-.47,.84,1,.2], [.77,-.37,.17,.78,-.44,.41],
  [0,1,-.35,1.04,.08,.78], [0,.46,0,.62,1.15,.1],
  [0,.54,-.73,.66,.65,.38], [0,1,-.35,.78,-.12,.86],
]
const full = [0,.53,-.05,2.32,1.32,.16]

export function showroom(canvas) {
  const renderer = new T.WebGLRenderer({canvas,alpha:true,antialias:true})
  const scene = new T.Scene(), camera = new T.OrthographicCamera(-1,1,1,-1,.02,12)
  const model = athlete(true)
  scene.add(model.root)
  const room = new RoomEnvironment(), pmrem = new T.PMREMGenerator(renderer)
  scene.environment = pmrem.fromScene(room,.05).texture
  room.dispose()
  pmrem.dispose()
  scene.environmentIntensity = .7
  const key = new T.DirectionalLight(0xffebda,2.2), rim = new T.DirectionalLight(0xd2edff,3)
  key.position.set(3,5,2)
  rim.position.set(-3,2,-3)
  scene.add(key,rim,new T.HemisphereLight(0xecf6ff,0x9ba6b1,1))
  const shadow = new T.Mesh(new T.PlaneGeometry(.65,2.2),new T.ShaderMaterial({
    transparent:true,depthWrite:false,
    vertexShader:'varying vec2 v; void main(){v=uv;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}',
    fragmentShader:`varying vec2 v;void main(){
      vec2 p=(v-.5)*2.;
      float contact=length(vec2(p.x*2.,(abs(p.y)-.536)*6.));
      gl_FragColor=vec4(.02,.045,.07,.37*exp(-3.*dot(p,p))+.68*exp(-3.*contact*contact));
    }`
  }))
  shadow.rotation.x=-Math.PI/2
  shadow.position.set(0,-.01,-.05)
  scene.add(shadow)
  let cockpit, currentKit
  let view=full, angle=full[4], elevation=full[5], pending=false
  function draw() {
    pending=false
    const w=canvas.clientWidth, h=canvas.clientHeight
    if (!w || !h) return
    renderer.setSize(w,h,false)
    let [x,y,z,width]=view
    const bar=handlebars[barIndex(currentKit)]
    if (view===views[3]) {
      x+=bar.dx
      y+=bar.dy
      if (bar.drop) { x=.57; y=-.223; z=-.072; width=.94 }
    }
    if (view===views[4] || view===views[7]) {
      y+=bar.rise*.5
      if (bar.drop) { width=.78; z=-.416; y=.948 }
    }
    const span=Math.max(width,(view===full?1.57:view===views[2] ? .89 : width*.67)*w/h)
    camera.right=span/2
    camera.left=-camera.right
    camera.top=span*h/w/2
    camera.bottom=-camera.top
    camera.updateProjectionMatrix()
    camera.position.set(x+4*Math.sin(angle)*Math.cos(elevation),y+4*Math.sin(elevation),z+4*Math.cos(angle)*Math.cos(elevation))
    camera.lookAt(x,y,z)
    if (view===views[3]) {
      cockpit ??= bike()
      cockpit.colorize(currentKit)
      renderer.render(cockpit.scene,camera)
    } else renderer.render(scene,camera)
  }
  function invalidate() {
    if (!pending) { pending=true; requestAnimationFrame(draw) }
  }
  new ResizeObserver(invalidate).observe(canvas)
  let drag
  canvas.onpointerdown=e=>{
    canvas.setPointerCapture(e.pointerId)
    drag=[e.clientX,e.clientY,angle,elevation]
  }
  canvas.onlostpointercapture=()=>{drag=null}
  canvas.onpointermove=e=>{
    if (!drag) return
    angle=drag[2]-(e.clientX-drag[0])*.012
    elevation=T.MathUtils.clamp(drag[3]+(e.clientY-drag[1])*.009,.04,1.42)
    invalidate()
  }
  canvas.onkeydown=e=>{
    if (!['ArrowLeft','ArrowRight'].includes(e.key)) return
    e.preventDefault()
    angle+=e.key==='ArrowLeft'?-.25:.25
    invalidate()
  }
  return {
    reset(q) { renderer.setPixelRatio(Math.min(devicePixelRatio,[1,1.5,2][q])) },
    focus(i) {
      view=views[i] || full
      angle=view[4]
      elevation=i===4 ? .32 : view[5]
      if ((i===4 || i===7) && handlebars[barIndex(currentKit)].drop) {
        angle=2.29
        elevation=.35
      }
      invalidate()
    },
    paint(kit) { currentKit=kit; model.colorize(kit); invalidate() }
  }
}
