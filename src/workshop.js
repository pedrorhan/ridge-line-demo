import { setup, handlebars, barIndex, bikes, modelIndex, parts, finishes } from './kit.js'
import { showroom } from './showroom.js?v=52'

const extras = ['Kadro koruması','Geniş lastik','Gidon desteği']
const requirements = ['İlk etabı bitir','3 farklı etapta madalya al','11 görevi tamamla']
const factory = ['#ce4b19','#181819','#d7953b','#936e4a','#172027']
const icon = path => '<svg aria-hidden="true" viewBox="0 0 24 24">'+path+'</svg>'
const lock = icon('<rect x="5" y="10" width="14" height="11" rx="3"/><path d="M8 10V7a4 4 0 0 1 8 0v3M12 15v2"/>')
const check = icon('<path d="m5 12 5 5 9-10"/>')
const symbols = [
  'M3 7h14L9 18 3 7Zm6 11h11L16 4h4M7 4h5M9 4l1 3',
  'M12 2a10 10 0 1 0 .01 0M12 6a6 6 0 1 0 .01 0',
  'M6 4l12 3M12 3l-1 2M7 5 3 19m14-12-4 14M4 12l-2 7m12-5-2 7M6 11l9 3',
  'M7 21 3 12q0-3 2-2l3 3V5q1-3 3 0v5-7q2-3 3 0v7-6q2-2 3 1v6-4q2-2 3 1v7l-3 6ZM8 17h9',
  'M2 6h5l3 4h4l3-4h5M12 10v8m-3 0h6M2 8h4m12 0h4',
  'M12 2 3 6l1 8q2 5 8 8 6-3 8-8l1-8ZM8 12l3 3 5-6',
  'M7 3h10l2 4v10l-2 4H7l-2-4V7ZM9 3v18m6-18v18M5 9h4m6 5h4',
  'M2 5h4l4 8h4l4-8h4M8 9h8m-4 4v6M9 19h6',
].map(d=>icon('<path d="'+d+'"/>'))
const el = id => document.getElementById(id)
let studio
export function garage(kit, unlocked, quality, change) {
  const initial = kit.slice()
  const undo = el('kitUndo')
  undo.disabled = true
  const commit = change
  change = () => {
    undo.disabled = JSON.stringify(initial) === JSON.stringify(kit)
    return commit()
  }
  studio ??= showroom(el('showBike'))
  studio.reset(quality)
  let selected=0, closeup=false
  const rows=[], upgrades=[], models=[]
  const hint=el('kitHint'), status=el('kitStatus')
  status.textContent='Seçimler otomatik kaydedilir.'
  function focus(i, zoom) {
    selected=i
    closeup=zoom
    el('whole').setAttribute('aria-pressed',!zoom)
    el('detail').setAttribute('aria-pressed',zoom)
    rows.forEach((row,j)=>row.classList.toggle('inspecting',i===j))
    studio.focus(zoom?i:-1)
  }
  let tempView=false
  function restore() {
    if (tempView) studio.focus(closeup ? selected : -1)
    tempView=false
    studio.paint(kit)
    hint.textContent='Önizlemek için üzerine gel, seçmek için tıkla.'
  }
  function option(button,i,value,locked,name) {
    const label=i<5?parts[i]+' · '+name:extras[i-5]
    const tip=label+(locked?' · '+locked:'')
    button.title=tip
    button.setAttribute('aria-label',tip)
    button.setAttribute('aria-disabled',!!locked)
    const preview=()=>{
      const sample=kit.slice()
      sample[i]=value()
      if ((closeup && selected!==i) || (!closeup && i===3)) {
        studio.focus(i)
        tempView=true
      }
      studio.paint(sample)
      hint.textContent=tip
    }
    button.onmouseenter=button.onfocus=preview
    button.onmouseleave=button.onblur=restore
    button.onclick=()=>{
      if (locked) { focus(i,true); preview(); return }
      kit[i]=value()
      if (closeup || i===3) focus(i,true)
      else selected=i
      refresh()
      hint.textContent=label
      status.textContent=change()?'Kaydedildi':'Kaydedilemedi'
    }
  }
  function refresh() {
    const model=modelIndex(kit)
    const bike=setup(kit)
    const chart=el('handling')
    chart.replaceChildren()
    const ratings=[['Hızlanma',1/bike.mass],['Çeviklik',bike.agility],
      ['Hızda denge',bike.stability],['Darbe emilimi',1/bike.impact]]
    for (const [label, value] of ratings) {
      const item=document.createElement('span')
      const level=Math.min(100, Math.round(65 + (value-1)*98))
      item.textContent=label
      const bar=document.createElement('i')
      bar.style.setProperty('--level',level+'%')
      bar.setAttribute('role','meter')
      bar.setAttribute('aria-label',label)
      bar.setAttribute('aria-valuenow',level)
      item.append(bar)
      chart.append(item)
    }
    const note=document.createElement('div')
    note.innerHTML='<strong>'+bikes[model].name+' · '+['Orta ağırlık','Hafif','Ağır'][model]+'</strong><span>'+
      ['Dengeli','Sert','Yumuşak'][model]+' süspansiyon</span><span>'+handlebars[barIndex(kit)].feel+'</span>'
    chart.append(note)
    el('barTypes').querySelectorAll('button').forEach((b,i)=>{
      b.setAttribute('aria-pressed',i===barIndex(kit))
    })
    models.forEach((button,i)=>button.setAttribute('aria-pressed',model===i))
    rows[4].querySelector('.paint').style.setProperty('--tone',handlebars[barIndex(kit)].drop?'#c51d36':factory[4])
    rows[0].querySelector('.paint').style.setProperty('--tone','#'+bikes[model].paint.toString(16).padStart(6,'0'))
    rows.forEach((row,i)=>{
      const j=kit[i] || 0
      row.classList.toggle('inspecting',selected===i)
      row.querySelector('small').textContent=finishes[j][0]
      row.querySelectorAll('.paint').forEach((b,k)=>b.setAttribute('aria-pressed',k===j))
    })
    upgrades.forEach((b,j)=>{
      b.setAttribute('aria-pressed',!!kit[5+j])
      if(unlocked[j]) b.querySelector('small').textContent=kit[5+j]?'Takılı':'Tak'
    })
    restore()
  }
  el('whole').onclick=()=>{focus(selected,false);restore()}
  el('detail').onclick=()=>{focus(selected,true);restore()}
  undo.onclick = () => {
    kit.splice(0,kit.length,...initial)
    focus(0,false)
    refresh()
    status.textContent=change()?'İlk seçimlere dönüldü':'Kaydedilemedi'
  }
  undo.title='Atölyeyi açtığından beri yaptığın değişiklikleri geri al'
  el('kitDone').onclick=()=>el('panel').close()
  el('barTypes').replaceChildren()
  const profiles = ['M2 8L8 10Q10 12 12 12T16 10L22 8','M2 11H22','M2 5H6L10 15H14L18 5H22','M7 18H4Q1 18 2 13L4 7Q5 5 8 5H16Q19 5 20 7L22 13Q23 18 20 18H17']
  handlebars.forEach(({name},i)=>{
    const b=document.createElement('button')
    b.innerHTML=icon('<path d="'+profiles[i]+'"/>')+name
    b.title=name+' gidon'
    b.onclick=()=>{
      kit[9+modelIndex(kit)]=i
      studio.paint(kit)
      focus(4,true)
      refresh()
      status.textContent=change()?name+' gidon takıldı':'Kaydedilemedi'
    }
    el('barTypes').append(b)
  })
  el('bikeModels').replaceChildren()
  bikes.forEach(({name,type,paint},i)=>{
    const b=document.createElement('button')
    b.style.setProperty('--paint','#'+paint.toString(16).padStart(6,'0'))
    b.innerHTML=name+'<small>'+type+'</small>'
    b.title=name+' · '+type
    b.onclick=()=>{
      kit[8]=i
      focus(0,false)
      refresh()
      status.textContent=change()?name+' seçildi':'Kaydedilemedi'
    }
    models.push(b)
    el('bikeModels').append(b)
  })
  el('parts').replaceChildren()
  el('upgrades').replaceChildren()
  parts.forEach((name,i)=>{
    const row=document.createElement('div')
    rows.push(row)
    const inspect=document.createElement('button')
    inspect.className='inspect'
    inspect.innerHTML=symbols[i]+'<span>'+name+'<small></small></span>'
    inspect.title=name+' · Yakın plan'
    inspect.onclick=()=>{focus(i,true);restore()}
    row.append(inspect)
    finishes.forEach(([label,hex],j)=>{
      const b=document.createElement('button')
      const locked=j>3 && !unlocked[j-4] && requirements[j-4]
      b.className='paint'
      b.style.setProperty('--tone',j?'#'+hex.toString(16).padStart(6,'0'):factory[i])
      if (j===1 || j===4 || j===6) b.classList.add('lightTone')
      b.innerHTML=locked?lock:check
      option(b,i,()=>j,locked,label)
      row.append(b)
    })
    el('parts').append(row)
  })
  extras.forEach((name,j)=>{
    const b=document.createElement('button')
    upgrades.push(b)
    const locked=!unlocked[j] && requirements[j]
    b.innerHTML=symbols[5+j]+'<span>'+name+'<small>'+(locked||'')+'</small></span>'+(locked?lock:check)
    option(b,5+j,()=>!kit[5+j],locked,name)
    el('upgrades').append(b)
  })
  focus(0,false)
  refresh()
}
