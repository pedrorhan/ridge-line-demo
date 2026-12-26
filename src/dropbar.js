import * as T from 'three'
import { batch } from './batch.js'
import { finish, garment } from './equipment.js'

// Local origin at the stem clamp. The same curves drive the showroom,
// third person rider and helmet model, including the moving brake blades.
export function dropBar(parent, { carbon, alloy, rubber, hands }) {
  const tape = finish(new T.MeshStandardMaterial({roughness:.84}), 'tape')
  const support = new T.Group()
  parent.add(support)
  const pivots = [], fingers = []
  for (const side of [-1,1]) {
    const point = ([x,y,z]) => new T.Vector3(side*x,y,z)
    function add(geo,mat,at,group=parent) {
      const obj=new T.Mesh(geo,mat)
      if(at) obj.position.copy(point(at))
      group.add(obj)
      return obj
    }
    function tube(path,r,mat,group=parent,n=24) {
      const curve=new T.CatmullRomCurve3(path.map(point))
      return add(new T.TubeGeometry(curve,n,r,12),mat,null,group)
    }
    function oval(at,scale,mat,group) {
      const obj=add(new T.SphereGeometry(1,16,12),mat,at,group)
      obj.scale.set(...scale)
      return obj
    }
    tube([[0,0,0],[.073,0,0],[.104,0,0]],.016,carbon)
    tube([[.09,0,0],[.174,.003,.004],[.216,.002,-.009],[.232,0,-.049],
      [.237,-.011,-.081],[.246,-.051,-.104],[.26,-.096,-.09],
      [.276,-.122,-.042],[.285,-.126,.024],[.292,-.132,.091]],.0175,tape,parent,88)
    oval([.292,-.132,.091],[.018,.018,.008],carbon)
    // Route the outer housing around the side of the race plate.
    tube([[.221,0,-.061],[.213,-.025,-.116],[.139,-.067,-.075],[.109,-.099,-.009],[0,-.15,.004]],.0036,rubber)
    tube([[.231,-.009,-.062],[.232,.004,-.087],[.233,.018,-.112],[.233,.044,-.119]],.0205,rubber)
    // Sculpt the raised hood around the hinge, tapering towards the palm.
    const hood=new T.Shape()
    hood.moveTo(.059,.012)
    hood.bezierCurveTo(.099,.019,.094,.057,.118,.06)
    hood.quadraticCurveTo(.143,.064,.144,.04)
    hood.lineTo(.137,.005)
    hood.lineTo(.117,-.017)
    hood.quadraticCurveTo(.09,-.024,.059,-.012)
    hood.closePath()
    const boot=add(new T.ExtrudeGeometry(hood,{
      depth:.026,bevelThickness:.006,bevelSize:.004,bevelSegments:4,
    }).translate(0,0,-.013),rubber,[.233,0,0])
    boot.rotation.y=Math.PI/2
    tube([[.253,.013,-.103],[.253,.027,-.111],[.253,.042,-.113]],.0016,carbon)
    oval([.235,.003,-.119],[.018,.026,.024],carbon)
    oval([.252,.009,-.12],[.003,.006,.006],alloy)
    const blade=new T.Group()
    parent.add(blade)
    blade.name = "lever"+side
    blade.position.copy(point([.234,.009,-.12]))
    pivots.push(blade)
    tube([[0,0,0],[.006,-.02,-.019],[.011,-.055,-.022],[.021,-.109,-.018],
      [.022,-.129,-.025]],.0075,alloy,blade)
    oval([.022,-.129,-.025],[.008,.008,.008],alloy,blade)
    tube([[0,-.01,0],[.003,-.046,-.007],[.012,-.08,-.005]],.006,carbon,blade)
    tube([[0,.034,-.012],[.105,.034,-.012],[.156,.029,-.01],[.18,.002,.004]],.008,alloy,support)
    if (hands) {
      const {glove,fingerFabric,cuff,jacket}=hands
      // Keep the palm above the rubber hood, with the web of the thumb
      // against its raised nose. The wrist follows the forearm axis.
      const shell=(rings,mat,fold)=>add(garment(side,rings,fold,true),mat)
      hands.sleeve(shell([[.59,.13,.59,.1,.092],[.402,.093,.31,.077,.068],
        [.308,.059,.137,.058,.052],[.272,.047,.036,.038,.035]],jacket,.8),side,.272,.047,.036)
      shell([[.301,.056,.116,.052,.045],[.296,.054,.104,.062,.055],
        [.281,.049,.065,.052,.047],[.271,.046,.036,.046,.043],
        [.267,.045,.027,.036,.032]],cuff,.1)
      shell([[.274,.047,.052,.038,.033],[.257,.042,-.004,.042,.03],
        [.246,.038,-.044,.046,.029],[.246,.037,-.074,.047,.03],
        [.253,.033,-.094,.04,.025],[.262,.024,-.107,.023,.017],
        [.265,.02,-.112,.001,.001]],glove,.17)
      tube([[.236,.043,-.023],[.211,.033,-.047],[.201,.012,-.069],
        [.207,-.005,-.08],[.221,-.013,-.078]],.014,fingerFabric)
      oval([.221,-.013,-.078],[.014,.014,.014],fingerFabric)
      for (let j=0;j<2;j++) {
        const z=-.061+.022*j
        tube([[.268,.038,z],[.282,.014,z],[.271,-.014,z-.003],
          [.248,-.026,z-.004],[.225,-.021,z]],.0115,fingerFabric)
        oval([.225,-.021,z],[.0115,.0115,.0115],fingerFabric)
      }
      // Only the fingertips follow the lever arc. Knuckles remain embedded
      // in the glove, with separate open and closed poses per brake.
      for (let j=0;j<2;j++) {
        function curl(pull) {
          const contact = point([.012+j*.004,-.036-j*.024,-.023])
            .applyAxisAngle(new T.Vector3(1,0,0),-.25*pull).add(blade.position)
          const at=(x,y,z)=>contact.clone().add(point([x,y,z]))
          const path=new T.CatmullRomCurve3([
            point([.258,.042-j*.009,-.085+j*.013]),
            point([.275,.036-j*.021,-.105+j*.012]),
            at(.024,.014,-.003),at(.009,0,-.016),at(-.008,-.003,-.014),at(-.016,-.005,0)
          ])
          const geo=new T.TubeGeometry(path,24,.012,12)
          const pos=geo.attributes.position
          for(let k=22;k<=24;k++) {
            const c=path.getPointAt(k/24)
            for(let n=k*13;n<(k+1)*13;n++){
              const v=new T.Vector3().fromBufferAttribute(pos,n).lerp(c,k===22?.05:k===23?.27:1)
              pos.setXYZ(n,v.x,v.y,v.z)
            }
          }
          geo.computeVertexNormals()
          return geo
        }
        const open=curl(0),closed=curl(1)
        for(const key of ['position','normal']) open.morphAttributes[key]=[closed.attributes[key]]
        const joint=new T.Group()
        parent.add(joint)
        fingers.push(add(open,fingerFabric,null,joint))
      }
    }
    batch(blade)
  }
  batch(parent)
  batch(support)
  return {
    paint(mat,brace) {
      tape.color.copy(mat.color)
      support.visible=brace
    },
    brake(r) {
      for (let i=0;i<2;i++) {
        const pull=(i ? r.rearBrake : r.frontBrake) || 0
        pivots[i].rotation.x=-.25*pull
        if (hands) for(let j=0;j<2;j++) fingers[i*2+j].morphTargetInfluences[0]=pull
      }
    }
  }
}
