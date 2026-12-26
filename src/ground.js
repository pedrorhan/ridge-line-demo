import { onDeck } from './feedback.js'

// Each band has an irregular leading edge shared with the terrain shader.
export const soils = [
  // grip, rolling drag, vibration, sink, sound
  [1,0,0,0,0], [.88,.37,.57,.006,2400], [.76,1.42,.17,.048,360],
  [.81,.17,1,0,1050], [.69,.09,.09,0,4100], [.56,0,.025,0,6800]
]
export function soil(t,s,x) {
  if (!t.relief || Math.abs(t.bridge(s)) < 9) return 0
  if (t.season===3 && Math.sin(s*.157+1.7)+.42*Math.sin(s*.39)>.84) return 5
  const pos=s+.72*Math.sin(2*x)+.26*Math.sin(5*x)
  const p=pos%160
  if (p<23 || p>154) return 0
  const i=Math.floor((p-23)/36)
  return p-23-i*36<10 ? (i+t.i+Math.floor(pos/160))%4+1 : 0
}
// Resolve the same priority as soil() before shading the tyre grooves.
export const surfaceMask = `
  float bandPos=-P.z+.72*sin(2.*P.x)+.26*sin(5.*P.x);
  float pBand=mod(bandPos,160.)-23.;
  float crossing=crossings.x+crossings.y*floor(.5+(-P.z-crossings.x)/crossings.y);
  bool nearDeck=crossing>=0. && (finishAt<0. || crossing<=finishAt-42.) && abs(P.z+crossing)<9.;
  float frostWave=sin(-P.z*.157+1.7)+.42*sin(-P.z*.39);
  bool iceZone=season==3 && !nearDeck && frostWave>.84;
  float terrainType=0.;
  if(!nearDeck && !iceZone && bandPos>=0. && pBand>=0. && pBand<=131. && mod(pBand,36.)<10.)
    terrainType=1.+mod(floor(pBand/36.)+float(region)+floor(bandPos/160.),4.);
  float onPath=1.-smoothstep(.89,1.02,abs(V.x));
  float ice=iceZone?onPath:0.;
  float mud=terrainType==2.?onPath:0.;
  float powder=season==3 && !iceZone && terrainType==0.?onPath:0.;
`
export const bands = `
  if(terrainType>0.){
    float k=terrainType-1.;
    float within=mod(pBand,36.);
    float fringe=smoothstep(0.,.56,min(within,10.-within)+.35*(fan-.5));
    float cover=(1.-wall)*onPath*(.63+.37*fringe);
    vec3 crushed=mix(vec3(.68,.595,.47),stoneHue,.23);
    vec3 slab=mix(vec3(.39,.36,.345),stoneHue,.18);
    float faultLight=smoothstep(.29,.67,veins+.31*(layer.a-.5)+.18*(flakes.r-.5));
    vec3 stoneTint=k<1.?crushed*(.69+.42*grit+.18*fan-.27*pocket):
      k<2.?vec3(.255,.125,.063)*(.65+.66*rough+.24*rut):
      k<3.?slab*(.69+.48*faultLight+.28*flakes.r-.29*fracture-.23*flakes.g):
      vec3(.19,.265,.305)*(.72+.38*layer.r+.21*faultLight-.23*fissure);
    albedo=mix(albedo,stoneTint,.88*cover);
    if(k==3. || k==1.)film=max(film,cover*(k==3.?.96:.48));
  }
`

// Rates per metre. A wet rock rinses exposed dust faster than packed mud.
export function tyreDirt(t, s, type, distance, load, wet) {
  if (!distance || onDeck(t,s)) return load
  if (type === 4) return load * Math.exp(-.09 * distance)
  if (type === 5 || (t.season === 3 && type === 0)) return load * Math.exp(-.009 * distance)
  const target = type === 2 ? 1 : .64 + .14 * wet
  const rate = type === 2 ? .23 : type === 1 ? .047 : type === 3 ? .024 : .016
  return target + (load - target) * Math.exp(-rate * distance)
}
