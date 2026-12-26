export const parts = ['Kadro','Lastik','Amortisör','Eldiven','Gidon']
export const finishes = [
  ['Orijinal',null], ['Kutup',0xd8ebef], ['Nar',0xd53925], ['Petrol',0x087e83],
  ['Kehribar',0xf3aa30], ['Kobalt',0x335ad8], ['Titanyum',0x90969e]
]
export function painter(...materials) {
  const defaults = materials.map(m=>m.color.getHex())
  return (kit=[])=>{
    const model = modelIndex(kit)
    materials.forEach((m,i)=>{
      const base = i === 0 && model ? bikes[model].paint : defaults[i]
      const stock = i===4 && handlebars[barIndex(kit)].drop ? 0xc51d36 : base
      m.color.setHex(finishes[kit[i]]?.[1] ?? stock)
    })
  }
}

// Slot eight follows the five finishes and three career accessories.
export const bikes = [
  { name: 'Sırt', type: 'Enduro', paint: 0xce4b19 },
  { name: 'Yel', type: 'Arazi', paint: 0x16bdaa },
  { name: 'Kaya', type: 'İniş', paint: 0xffbb19 },
]
export function modelIndex(kit) {
  return bikes[kit?.[8]] ? kit[8] : 0
}

// Grip offsets in the helmet and external models' respective coordinate systems.
export const handlebars = [
  { name:'Kavisli', feel:'Dengeli tutuş', dx:0, dy:0, width:0, rise:0 },
  { name:'Düz', feel:'Hızlı yön değişimi', dx:-.095, dy:-.072, width:-.044, rise:-.04 },
  { name:'Yüksek', feel:'Kontrollü dönüş', dx:.071, dy:.105, width:.032, rise:.048 },
  { name:'Drop', feel:'Düşük hava direnci', drop:true, dx:-.15, dy:.13, width:-.086, rise:-.014 },
]
export function barIndex(kit) {
  const model = modelIndex(kit)
  const choice = kit?.[9+model]
  return Number.isInteger(choice) && handlebars[choice] ? choice : model
}

// Relative to the original Enduro. Resolve once when the ride starts.
const frames = [
  { mass: 1, agility: 1, stability: 1, travel: 1, impact: 1 },
  { mass: .88, agility: 1.10, stability: .78, travel: .78, impact: 1.24 },
  { mass: 1.15, agility: .92, stability: 1.21, travel: 1.22, impact: .74 },
]
export function setup(kit) {
  const model = modelIndex(kit)
  const bike = { ...frames[model], model, aero: 1 }
  switch (barIndex(kit)) {
    case 1:
      bike.agility *= 1.065
      bike.stability *= .96
      break
    case 2:
      bike.agility *= .955
      bike.stability *= 1.075
      break
    case 3:
      bike.aero = .90
      bike.agility *= .94
      bike.stability *= .96
      break
  }
  return bike
}
