import { metricText } from './format.js'
import { order } from './regions.js'
import { medals, medal, targets } from './race.js'

export const stages=order.filter(i=>i!==3)
const missions = [
  { title: 'Finişe ulaş' },
  { title: 'Bir kestirmeyi tamamla', shortcuts: 1 },
  { title: 'En az 3 m atla', jump: 3 },
  { title: 'En az bronz madalya kazan', rank: 2 },
  { title: 'İki kestirmeyi tamamla', shortcuts: 2 },
  { title: 'Toplam 1 sn havada kal', air: 1 },
  { title: '40 km/sa hıza ulaş', speed: 40 },
  { title: 'En az 4 m atla ve madalya kazan', jump: 4, rank: 2 },
  { title: 'İki kestirmeyi tamamla ve madalya kazan', shortcuts: 2, rank: 2 },
  { title: 'En az gümüş madalya kazan', rank: 1 },
  { title: 'Bir kestirmeyi tamamla ve en az gümüş kazan', shortcuts: 1, rank: 1 },
]
export const mission = id => missions[stages.indexOf(id)]

// Both the live counter and finish check use unrounded race values.
export function objective(id, season) {
  const goal = mission(id)
  const limit = goal.rank == null ? Infinity : targets(id, season)[goal.rank]
  const metric = ['shortcuts', 'jump', 'air', 'speed'].find(key => goal[key])
  const label = { shortcuts: 'Kestirme', jump: 'Atlayış', air: 'Havada', speed: 'Hız' }[metric]
  const unit = { shortcuts: '', jump: ' m', air: ' sn', speed: ' km/sa' }[metric]
  const target = goal[metric]
  const value = (r, stats) => metric === 'shortcuts' ? r.shortcuts || 0 : stats[metric]
  const met = (r, stats) => !metric || value(r, stats) >= target
  return {
    passed: (r, stats) => r.time <= limit && met(r, stats),
    progress(r, stats, clock) {
      if (!metric && !isFinite(limit)) return goal.title
      const parts = []
      if (metric) {
        const n = metricText(Math.min(target, value(r, stats)))
        parts.push((met(r, stats) ? '✓ ' : '') + label + ' ' + n + '/' + target + unit)
      }
      if (isFinite(limit)) {
        const remaining = limit - r.time
        parts.push(medals[goal.rank] + (remaining < 0 ? ' süresi doldu' : ' · ' + clock(remaining)))
      } else if (met(r, stats)) parts.push('Finişe ulaş')
      return parts.join('  ·  ')
    },
  }
}
export const badges = [
  { name: 'Kadro koruması', goal: 'İlk etap', requirement: 'İlk etabı bitir' },
  { name: 'Geniş lastik', goal: '3 etapta madalya', requirement: '3 etapta madalya kazan' },
  { name: 'Gidon desteği', goal: '11 görev', requirement: '11 görevi tamamla' },
]
export function awards(book) {
  const entries=stages.map(i=>book[i]).filter(Boolean)
  return [entries.length>0,entries.filter(e=>e.medal).length>=3,entries.filter(e=>e.done).length===stages.length]
}
export function complete(book,i,season,r,stats) {
  const before=awards(book), old=book[i]
  const earned=medal(i,season,r.time)
  const passed=objective(i,season).passed(r,stats)
  book[i]={ done:!!(passed || old?.done), medal:medals.find(m=>m===earned || m===old?.medal)||'' }
  const after = awards(book)
  return {passed,unlocks:badges.filter((_,j)=>!before[j] && after[j]).map(b=>b.name)}
}
