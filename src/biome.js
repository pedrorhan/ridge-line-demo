import { drainage, watershed } from './surface.js'

// Art direction by stable save ID. These are visual profiles, not survey data.
// Stone colour, bed slopes in X/Z, spacing (m), chip thickness and plant vigour.
const profiles = [
  [0xc88059, .17, .09, .84, .64, .66], // Kızıl Sırt
  [0xd8cebc,-.38, .23,1.52, .96, .39], // Ak Geçit
  [0x948878, .66,-.24, .58, .59, .76], // Gölge Burnu
  [0xb88d69,-.21,-.18,1.13, .83, .61], // Sonsuz Sırt
  [0xd2c3a7, .32,-.26,1.71, .92, .64], // Babadağ
  [0x969994,-.53, .36,1.27,1.06,1.00], // Kaçkar
  [0xc8bcab, .65, .29,1.93,1.15, .43], // Aladağlar
  [0x82685c,-.86, .13,2.25,1.32, .29], // Nemrut
  [0xe4ac87, .06,-.03,1.43, .83, .23], // Kapadokya
  [0x8a9087,-.53,-.28, .49, .54, .52], // Munzur
  [0xc38362, .17,-.11, .71, .57, .19], // Nallıhan
  [0xcfc5b8, .27, .18,2.09,1.16, .92], // Dolomitler
].map(([stone,dx,dz,spacing,thickness,growth])=>({stone,dx,dz,spacing,thickness,growth}))

export function biome(id) {
  return profiles[id] ?? profiles[0]
}

// A world-fixed pocket persists when a stream slot is reused or the wind reverses.
export function pocket(s,side,cluster,profile) {
  const broad = drainage(s*.016+7)*.64+drainage(s*.033-8)*.36
  const {shelf,spur,flutes} = watershed(s,side,broad)
  const sheltered = .32*Math.min(1,shelf)-.29*spur-.19*flutes
  return Math.max(0,Math.min(1,profile.growth-.36+sheltered+.26*cluster))
}
