import { turnAhead } from './lines.js'
// Local strip map. Keep the vertical distance scale fixed, exaggerate the
// lateral axis so the two lines at a fork stay legible on the small display.
export function navigation(canvas) {
  canvas.width = 320
  canvas.height = 256
  const c = canvas.getContext('2d', { alpha: false })
  const glass = c.createLinearGradient(0, 0, 175, 256)
  glass.addColorStop(0, '#ffffff29')
  glass.addColorStop(.48, '#ffffff09')
  glass.addColorStop(.49, '#ffffff00')
  const samples = new Array(128)
  let route, dark, lastS, lastX, lastAngle, lastTime
  function sample(s) {
    let row = samples[s % 128]
    if (row?.s === s) return row
    const split = route.section(s).split
    const x = route.x(s)
    const jump = split?.ramp === 0
    const roller = split?.roller > .33 && split.crest > -1 && split.crest <= 0
    const icon = s === route.end ? 'finish' : route.bridge(s) === 0 ? 'bridge' : jump ? 'jump' : roller ? 'roller' : ''
    row = { s, x, cut: split?.cut ?? x, split: split?.sep > 0.15, icon }
    samples[s % 128] = row
    return row
  }
  function stroke(color, width) {
    c.lineWidth = width
    c.strokeStyle = color
    c.stroke()
  }
  function marker(icon, x, y) {
    c.save()
    c.translate(x, y)
    c.fillStyle = '#071824'
    c.beginPath()
    c.roundRect(-18,-16,36,32,7)
    c.fill()
    stroke(icon === 'jump' ? '#ff963b' : '#9bdcff', 2)
    c.beginPath()
    if (icon === 'bridge') {
      for (const x of [-9,9]) { c.moveTo(x,-10); c.lineTo(x,10) }
      for (const y of [-7,0,7]) { c.moveTo(-9,y); c.lineTo(9,y) }
    } else if (icon === 'roller') {
      c.moveTo(-12,6)
      c.bezierCurveTo(-6,6,-7,-7,0,-7)
      c.bezierCurveTo(7,-7,6,6,12,6)
    } else if (icon === 'jump') {
      c.moveTo(-12,8); c.lineTo(-4,8); c.lineTo(5,-5)
      c.moveTo(-2,-6); c.lineTo(6,-7); c.lineTo(7,0)
      c.moveTo(7,8); c.lineTo(12,8)
    } else {
      c.fillStyle = '#fff'
      for(let i=0;i<4;i++) for(let j=0;j<3;j++) if ((i+j)%2 === 0) c.fillRect(-12+i*6,-9+j*6,6,6)
    }
    stroke('#fff', 4)
    c.restore()
  }
  return function update(t, r, night) {
    if (!t) return false
    if (route !== t) {
      route = t
      samples.fill(null)
    } else if (night === dark && Math.abs(r.s-lastS)<2) {
      if (r.s===lastS && r.x===lastX && r.heading===lastAngle) return false
      if (Math.abs(r.time-lastTime) < 1/20) return false
    }
    dark=night
    lastS=r.s
    lastX=r.x
    lastAngle=r.heading
    lastTime=r.time
    const first = Math.max(0,Math.floor(r.s)-26)
    const end = Math.min(t.end,Math.ceil(r.s)+100)
    let span=12
    for(let i=first;i<=end;i++) {
      const row=sample(i)
      span=Math.max(span,Math.abs(row.x-r.x),Math.abs(row.cut-r.x))
    }
    const scale=136/span
    const X=x=>160+(x-r.x)*scale
    const Y=s=>202-(s-r.s)*2.1
    c.fillStyle=night?'#04121e':'#193b43'
    c.fillRect(0,0,320,256)
    c.lineCap='round'
    c.lineJoin='round'
    // Contours scroll with the terrain, independently of the headset shake.
    c.beginPath()
    for(let side of [-1,1]) for(let band=0;band<7;band++) {
      for(let i=first;i<=end;i+=2) {
        const x=X(sample(i).x)+side*(42+band*25+10*Math.sin(i*.16+band*.5))
        if(i===first)c.moveTo(x,Y(i))
        else c.lineTo(x,Y(i))
      }
    }
    stroke(night?'#113043':'#30585a',2)
    function line(cut, outline) {
      c.beginPath()
      for(let i=first;i<=end;i++) {
        const row=sample(i)
        const x=X(cut?row.cut:row.x)
        if(i===first || (cut && !row.split)) c.moveTo(x,Y(i))
        else c.lineTo(x,Y(i))
      }
      stroke(outline?'#06151c':cut?'#ff9135':night?'#4cc39b':'#63f5a3',outline?17:10)
    }
    line(false,true)
    line(false,false)
    line(true,true)
    line(true,false)
    for(let i=first;i<=end;i++) {
      const row=sample(i)
      if(row.icon) marker(row.icon,X(row.icon==='jump'||row.icon==='roller'?row.cut:row.x),Y(i))
    }
    c.fillStyle='#06142088'
    c.fillRect(0,202,320,54)
    c.save()
    c.translate(160,202)
    c.rotate(Math.atan2(scale*Math.sin(r.heading),2.1*Math.cos(r.heading)))
    c.beginPath()
    c.moveTo(0,-23); c.lineTo(16,16); c.lineTo(0,10); c.lineTo(-16,16); c.closePath()
    stroke('#071721',8)
    c.fillStyle=night?'#cbeeff':'#fff'
    c.fill()
    c.restore()
    // Keep direction legible even when a surface warning owns the HUD.
    const bend = turnAhead(t,r)
    function turnIcon(turn,follow) {
      c.save()
      c.translate(bend.side>0 ? 282 : 38,follow ? 160 : 215)
      const size = follow ? .72 : 1
      c.scale(turn.side*size,size)
      c.beginPath()
      c.moveTo(-18,18)
      c.lineTo(-18,0)
      c.quadraticCurveTo(-18,-13,-4,-13)
      c.lineTo(18,-13)
      c.moveTo(6,-25)
      c.lineTo(18,-13)
      c.lineTo(6,-1)
      stroke('#071721',16)
      stroke(turn.brake ? '#ff805a' : follow ? '#fff2cb' : '#ffc468',9)
      c.restore()
    }
    if (bend) {
      turnIcon(bend,false)
      if (bend.next) turnIcon(bend.next,true)
    }
    c.fillStyle=glass
    c.fillRect(0,0,320,256)
    return true
  }
}
