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
export const bands = `
  float bandPos=-P.z+.72*sin(2.*P.x)+.26*sin(5.*P.x);
  float pBand=mod(bandPos,160.)-23.;
  float crossing=crossings.x+crossings.y*floor((.5+(-P.z-crossings.x)/crossings.y));
  bool nearDeck=crossing>=0. && (finishAt<0. || crossing<=finishAt-42.) && abs(P.z+crossing)<9.;
  if(!nearDeck && pBand>=0. && pBand<132. && mod(pBand,36.)<10. && !(season==3 && patchZone>.45)){
    float k=mod(floor(pBand/36.)+float(region)+floor(bandPos/160.),4.);
    float cover=(1.-wall)*(1.-smoothstep(.91,1.09,abs(V.x)));
    vec3 stoneTint=k<1.?vec3(.68,.595,.47)*(.55+.87*grit):
      k<2.?vec3(.255,.125,.063)*(.65+.66*rough+.24*rut):
      k<3.?vec3(.42,.37,.34)*(.52+.84*step(.49,flakes.r)+.24*grit):
      vec3(.19,.265,.305)*(.78+.45*layer.r);
    albedo=mix(albedo,stoneTint,.88*cover);
    if(k==3. || k==1.)film=max(film,cover*(k==3.?.96:.48));
  }
`

// Rates per metre. A wet rock rinses exposed dust faster than packed mud.
export function tyreDirt(t, s, type, distance, load, wet) {
  if (!distance || Math.abs(t.bridge?.(s)) < 6) return load
  if (type === 4) return load * Math.exp(-.09 * distance)
  if (type === 5 || (t.season === 3 && type === 0)) return load * Math.exp(-.009 * distance)
  const target = type === 2 ? 1 : .64 + .14 * wet
  const rate = type === 2 ? .23 : type === 1 ? .047 : type === 3 ? .024 : .016
  return target + (load - target) * Math.exp(-rate * distance)
}
