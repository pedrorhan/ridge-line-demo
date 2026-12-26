import { biome } from './biome.js'
import { windSpeed } from './wind.js'
import { precipitation } from './storm.js'
import { groundContact } from './feedback.js'
import { sunlight } from './sunlight.js'
import { bands, surfaceMask } from './ground.js'
import { printClock, printCount, spacing, scuff } from './prints.js'
import { horizon } from './climate.js'
import { ranges, strata } from './ranges.js'
import { babadag } from './babadag.js'
import { basin } from './basin.js'
import { bakeSun } from './horizon.js'
import { sediment, scree } from './sediment.js'
import * as T from 'three'
import { ridge } from './ridge.js'
import { random } from './trail.js'
const { sin, cos, abs } = Math
const shared = /* glsl */ `
uniform sampler2D grain;
uniform vec3 sun, haze, warmth;
uniform bool whiteRock, sunset, morning, night, cape;
uniform int season,region;
uniform vec3 bedAxis,stoneHue;
${strata}
uniform float finishAt;
uniform vec2 crossings;
uniform vec3 lampOrigin, lampAim;
uniform float detail,storm,rainRate,printTime,wetness,pools,moisture,snowpack,gust,seconds,flash,rainClock;
uniform highp sampler3D stone;
float mineral(vec3 pos) {return texture(stone,pos/64.).r;}
vec3 grade(vec3 c){
 // Gentle toe and soft shoulder in display space.
 c=max(vec3(0.),(c-.36)*1.115+.347);
 return min(c,vec3(.84))+.16*(1.-exp(-max(c-.84,vec3(0.))*6.25));
}

varying vec3 P;
varying vec3 face;
float n(vec2 p){return texture2D(grain,p/256.).r;}
float fb(vec2 p){return .51*n(p)+.26*n(p*2.16)+.15*n(p*4.43)+.08*n(p*9.1);}
float hash(vec2 p){return fract(52.982*fract(dot(p,vec2(.06711,.005837))));}
`
const vertexShader = `
varying vec3 P;
varying vec3 face;
varying vec2 V;
varying vec2 basinXZ;
void main(){face=normal;V=uv;basinXZ=position.xz;P=(modelMatrix*vec4(position,1.)).xyz;
gl_Position=projectionMatrix*viewMatrix*vec4(P,1.);}
`
const sky =
  shared +
  `
${horizon}
float billow(vec3 p){
 return .53*mineral(p)+.28*mineral(p*2.12)+.13*mineral(p*4.23)+.06*mineral(p*9.3);
}
void main(){
 vec3 d=normalize(P-cameraPosition);
 float h=max(d.y,0.),s=max(dot(d,sun),0.);
 vec3 zenith=sunset?vec3(.135,.265,.405):whiteRock?vec3(.065,.30,.52):vec3(.026,.215,.484);
 if(season==3)zenith=mix(zenith,vec3(.46,.57,.68),.57);
 if(morning)zenith=mix(zenith,vec3(.27,.47,.65),.53);
 vec3 c=mix(haze,zenith,1.-exp(-5.2*h));
 // Integrate a shallow, sunlit bank of cumulus from front to back.
 // A passing rain front fills one horizon before closing overhead.
 float front=season==2 && storm>0.?smoothstep(-.45,.54,1.7*storm-.94+.67*d.x+.18*d.z-.22*h):0.;
 float transmittance=1.;
 if(h>.006){
  vec3 origin=d*vec3(7.,10.,7.)+vec3(3.,sun.x*17.,15.)+seconds*vec3(.027,.001,.009);
  float trans=1.;
  vec3 scatter=vec3(0.);
  int count=detail>1.5?7:detail>.5?4:2;
  for(int i=0;i<7;i++){
   if(i>=count)break;
   float t=(float(i)+.5)/float(count);
   vec3 p=origin+d*(t*2.7);
   float body=billow(p);
   float density=body+(season==2?.185*front:season==3?.072*storm:0.)-(night?.588:season==3?.452:season==0?.48:.505)-.13*abs(2.*t-1.)-.10*(1.-smoothstep(.01,.14,h));
   float alpha=1.-exp(-max(density,0.)*29./float(count));
   float occluder=mineral(p+sun*.48);
   if(detail>1.5)occluder=mix(occluder,mineral(p+sun*1.03),.36);
   float direct=clamp(.58+3.1*(body-occluder)-1.3*max(density,0.),.0,1.);
   vec3 cloud=mix(sunset?vec3(.46,.32,.37):vec3(.445,.514,.656),warmth*1.13,direct*.70+t*.30);
   cloud+=warmth*.22*pow(s,5.)*(1.-alpha);
   scatter+=trans*alpha*cloud;
   trans*=1.-alpha;
  }
  transmittance=trans;
  c=mix(c,c*trans+scatter,smoothstep(.013,.1,h));
 }
 if(season==2 && storm>0.){
   vec3 rainBank=mix(vec3(.49,.54,.60),vec3(.215,.254,.316),smoothstep(.025,.29,h));
   c=mix(c,rainBank*(.78+.48*transmittance),front*.74);
 }
 if(night){
   vec2 uv=d.xz/(1.+h)*410.;
   vec2 cell=floor(uv);
   float star=hash(cell);
   float radius=length(fract(uv)-.2-.6*vec2(hash(cell+6.),hash(cell-8.)));
   float spark=smoothstep(.979,1.,star)*(1.-smoothstep(.0,.31,radius));
   float lunar=length(d-sun);
   float cover=smoothstep(.12,.72,transmittance);
   c=mix(vec3(.16,.235,.35),vec3(.009,.026,.084),1.-exp(-h*6.))
     +vec3(.095,.114,.15)*(1.-transmittance);
   c+=cover*(spark*smoothstep(.04,.23,h)*.88+vec3(.56,.71,.98)*
     (.26*exp(-lunar*4.2)+.41*exp(-lunar*19.)+.46*exp(-lunar*57.)));
   float disk=1.-smoothstep(.023,.025,lunar);
   float maria=fb(d.xy*154.);
   c=mix(c,vec3(.91,.96,1.)*(.78+.38*maria),disk*cover);
   c+=vec3(.072,.107,.159)*exp(-lunar*3.)*(1.-cover);
   gl_FragColor=vec4(mix(horizonLight(d),c,smoothstep(0.,.12,h))+flash,1.);
   return;
 }
 // Broad forward scatter survives thin cloud, the narrow solar disc does not.
 float discDist=length(d-sun);
 float aa=max(.0005,fwidth(discDist));
 float disc=1.-smoothstep(.006-aa,.006+aa,discDist);
 c+=warmth*(.23*pow(s,9.)*(.32+.68*beam)+
   (.51*pow(s,85.)+.79*pow(s,1250.)+1.8*disc)*transmittance*(1.-.72*front));
 gl_FragColor=vec4(mix(horizonLight(d),grade(c),smoothstep(0.,.145,h))+flash,1.);
}`
const shadowShape = `
uniform vec3 riderPos, riderAxis;
uniform float crankPhase, brakePitch;
float segment(vec2 p,vec2 a,vec2 b){
 vec2 d=b-a;return length(p-a-d*clamp(dot(p-a,d)/dot(d,d),0.,1.));
}
float riderShadow(vec3 P){
   // Project the connected rider skeleton into the bike's horizontal basis.
   mat2 basis=mat2(riderAxis.x,-riderAxis.y,riderAxis.y,riderAxis.x);
   vec2 lightSlope=sun.xz/sun.y;
   vec2 local=basis*(P.xz-riderPos.xz+(riderPos.y-P.y)*lightSlope);
   vec2 toSun=basis*lightSlope-vec2(riderAxis.z,0.);
   vec2 shift=vec2(0.,-brakePitch);
   vec2 neck=shift*1.42+vec2(.034*sin(crankPhase),.13)-toSun*1.42;
   vec2 helmet=shift*1.63+vec2(.034*sin(crankPhase),.06)-toSun*1.63;
   vec2 stem=vec2(0.,-.12)-toSun;
   vec2 hip=shift-toSun*(.78*brakePitch)+vec2(0.,.51)-toSun;
   float wheel=segment(local,vec2(0.,.32),vec2(0.,-.46))-.045;
   float torso=segment(local,hip,neck)-.18;
   float head=min(length(local-helmet)-.154,segment(local,neck,helmet)-.087);
   float bar=segment(local-stem,vec2(-.37,0.),vec2(.37,0.))-.036;
   float arms=min(segment(local,neck,stem-vec2(.33,0.)),segment(local,neck,stem+vec2(.33,0.)))-.063;
   float frame=segment(local,hip,vec2(0.,.19))-.076;
   float mask=min(min(arms,frame),min(min(wheel,bar),min(head,torso)));
   for(int i=0;i<2;i++){
     float side=2.*float(i)-1.;
     vec2 foot=vec2(.117*side,.42+.17*side*cos(crankPhase))-toSun*(.414+.17*side*sin(crankPhase));
     vec2 knee=vec2(.14*side,.17+.13*side*cos(crankPhase))-toSun*(.66+.12*side*sin(crankPhase));
     mask=min(mask,min(segment(local,hip,knee)-.092,segment(local,knee,foot)-.064));
   }
   return smoothstep(-.03,.064,mask);
}
`
const ground =
  shared +
  `
varying vec2 V;
varying float ridingLine;
${horizon}
varying vec2 basinXZ;
#include <common>
#include <packing>
#include <shadowmap_pars_fragment>

uniform sampler2D soil, screeMap;
uniform highp sampler2D printsMap;
uniform vec3 frontPatch, rearPatch;
// Interpolate between adjacent contact samples. The time test also works
// backwards when the player scrubs the replay.
vec2 tyrePrint(int wheel, float along, float footprint, float grainNoise){
  float row=along/${spacing};
  int i=int(floor(row));
  vec4 a=texelFetch(printsMap,ivec2(i & ${printCount - 1},wheel),0);
  vec4 b=texelFetch(printsMap,ivec2((i+1) & ${printCount - 1},wheel),0);
  // Join the last complete texture interval directly to the loaded tread.
  // A replay can already contain samples from later in the same turn.
  vec3 tip=wheel==0?frontPatch:rearPatch;
  float endRow=tip.y/${spacing};
  if(tip.z>=0. && row>endRow)return vec2(0.);
  if(a.w!=float(i) || a.y>printTime)return vec2(0.);
  float span=${spacing};
  if(tip.z>=0. && float(i+1)>endRow){
    b.xyz=vec3(tip.x,printTime,tip.z);
    span=max(.0001,tip.y-float(i)*${spacing});
  }else if(b.w!=float(i+1))return vec2(0.);
  vec3 sampleAt=mix(a.xyz,b.xyz,fract(row)*${spacing}/span);
  if(sampleAt.y>printTime)return vec2(0.);
  float slide=sampleAt.z;
  float width=.037+.015*slide;
  float x=(P.x-sampleAt.x)*inversesqrt(1.+pow(abs(b.x-a.x)/span,2.));
  float d=abs(x)+.006*(grainNoise-.5);
  float aa=max(.002,footprint*.42);
  float path=1.-smoothstep(width-aa,width+aa,d);
  float edge=1.-smoothstep(.001,.007+aa,abs(d-width-.003));
  // Alternating centre blocks and offset shoulder lugs, smeared under brake.
  float tooth=abs(fract(along/.041+float(wheel)*.37+.45*step(.016,d)+x*6.)-.5);
  float tread=1.-smoothstep(.13,.3,tooth);
  tread=mix(tread,.48,smoothstep(.006,.026,footprint));
  float depth=path*(.42+.58*mix(tread,1.,slide))*(.76+.67*slide);
  float age=printTime-sampleAt.y;
  float fade=season==3 ? exp(-age*.019) :
    season==2 && moisture>0. ? exp(-age*.013) : 1.;
  return vec2(depth,edge*.53)*fade;
}
// Surface gradient bump mapping in world metres, valid on vertical walls too.
vec3 relief(vec3 normal,float height){
 vec3 dx=dFdx(P),dy=dFdy(P);
 vec3 a=cross(dy,normal),b=cross(normal,dx);
 float det=dot(dx,a);
 vec3 g=(dFdx(height)*a+dFdy(height)*b)*sign(det)/max(abs(det),.0000001);
 return normalize(normal-g/max(1.,length(g)*.88));
}
${shadowShape}
void main(){
 vec3 N=normalize(face);if(V.x>10.&&V.x<18.&&N.y<0.)N=-N;
 vec2 q=P.xz;

 float dist=distance(cameraPosition,P);
 float f=fb(q*.24);
 float coverField=.5;
 vec3 c;
 vec3 albedo=vec3(0.);
 if(V.x<10.){
  float wall=smoothstep(.48,1.02,abs(V.x)+.42*(f-.5));
  vec3 p=P*vec3(1.,1.2,1.);
  float veins=.57*mineral(p*.66)+.28*mineral(p*1.4)+.15*mineral(p*4.);
  vec2 pos=q*.93+.045*vec2(f,fb(q*1.32));
  vec4 layer=texture2D(soil,pos);
  if(detail>.5)layer=mix(layer,texture2D(soil,mat2(.8,.6,-.6,.8)*pos*1.67),.32);
  float grit=n(q*151.),rough=mix(f,veins,wall);
  // Blend projections by face orientation. Local mip footprints suppress
  // grazing-angle smear on steep faces and at the foot of the cliff.
  vec3 wt=pow(abs(N),vec3(4.));
  wt/=dot(wt,vec3(1.));
  vec3 rockUV=P*.51;
  vec4 flakes=texture2D(soil,rockUV.zy)*wt.x+texture2D(soil,rockUV.xy)*wt.z+texture2D(soil,rockUV.xz)*wt.y;
  float chips=.43*mineral(p*9.)+.21*mineral(p*42.)+.36*flakes.r;
  // Fracture along sparse density boundaries instead of repeating a stripe.
  vec3 folds=p*vec3(.098,.273,.121);
  float lensing=mineral(folds*.34+vec3(1.8,5.7,4.3));
  float bed=mineral(folds+vec3(veins*.32,lensing*1.36,.0));
  float seam=abs(bed+.08*(veins-.5)-.52);
  float cut=(1.-smoothstep(.0,.026,seam))*smoothstep(.24,.65,lensing)*(1.-smoothstep(.01,.1,fwidth(bed)));
  float fissure=(1.-smoothstep(.0,.032,abs(veins-.47+.075*(chips-.5))))*smoothstep(.31,.61,lensing);
  float fade=1.-smoothstep(10.,72.,dist);
  fissure=fade*(.52*fissure+.48*flakes.g);
  cut*=fade;
  float footprint=max(length(dFdx(q)),length(dFdy(q)));
  vec2 imprint=vec2(0.);
  if(dist<32. && abs(V.x)<1. && -P.z < -riderPos.z+1.){
    vec2 front=tyrePrint(0,-P.z,footprint,grit);
    vec2 rear=tyrePrint(1,-P.z,footprint,grit);
    imprint=(max(front,rear)+.26*min(front,rear))*(1.-smoothstep(17.,32.,dist));
    imprint*=.82+.37*grit+.34*V.y;
  }
  ${surfaceMask}
  float rut=abs(V.x-ridingLine+(.21-.32*abs(ridingLine))*(fb(q*.51)-.5)+.035*(layer.r-.5));
  float worn=smoothstep(.32,.68,n(q*.68));
  float track=(1.-smoothstep(.01,.065,rut))*worn;
  float lip=(1.-smoothstep(.0,.027,abs(rut-.062)))*worn;
  float burnish=terrainType>0. || iceZone ? 0. : (1.-smoothstep(.045,.21,rut))*smoothstep(.04,.27,abs(ridingLine));
  float grainFade=1.-smoothstep(.004,.024,footprint);
  float crack=layer.g*smoothstep(.32,.63,f)*(1.-.66*wall)*(.48+.52*grainFade);
  // Compact the central rolling line. Coarse aggregates collect on the
  // broken edge and follow the same relief and pigment field.
  float shoulder=smoothstep(.28,.91,abs(V.x)+.32*(f-.5)+.16*(veins-.5));
  float fines=smoothstep(.28,.73,.45*f+.34*veins+.21*chips);
  float aggregate=smoothstep(.21,.64,layer.b+.16*flakes.r+.12*(f-.5));
  float gravel=aggregate*(.22+.78*shoulder)*fade;
  // The polished line deflects fine debris to its lip. Drainage exposes
  // coarser flakes in broken fans, especially below the outside shoulder.
  float polish=1.-smoothstep(.03,.29,rut+.045*(rough-.5));
  float wash=fb(vec2(P.x*1.64+P.z*.19,P.z*.39)+.41*vec2(f,veins));
  float fan=smoothstep(.31,.69,wash+.28*(rough-.5)+.14*(chips-.5));
  float channel=abs(wash-.46+.08*(veins-.5));
  float rill=(1.-smoothstep(.008,.053,channel))*shoulder*smoothstep(.27,.61,f)
    *(1.-smoothstep(.016,.11,fwidth(wash)))*(1.-wall);
  vec2 bedUV=mat2(.91,.415,-.415,.91)*q*.25+.044*vec2(f,veins);
  vec4 scree=texture2D(screeMap,bedUV);
  float rubble=(.045+.26*shoulder+.51*fan+.14*lip)*(1.-.82*polish);
  if(terrainType==1.)rubble=mix(rubble,.58+.36*fan-.32*polish,onPath);
  if(terrainType==3.)rubble=mix(rubble,.52+.36*fan,onPath);
  if(terrainType==4.)rubble*=1.-.84*onPath;
  if(season==3)rubble*=1.-smoothstep(.34,.89,N.y)*(.59+.26*snowpack)*(1.-onPath);
  rubble*=smoothstep(.4,.88,N.y)*(1.-.91*ice-.69*mud-.75*powder)
    *(1.-.85*clamp(imprint.x,0.,1.))*(1.-smoothstep(.017,.082,footprint));
  float pebbles=rubble*scree.b;
  float pocket=rubble*scree.g;
  // Break the bedding across shear planes, then filter subpixel seams.
  float shear=dot(P.xz,vec2(.36,-.22))+.73*lensing+.19*veins+.52*bed;
  float fault=1.-smoothstep(.012,.082,abs(fract(shear)-.5));
  fault*=1.-smoothstep(.07,.43,fwidth(shear));
  float slipPlane=smoothstep(.39,.58,veins+.37*(lensing-.5));
  float ledge=dot(P,bedAxis)+1.38*bed+.78*lensing+.33*veins+.12*chips+.34*slipPlane;
  float split=abs(fract(ledge)-.5);
  float joints=(1.-smoothstep(.01,.075,split))*(1.-smoothstep(.05,.46,fwidth(ledge)));
  float exposed=smoothstep(.36,.69,bed+.47*(veins-.5)+.28*(lensing-.5));
  float fracture=joints*(.12+.88*exposed)+.58*fault*smoothstep(.32,.65,bed);
  float reliefHeight=mix((.004+.003*grainFade)*layer.r+.0012*grit*grainFade-.004*crack+.003*lip-.005*track+.004*gravel,
    .063*veins+.021*chips-.019*fissure-.015*cut-.013*fracture,wall);
  reliefHeight+=.014*rubble*scree.r-.0016*pocket-.0065*rill-.002*polish*(1.-wall);
  // Optical relief only. Ice scuffs, powder banks up and clay keeps a groove.
  float pressed=clamp(imprint.x,0.,1.);
  float bank=imprint.y*(1.-pressed);
  reliefHeight*=1.-.78*ice-.38*mud;
  reliefHeight+=(bank-pressed)*(.0055+.012*powder+.009*mud-.0048*ice);
  reliefHeight+=.006*bank*(mud+powder);
  vec3 micro=relief(N,reliefHeight);
  N=normalize(mix(N,micro,(1.-smoothstep(7.,36.,dist))*(detail>.5?1.:.54)));
  float band=.31*bed+.38*lensing+.31*mineral(p*.072);
  band=mix(.5,band,.52+.48*fade);
  vec3 clay=mix(vec3(.54,.292,.168),vec3(.995,.78,.545),smoothstep(.21,.78,band));
  vec3 chalk=mix(vec3(.51,.425,.305),vec3(.87,.811,.727),smoothstep(.18,.75,band));
  vec3 rock=(whiteRock?chalk:clay)*(.9+.45*(veins-.5)+.37*(chips-.5)-.16*fissure-.14*cut);
  float rim=smoothstep(.31,.95,abs(V.x)+.96*(rough-.5)+.37*(chips-.5));
  vec3 dirt=mix(whiteRock?vec3(.802,.744,.64):vec3(.85,.622,.413),vec3(.59,.361,.226),V.y);
  if(region==5||region==11){
    float turf=smoothstep(.36,.69,N.y+.31*(veins-.5)+.18*(chips-.5));
    vec3 grass=region==5?vec3(.25,.512,.16):vec3(.426,.623,.195);
    if(season==2)grass=mix(vec3(.45,.289,.119),vec3(.715,.505,.197),veins);
    if(season==3)grass=vec3(.34,.334,.276);
    rock=mix(rock*vec3(.82,.91,1.),grass*(.58+.79*veins+.39*(grit-.5)),turf);
    dirt*=vec3(.84,.845,.77);
  }
  if(region==6)rock*=vec3(.96,.99,1.054);
  if(region==7){rock*=vec3(.61,.56,.58);dirt*=vec3(.79,.79,.82);}
  if(region==8)rock=mix(rock,vec3(.96,.669,.511)*(.64+.68*veins),.48);
  if(region==9){rock*=vec3(.55,.65,.67);dirt*=vec3(.75,.82,.78);}
  if(region==10)rock=mix(rock,bedding(P,veins)*(.67+.57*chips),.78);
  rock=mix(rock,stoneHue*(.58+.69*band+.26*(veins-.5)),wall*(region==10?.09:.29)*(1.-.65*N.y));
  vec3 mineralTint=stoneHue*vec3(.97,.99,1.04);
  dirt=mix(dirt,mineralTint*(.61+.61*layer.r),gravel*.53);
  dirt*=1.+.28*burnish+.14*(fines-.5)-.065*shoulder+.045*track;
  dirt*=.94+.43*(f-.5)+.105*(layer.a-.5)+.33*(layer.r-.47)+.21*layer.b-.49*crack-.064*track+.06*lip+.16*(grit-.5);
  dirt*=1.02-.095*wall+.33*(rough-.5);
  dirt*=1.+.09*polish-.11*rill+.21*(fan-.5)*shoulder;
  // Fractured bedding breaks up the lighting on long sloping faces.
  float outcrop=mineral(P*.085+vec3(lensing,0.,bed));
  float chute=abs(mineral(P*vec3(.265,.054,.265)+.49*vec3(bed,lensing,outcrop))-.46);
  float gully=(1.-smoothstep(.015,.17,chute))*smoothstep(.22,.67,1.-N.y);
  float shelf=smoothstep(.22,.64,bed+.35*(lensing-.5))*(1.-gully);
  vec3 scarp=relief(N,outcrop*1.28+.37*bed+.34*shelf-.26*gully);
  N=normalize(mix(N,scarp,wall*smoothstep(4.,32.,dist)*.74));
  float faceFade=wall*smoothstep(9.,95.,dist);
  float debris=fb(vec2(P.z*.16,P.y*.12)+P.x*.076);
  rock*=1.+faceFade*(debris-.5)*.53;
  rock*=1.+wall*(.28*(flakes.r-.48)-.15*flakes.g-.22*gully+.12*(shelf-.5));

  vec3 bounce=mix(vec3(.231,.261,.34),vec3(.405,.458,.55),N.y*.5+.5);
  if(season==0){
    dirt*=vec3(.83,.87,.89);
    float moss=smoothstep(.38,.67,rough+.24*(layer.b-.5))*smoothstep(.49,.91,abs(V.x));
    dirt=mix(dirt,vec3(.36,.47,.16),moss);
    rock=mix(rock,vec3(.356,.422,.164),moss*smoothstep(.52,.99,N.y));
  }
  float patchZone=smoothstep(.61,1.10,frostWave);
  // Broken bedding and scree follow the actual hillside beyond the tyre line.
  float skirt=smoothstep(1.01,1.97,abs(V.x));
  float ribShade=fb(vec2(P.x*.24+P.z*.1,P.y*.091)+lensing*1.5);
  float stratum=sin(ledge*2.09)*(1.-smoothstep(.32,1.4,fwidth(ledge)));
  rock*=1.+skirt*(.64*(ribShade-.5)+.09*stratum*exposed-.22*cut);
  rock*=1.+wall*(.15*(bed-.5)-.29*fracture*smoothstep(.31,.65,ribShade+.24*(veins-.5))-.13*fissure);
  // Low growth on sheltered ledges, leaving the riding surface readable.
  float habitat=smoothstep(.42,.69,rough+.24*(f-.5)+.37*(chips-.5)+.18*(flakes.r-.5))*smoothstep(.33,.78,N.y);
  vec3 cover=season==0?vec3(.36,.485,.18):season==2?vec3(.52,.305,.129):vec3(.52,.46,.245);
  if(season!=3)rock=mix(rock,cover*(.7+.62*veins+.18*(grit-.5)),
    habitat*smoothstep(.66,1.05,abs(V.x))*(region==8||region==10?.16:.55));
  float film=0.;
  if(season==2){
    vec3 autumn=mix(vec3(.47,.152,.044),vec3(.88,.52,.094),layer.r);
    dirt=mix(dirt*vec3(1.,.86,.71),autumn,patchZone*smoothstep(.36,.62,layer.r+.21*(grit-.5)));
    // Exposed, sun-facing rock dries first. Recesses retain the slower pool layer.
    float drying=night ? 0. : beam*max(0.,dot(normalize(face),sun))*(1.-rainRate)*smoothstep(.31,.82,rough);
    film=wetness*(1.-.45*drying)*smoothstep(.18,.85,N.y)*(.32+.68*smoothstep(.36,.68,1.-rough));
    // Water settles in shallow pockets and ruts. Smooth the reflection
    // normal only where a continuous film can cover the coarse texture.
    float pool=smoothstep(.34,.69,1.-rough+.12*track+.21*pressed-.18*gravel+.14*(pools-.5)+.18*rill-.25*pebbles)
      *smoothstep(.76,.97,normalize(face).y)*pools*(1.-wall);
    film+=.75*pool;
    N=normalize(mix(N,normalize(face),pool*.69));
    if(detail>.5 && dist<14. && pool>.02){
      vec2 cell=P.xz*3.7;
      vec2 id=floor(cell);
      vec2 delta=fract(cell)-.5+.23*(vec2(hash(id),hash(id+8.))-.5);
      float phase=fract(rainClock*2.6+hash(id+17.));
      float radial=length(delta);
      float wave=radial-.37*phase;
      float ripple=(1.-smoothstep(.01,.067,abs(wave)))*(1.-phase)*rainRate*pool
        *(1.-smoothstep(6.,14.,dist));
      N=normalize(N+vec3(delta.x,0.,delta.y)/max(.02,radial)*wave*14.*ripple);
      film+=.54*ripple;
    }
    dirt*=1.-.35*moisture*(1.-.26*drying);
    rock*=1.-.24*wetness*(1.-.48*drying);
  }
  if(season==3){
    float pack=smoothstep(.23,.79,mix(N.y,normalize(face).y,.72)+.24*(snowpack-.52)+.5*(veins-.5)+.46*wall*(outcrop-.5)+.12*shelf);
    vec3 snow=vec3(.81,.875,.94)*(.93+.18*mix(layer.r,flakes.r,wall)+.11*(grit-.5)-.17*track);
    dirt=mix(dirt,snow,pack*(.51+.22*snowpack+.27*smoothstep(.0,.48,rut))*(1.-.38*V.y));
    rock=mix(rock,snow,pack);
    film=0.;
    dirt=mix(dirt,vec3(.68,.78,.86),.18*patchZone*onPath);
    dirt*=1.-.10*(1.-smoothstep(.02,.065,rut));

  }
  albedo=mix(dirt,rock,rim);
  ${bands}
  vec2 soilDx=dFdx(P.xz)*vec2(.24,.16), soilDy=dFdy(P.xz)*vec2(.24,.16);
  if(ice>0.){
    // Snow survives along the lip and in rough pockets within the ice.
    float slush=smoothstep(.48,.82,.38*rough+.22*grit+.32*veins+.31*shoulder+.5*(1.-patchZone));
    float seams=textureGrad(soil,P.xz*vec2(.24,.16)+.041*vec2(f,veins),soilDx,soilDy).g;
    float frost=clamp(.09+.61*seams+.33*crack+.2*gravel+.39*pressed+.62*slush,0.,1.);
    vec3 glaze=mix(vec3(.28,.445,.555),vec3(.844,.927,.992),frost);
    albedo=mix(albedo,glaze*(.76+.31*veins+.17*layer.r+.12*(grit-.5)),ice);
    film=ice*(.95-.73*frost);
    N=normalize(mix(N,normalize(face),ice*(.62-.37*frost)));
  }
  if(mud>0.){
    float clay=smoothstep(.23,.7,.42*layer.r+.48*rough+.24*grit-.21*track);
    vec3 earth=mix(vec3(.256,.14,.077),vec3(.57,.342,.195),clay);
    float churn=.95+.21*chips+.34*bank-.18*crack+.24*layer.b;
    albedo=mix(albedo,earth*churn*(1.-.19*moisture),mud*.92);
    film=mix(film,.18+.28*wetness+.2*pools+.34*pressed+.15*track-.16*clay,mud);
  }
  vec3 shard=mix(stoneHue,albedo,.48)*(.69+.71*scree.a+.12*veins);
  if(season==3)shard=mix(shard,vec3(.82,.87,.94),powder*.78);
  albedo=mix(albedo,shard,pebbles)*(1.-.23*pocket);
  film=film*(1.-.51*pebbles)+wetness*(.14*rill+.09*pocket);
  float stain=mix(mix(season==2?.29+.17*moisture:.315,.19,mud),.105,powder);
  albedo*=1.-stain*pressed*(1.-ice)+(.14+.34*powder+.19*mud)*bank;
  albedo=mix(albedo,vec3(.49,.648,.765)*(.89+.22*layer.r),powder*pressed*.68);
  film+=pressed*(.15*powder+.19*wetness);
  film=clamp(film,0.,1.);
  float gate=P.z+finishAt;
  if(abs(gate)<.45 && abs(V.x)<.98){
    float check=mod(floor(P.x/.3)+floor((gate+.45)/.3),2.);
    albedo=mix(albedo,vec3(.065+.86*check),.75+.16*grit);
  }
  float clouds=smoothstep(.37,.55,n((P.xz+vec2(4.,1.5)*seconds)*.009));
  float light=max(dot(N,sun),0.);
  light=mix(light,.11+.7*light,faceFade);
  float exposure=daylight()*mix(.69,1.,clouds);
  float cavity=clamp(.22*crack+wall*(.21*fissure+.19*cut+.13*gully)+.23*pocket+.1*rill,0.,.42);
  bounce*=mix(vec3(.88,.91,.98),vec3(1.04,1.,.96),.5+.5*N.y)*(1.-cavity);
  c=albedo*(bounce+warmth*(sunset?.93:.81)*pow(light,.72)*exposure);
  if(film>0.){
    vec3 eye=normalize(cameraPosition-P);
    vec3 ray=reflect(-eye,N);
    float gloss=clamp(film*(1.-.47*rough),0.,1.);
    float glint=pow(max(dot(ray,sun),0.),mix(19.,78.,gloss));
    float fresnel=pow(1.-clamp(dot(eye,N),0.,1.),4.);
    vec3 skyTint=mix(horizonLight(ray),sunset?vec3(.23,.32,.46):vec3(.19,.39,.63),
      smoothstep(0.,.75,ray.y)*(.48+.52*beam));
    // Overcast sky still reflects even when the solar disc is hidden.
    float sheet=smoothstep(.28,.83,film)*smoothstep(.53,.93,N.y);
    float lowAngle=1.-smoothstep(.06,.69,dot(eye,N));
    vec3 reflected=(skyTint*(.055+.4*fresnel+.21*sheet*lowAngle)+warmth*.64*glint*beam*light)*film;
    if(night)reflected=vec3(.23,.38,.61)*(.06+.33*fresnel+.28*glint)*film;
    c+=reflected;
    albedo+=reflected;
  }
 }else if(V.x>18.){
   float lit=max(dot(N,sun),0.);
   vec3 leaves=mix(vec3(.067,.117,.063),vec3(.295,.332,.128),V.y);
   if(season==0)leaves*=vec3(1.14,1.56,.94);
   if(season==2)leaves=mix(vec3(.19,.083,.026),vec3(.867,.448,.067),V.y);
   if(season==3)leaves=mix(vec3(.144,.167,.18),vec3(.82,.88,.93),V.y*V.y);
   c=leaves*(.57+warmth*.84*lit*daylight());
 }else{
   // All drainage, crops and exposed beds share the terrain's local coordinates.
   vec2 a=cape?vec2(110.-basinXZ.x,basinXZ.y-830.):basinXZ;
   float g=fb(basinXZ*.008);
   float slope=clamp(1.-N.y,0.,1.);
   vec3 formation=vec3(basinXZ.x,V.y,basinXZ.y);
   float fold=mineral(formation*vec3(.006,.002,.005));
   float strata=mineral(formation*vec3(.013,.043,.014)+vec3(g,fold*3.6+1.5*g,g));
   float talusGrain=mineral(formation*vec3(.063,.032,.069));
   float crags=fb(basinXZ*.029+strata*.48);
   float broken=fb(basinXZ*.113+g*2.);
   float bed=smoothstep(.36,.68,strata+.23*(broken-.5));
   float detailMask=smoothstep(22.,96.,V.y);
   float drainage=abs(crags-.46);
   float cleft=(1.-smoothstep(.006,.084,drainage))*smoothstep(.06,.37,slope);
   float eroded=2.6*crags+.73*bed-1.7*cleft+.72*broken+1.8*talusGrain;
   N=normalize(mix(N,relief(N,eroded),detailMask*(detail>.5?.82:.38)));
   float light=max(dot(N,sun),0.);
   float pigment=.19*strata+.22*g+.15*broken+.07*bed+.19*fold+.18*talusGrain;
   vec3 base=mix(vec3(.43,.242,.162),vec3(.896,.657,.449),smoothstep(.18,.8,pigment));
   if(whiteRock)base=mix(vec3(.47,.372,.253),vec3(.965,.895,.773),pigment);
   float beds=dot(formation,bedAxis)*.036+1.16*fold+.42*strata;
   float seam=(1.-smoothstep(.016,.126,abs(fract(beds)-.5)))*(1.-smoothstep(.08,.48,fwidth(beds)));
   base=mix(base,stoneHue*(.62+.6*pigment),.31*slope)*(1.-.2*seam*slope*smoothstep(.3,.69,crags+.34*(fold-.5)));
   float chute=smoothstep(.21,.68,slope)*smoothstep(.32,.69,fold+.2*(g-.5));
   base*=.91+.22*crags-.23*cleft+.17*(broken-.5)+chute*(.27*(bed-.5)-.17*cleft);
   float groveMask=smoothstep(.39,.68,g+.28*(broken-.5))*(1.-smoothstep(.15,.46,slope))
                  *(1.-smoothstep(96.,265.,V.y));
   vec3 scrub=season==0?vec3(.24,.39,.15):season==2?vec3(.427,.245,.113):vec3(.318,.337,.158);
   if(season!=3)base=mix(base,scrub*(.68+.7*crags),groveMask*(whiteRock?.34:.72));
   if(season==0)base=mix(base,vec3(.35,.51,.205),.54*smoothstep(.54,.95,N.y)*smoothstep(.31,.64,g));
   if(season==2)base*=vec3(1.05,.86,.72)*(1.-.19*storm);
   if(season==3){
     float snowline=smoothstep(.35,.79,N.y+.52*(broken-.5)+.00066*V.y);
     base=mix(base,vec3(.83,.889,.965)*(.84+.24*crags),snowline);
   }
   vec3 shade=(sunset?vec3(.263,.217,.334):vec3(.241,.309,.443))+.105*N.y;
   float visibility=1.-smoothstep(.025,.82,V.x-12.);
   coverField=fb((P.xz+vec2(4.,1.5)*seconds)*.0035);
   float cloudShade=.68+.32*smoothstep(.28,.64,coverField);
   c=base*(shade+warmth*.99*pow(light,.79)*visibility*cloudShade*daylight());
   c*=.81+.19*visibility;
   if(V.y<83.){
    vec3 hillside=c;
    float width=9.+2.8*sin(a.y*.032)+6.*smoothstep(.36,.71,g);
    float river=abs(a.x-488.-98.*sin(.005*a.y)-41.*sin(.012*a.y)+6.*sin(a.y*.053)+9.*(g-.5));
    float grove=fb(a*.143);
    // Variable seed positions and a second-nearest boundary give each parcel
    // a different aspect, furrow direction and uncultivated margin.
    vec2 tile=mat2(.93,.37,-.37,.93)*a/vec2(33.,53.);
    tile+=vec2(g,fb(a*.006+7.))*1.68+.21*crags;
    vec2 cell=floor(tile),local=fract(tile),id=cell;
    float first=8.,second=8.;
    for(int y=-1;y<=1;y++)for(int x=-1;x<=1;x++){
      vec2 offset=vec2(float(x),float(y));
      vec2 site=offset+.13+.74*vec2(hash(cell+offset),hash(cell+offset+13.2));
      float d2=dot(site-local,site-local);
      if(d2<first){second=first;first=d2;id=cell+offset;}
      else second=min(second,d2);
    }
    float margin=sqrt(second)-sqrt(first);
    float tint=texelFetch(grain,ivec2(id+256.) & ivec2(255),0).r;
    float row=dot(a,normalize(vec2(hash(id+4.)-.5,.54)))*1.32;
    float rows=sin(row)*(1.-smoothstep(.6,3.,fwidth(row)));
    vec3 crop=mix(vec3(.226,.295,.127),vec3(.666,.516,.264),smoothstep(.05,.94,tint));
    crop*=.94+.19*grove+.19*(crags-.5)+.035*rows;
    vec3 steppe=mix(vec3(.287,.282,.148),vec3(.725,.563,.344),smoothstep(.23,.77,g+.36*(grove-.5)));
    if(season==0){
      crop=mix(vec3(.134,.34,.087),vec3(.524,.676,.217),tint);
      steppe*=vec3(.74,1.23,.77);
    }
    if(season==2){crop*=vec3(1.2,.92,.72);steppe*=vec3(1.08,.87,.74);}
    float farm=.89*(1.-smoothstep(.013,.102,slope))*(1.-smoothstep(10.,29.,V.y));
    farm*=smoothstep(.27,.54,fb(a*.0056+13.)+.21*tint);
    c=mix(steppe,crop,farm*smoothstep(.006,.065,margin));
    float hedge=(1.-smoothstep(.01,.102,margin))*smoothstep(.34,.62,grove);
    c=mix(c,vec3(.138,.197,.081),hedge*farm*.75);
    float wash=abs(fb(a*.005+g*.45)-.49);
    c=mix(c,vec3(.727,.594,.398),.49*(1.-smoothstep(.001,.013,wash)));
    c=mix(c,vec3(.126,.214,.082)+.21*(grove-.4),1.-smoothstep(width+3.,width+10.+g*29.,river));
    vec3 water=mix(vec3(.083,.237,.268),vec3(.267,.489,.451),smoothstep(.12,1.,river/width));
    float shore=river-width+(grove-.5)*5.;
    c=mix(c,vec3(.71,.573,.349),.64*(1.-smoothstep(.1,3.5,abs(shore))));
    c=mix(water+.19*(g-.5)+.1*(grove-.5),c,smoothstep(-1.,1.,shore));
    if(whiteRock){
      float basin=length(vec2((a.x+424.+g*73.)*.006,sin(a.y*.0027+.98)*1.08));
      float salt=fb(a*.016+g*1.7);
      float draw=abs(a.y*.009+sin(a.x*.006)+.55*sin(a.x*.015)+g*.82);
      c=mix(vec3(.49,.375,.202),vec3(.92,.806,.56),smoothstep(.24,.77,salt));
      c=mix(c,vec3(.92,.856,.693),1.-smoothstep(.016,.065,abs(sin(draw*1.4))));
      c+=.13*(fb(a*.1)-.5);
      c=mix(c,vec3(.93,.901,.806),1.-smoothstep(.85,1.28,basin));
      c=mix(c,vec3(.36,.689,.68),1.-smoothstep(.62,.72,basin+grove*.08));
      c*=.77+g*.30+grove*.16;
    }
    if(season==3){
      float blanket=whiteRock?smoothstep(.53,.73,c.r):smoothstep(-2.,6.,shore);
      c=mix(c,vec3(.84,.895,.957)*(.85+.24*grove),blanket*.84);
    }
    c*=(.54+.72*light*visibility+.34*(g-.46)+.26*(grove-.5))*cloudShade;
    // Aeolian dust and sparse scrub on the alluvial fans.
    float talus=smoothstep(17.,55.,V.y+11.*(grove-.5)+slope*136.);
    vec3 gravel=mix(vec3(.365,.284,.173),vec3(.779,.601,.408),grove);
    if(whiteRock)gravel+=vec3(.145,.158,.186);
    if(season==3)gravel=mix(gravel,vec3(.81,.865,.94),smoothstep(.45,.91,N.y));
    gravel*=shade+warmth*.88*light*visibility;
    c=mix(c,gravel,talus);
    c=mix(c,hillside,smoothstep(28.,81.,V.y+slope*64.));
   }
 }
 // Mist fills the low hollows. Use the existing moving cloud field
 // to break up the inversion layer, without a full-screen volume pass.
 if(V.x>10. && detail>.5 && (morning || season>=2)){
   float height=P.y-cameraPosition.y;
   float lift=24.*sin(seconds*.094)+44.*storm;
   float pockets=smoothstep(.28,.71,coverField);
   float veil=1.-smoothstep(-292.,-115.,height-lift+106.*(pockets-.5));
   float density=(morning?.39:.16)+(season>=2?.17*storm:0.);
   vec3 mist=morning?vec3(.94,.852,.757):vec3(.685,.755,.84);
   c=mix(c,mist,veil*(.36+.64*pockets)*density*smoothstep(80.,280.,dist));
 }
 #if defined(USE_SHADOWMAP) && NUM_DIR_LIGHT_SHADOWS > 0
 if(dist<24.){
   DirectionalLightShadow st=directionalLightShadows[0];
   vec4 sc=vDirectionalShadowCoord[0];
   vec2 edge=abs(sc.xy/sc.w-.5);
   float footprint=1.-smoothstep(.425,.495,max(edge.x,edge.y));
   float lit=getShadow(directionalShadowMap[0],st.shadowMapSize,st.shadowIntensity,st.shadowBias,st.shadowRadius,sc);
   vec3 shade=mix(vec3(.42,.49,.61),vec3(.48,.43,.52),sunset?.65:0.);
   c*=mix(vec3(1.),shade,(1.-lit)*footprint*(.35+.65*beam));
 }
 #else
 if(!night && dist<8.){
   c*=1.-.38*(1.-riderShadow(P))*(.35+.65*beam);
 }
 #endif
 if(season==2)c*=mix(vec3(1.),vec3(.69,.78,.88),storm);
 // Inner walls see progressively less sky below the rim.
 float shelter=abs(V.x)<10.?smoothstep(3.,8.,abs(V.x)):0.;
 if(shelter>0.){
   vec3 skyBounce=albedo*vec3(.155,.215,.315)+vec3(.042,.055,.079);
   c=mix(c,c*.12+skyBounce,shelter);
 }
 if(night){
   float silver=pow(max(dot(N,sun),0.),1.6);
   float sheen=pow(max(dot(reflect(normalize(P-cameraPosition),N),sun),0.),12.);
   vec3 moon=c*vec3(.204,.322,.485)+vec3(.018,.034,.059);
   moon+=vec3(.49,.71,1.)*(silver*(.077+.128*c.g)+.092*sheen);
   moon+=vec3(.046,.071,.117)*smoothstep(180.,950.,dist)*max(N.y,0.);
   moon*=1.-.82*shelter;
   if(abs(V.x)<10. && dist<46.){
     vec3 ray=P-lampOrigin;
     vec3 aim=normalize(lampAim-lampOrigin);
     vec3 right=normalize(cross(aim,vec3(0.,1.,0.)));
     vec3 up=cross(right,aim);
     float reach=dot(ray,aim);
     vec2 uv=vec2(dot(ray,right),dot(ray,up))/max(.1,reach);
     float focus=exp(-dot(uv*vec2(5.,7.),uv*vec2(5.,7.)));
     vec2 spill=uv+vec2(0.,.145);
     float wide=exp(-dot(spill*vec2(1.94,2.65),spill*vec2(1.94,2.65)));
     float lampBeam=(1.72*focus+.84*wide)*smoothstep(.04,.64,reach)
       *(1.-smoothstep(.49,.72,length(uv)))/(1.+.006*reach*reach);
     float lit=1.;
     #if defined(USE_SHADOWMAP) && NUM_SPOT_LIGHT_SHADOWS > 0
       SpotLightShadow st=spotLightShadows[0];
       lit=getShadow(spotShadowMap[0],st.shadowMapSize,st.shadowIntensity,st.shadowBias,st.shadowRadius,vSpotLightCoord[0]);
     #endif
     float incidence=max(0.,dot(N,-normalize(ray)));
     float energy=lampBeam*mix(.13,1.,lit)*(.29+1.33*sqrt(incidence));
     moon+=albedo*vec3(1.,.989,.957)*energy/(1.+.76*energy);
   }else if(V.x>=12. && V.y<24. && !whiteRock){
     float village=smoothstep(.63,.8,fb(basinXZ*.014))*smoothstep(.81,.98,n(basinXZ*.24));
     moon+=vec3(1.,.64,.23)*village;
   }
   gl_FragColor=vec4(mix(moon,vec3(.178,.252,.369),1.-exp(-dist*(.00065+.00036*storm)))+.46*flash,1.);
   return;
 }
 float fog=1.-exp(-(.00029+(season>=2?.00052*storm:0.))*dist-.000000083*dist*dist);
 vec3 ray=normalize(P-cameraPosition);
 vec3 air=sunset?vec3(.67,.426,.399):vec3(.42,.552,.728);
 float forward=pow(max(dot(ray,sun),0.),5.)*beam;
 air=mix(air,warmth,.39*forward);
 fog+=.12*forward*(1.-fog)*smoothstep(55.,850.,dist);
 if(morning)fog+=.42*(1.-fog)*smoothstep(90.,420.,dist)*(1.-smoothstep(-270.,-93.,P.y-cameraPosition.y));
 if(season==3)air=mix(air,vec3(.821,.868,.93),.58);
 if(season==2)air=mix(air,vec3(.371,.427,.508),.77*storm);
 // Blend the two air colours, then apply extinction just once.
 float farAir=smoothstep(700.,2900.,dist);
 vec3 nearColor=grade(mix(c,air,fog)+.4*flash);
 vec3 farColor=mix(grade(c+.4*flash),horizonLight(ray)+flash,fog);
 gl_FragColor=vec4(mix(nearColor,farColor,farAir),1.);
}`
function mesh(pos, uv, cols, mat) {
  const geo = new T.BufferGeometry(),
    idx = []
  for (let j = cols; j < pos.length / 3; j++)
    if (j % cols) idx.push(j - cols - 1, j - cols, j, j - cols - 1, j, j - 1)
  geo.setAttribute('position', new T.Float32BufferAttribute(pos, 3))
  geo.setAttribute('uv', new T.Float32BufferAttribute(uv, 2))
  geo.setIndex(idx)
  geo.computeVertexNormals()
  return new T.Mesh(geo, mat)
}
// One indexed draw for all crowns. A dark foot and narrow sunlit apex
// keep the trees readable even when they are only a few pixels tall.
function crowns(data, mat) {
  const positions = [],
    uv = [],
    indices = []
  for (let i = 0; i < data.length; i += 5) {
    const x = data[i],
      y = data[i + 1],
      z = data[i + 2],
      h = data[i + 3],
      tint = data[i + 4]
    const base = positions.length / 3,
      r = h * (0.24 + 0.24 * tint)
    positions.push(x, y - 1, z, x + r * 0.21, y + h, z)
    uv.push(20, 0, 20, 0.58 + 0.42 * tint)
    for (let j = 0; j < 5; j++) {
      const angle = j * Math.PI * 0.4 + 6 * tint,
        k = base + 2 + j,
        next = base + 2 + ((j + 1) % 5)
      positions.push(x + r * cos(angle), y + h * (0.38 + 0.12 * sin(angle)), z + r * sin(angle))
      uv.push(20, 0.13 + 0.49 * tint)
      indices.push(base, k, next, base + 1, next, k)
    }
  }
  const geo = new T.BufferGeometry()
  geo.setAttribute('position', new T.Float32BufferAttribute(positions, 3))
  geo.setAttribute('uv', new T.Float32BufferAttribute(uv, 2))
  geo.setIndex(indices)
  geo.computeVertexNormals()
  return new T.Mesh(geo, mat)
}
// Immutable noise fields live as long as the renderer, like the sediment map.
let fields
function terrainFields() {
  if (fields) return fields
  const rand = random(872)
  const noise = new T.DataTexture(
    Uint8Array.from({ length: 65536 }, () => rand() * 256),
    256,
    256,
    T.RedFormat,
  )
  noise.wrapS = noise.wrapT = T.RepeatWrapping
  noise.magFilter = T.LinearFilter
  noise.minFilter = T.LinearMipmapLinearFilter
  noise.generateMipmaps = true
  noise.needsUpdate = true
  const voxels = new Uint8Array(64 * 64 * 64),
    sample = random(615)
  for (let i = 0; i < voxels.length; i++) voxels[i] = sample() * 256
  const stone = new T.Data3DTexture(voxels, 64, 64, 64)
  stone.format = T.RedFormat
  stone.wrapS = stone.wrapT = stone.wrapR = T.RepeatWrapping
  stone.magFilter = T.LinearFilter
  stone.minFilter = T.LinearMipmapLinearFilter
  stone.generateMipmaps = true
  stone.needsUpdate = true
  fields = { noise, stone }
  return fields
}

export function landscape(scene, t, season, period, lamp) {
  const { noise, stone } = terrainFields()
  const late = period === 2,
    morning = period === 0,
    night = period === 3,
    cool = [1, 4, 5, 6, 8, 9, 11].includes(t.i)
  const sun = new T.Vector3(
    ...(night
      ? [0.43, 0.39, -1]
      : morning
        ? [0.78, 0.33, -0.69]
        : late
          ? [-0.69, 0.46, 0.76]
          : cool
            ? [-0.52, 0.82, 0.78]
            : [0.34, 0.62, 1.12]),
  ).normalize()
  const profile = biome(t.i)
  const printsMap = new T.DataTexture(
    new Float32Array(printCount * 8),
    printCount,
    2,
    T.RGBAFormat,
    T.FloatType,
  )
  printsMap.needsUpdate = true
  let lastMarks, revision
  const uniforms = {
    printsMap: { value: printsMap },
    frontPatch: { value: new T.Vector3(0, 0, -1) },
    rearPatch: { value: new T.Vector3(0, 0, -1) },
    grain: { value: noise },
    finishAt: { value: Number.isFinite(t.end) ? t.end : -1000 },
    season: { value: season },
    region: { value: t.i },
    bedAxis: { value: new T.Vector3(profile.dx,1,profile.dz).divideScalar(profile.spacing) },
    stoneHue: { value: new T.Color(profile.stone).convertLinearToSRGB() },
    crossings: { value: new T.Vector2(t.first, t.period) },
    cape: { value: t.i === 2 },
    morning: { value: morning },
    night: { value: night },
    lampOrigin: { value: lamp?.position ?? new T.Vector3() },
    lampAim: { value: lamp?.target.position ?? new T.Vector3() },
    soil: { value: sediment() },
    screeMap: { value: scree() },
    flash: { value: 0 },
    storm: { value: 0 },
    rainRate: { value: 0 },
    printTime: { value: 0 },
    wetness: { value: 0 },
    pools: { value: 0 },
    moisture: { value: 0 },
    snowpack: { value: 0 },
    gust: { value: 0 },
    seconds: { value: 0 },
    rainClock: { value: 0 },
    detail: { value: 2 },
    stone: { value: stone },
    sun: { value: sun },
    beam: { value: 1 },
    sunset: { value: late },
    crankPhase: { value: 0 },
    brakePitch: { value: 0 },
    riderAxis: { value: new T.Vector3() },
    riderPos: { value: new T.Vector3() },
    whiteRock: { value: cool },
    haze: {
      value: new T.Vector3(
        ...(morning
          ? [1, 0.84, 0.69]
          : late
            ? [1, 0.759, 0.594]
            : cool
              ? [0.86, 0.906, 0.95]
              : [0.81, 0.884, 0.95]),
      ),
    },
    warmth: {
      value: new T.Vector3(
        ...(morning
          ? [1.09, 0.91, 0.77]
          : late
            ? [1.13, 0.81, 0.64]
            : cool
              ? [0.96, 0.98, 1.09]
              : [1, 0.98, 0.945]),
      ),
    },
  }
  const mat = new T.ShaderMaterial({
    lights: true,
    uniforms: { ...T.UniformsUtils.clone(T.UniformsLib.lights), ...uniforms },
    vertexShader:
      `attribute float lineBias;
       varying float ridingLine;
       #include <shadowmap_pars_vertex>
       ` +
      vertexShader
        .replace('V=uv;', 'V=uv;ridingLine=lineBias;')
        .replace(
          'P=(modelMatrix*vec4(position,1.)).xyz;',
          `P=(modelMatrix*vec4(position,1.)).xyz;
       if (abs(V.x)<10.) {
         float endSlope=max(0.,cameraPosition.z-P.z-115.);
         // A wide lens can see the trailing edge of the active ridge during a fall.
         float behind=max(0.,P.z-cameraPosition.z-110.);
         P.y-=.006*endSlope*endSlope+.0046*behind*behind;
       }`,
        )
        .replace(
          'gl_Position=',
          `
 #if defined(USE_SHADOWMAP) && NUM_DIR_LIGHT_SHADOWS > 0
 vDirectionalShadowCoord[0]=directionalShadowMatrix[0]*vec4(P+vec3(0.,.005,0.),1.);
 #endif
 #if NUM_SPOT_LIGHT_COORDS > 0
 vSpotLightCoord[0]=spotLightMatrix[0]*vec4(P+normal*.008,1.);
 #endif
 gl_Position=`,
        ),
    fragmentShader: ground,
    side: T.DoubleSide,
    shadowSide: T.BackSide,
  })
  // Distant terrain shares this shader but has no bike tracks.
  mat.defaultAttributeValues.lineBias = [0]
  const dome = new T.Mesh(
    new T.SphereGeometry(t.i >= 4 ? 24000 : 4400, 56, 30),
    new T.ShaderMaterial({
      uniforms,
      vertexShader,
      fragmentShader: sky,
      side: T.BackSide,
      depthWrite: false,
    }),
  )
  // Shade clouds only in pixels left uncovered by opaque terrain.
  dome.renderOrder = 10
  scene.add(dome)
  // Valley and three overlapping mountain ranges travel vertically with the descent.
  const valley = new T.Group()
  valley.renderOrder = 3
  scene.add(valley)
  const coast = t.i > 4 ? ranges(scene, t, uniforms) : t.i === 4 ? babadag(scene, t, uniforms) : null
  let lod = -1
  function terrain(quality) {
    if (coast) return coast(quality)
    if (lod === quality) return
    lod = quality
    for (const m of valley.children) m.geometry.dispose()
    valley.clear()
    const { p, uv, cols, trees } = basin(quality, t.i, t.end)
    const terrainMesh = mesh(p, uv, cols, mat)
    const n = terrainMesh.geometry.attributes.normal
    for (let k = 0; k < cols; k++) {
      const last = n.count - cols + k
      n.setXYZ(last, n.getX(k), n.getY(k), n.getZ(k))
    }
    valley.add(terrainMesh)
    if (quality) bakeSun(valley.children, sun)
    if (trees.length) valley.add(crowns(trees, mat))
  }
  const updateRidge = ridge(scene, t, mat, shadowShape)
  function update(s, quality, rider) {
    terrain(quality)
    const marks = rider.marks
    if (lastMarks !== marks || revision !== marks?.revision) {
      if (marks) printsMap.image.data.set(marks.data)
      else printsMap.image.data.fill(0)
      printsMap.needsUpdate = true
      lastMarks = marks
      revision = marks?.revision
    }
    uniforms.flash.value =
      season === 2 ? 0.22 * Math.exp(-Math.max(0, rider.time + rider.fall - rider.lightning) * 5) : 0
    uniforms.printTime.value = printClock(rider)
    uniforms.rainRate.value = season===2 ? precipitation(rider,season) : 0
    uniforms.wetness.value = rider.filmWater ?? rider.wet
    uniforms.pools.value = rider.pools ?? rider.wet
    uniforms.moisture.value = rider.moisture ?? rider.wet
    // The cloud bank clears more slowly than the last falling drops.
    uniforms.storm.value = season===2 ? .78*uniforms.rainRate.value + .22*uniforms.moisture.value : rider.intensity
    uniforms.snowpack.value = rider.snowpack ?? .52
    uniforms.gust.value = windSpeed(rider,season)/3
    uniforms.seconds.value = rider.time + rider.fall
    uniforms.rainClock.value = uniforms.seconds.value + (rider.rainDelay || 0)
    uniforms.beam.value = night ? 1 : sunlight(stone.image.data, sun, season, uniforms.storm.value, uniforms.seconds.value, quality)
    uniforms.detail.value = quality
    uniforms.brakePitch.value = rider.pitch
    uniforms.crankPhase.value = rider.crank
    uniforms.riderAxis.value.set(cos(rider.heading), sin(rider.heading), sin(rider.lean))
    uniforms.riderPos.value.set(rider.x, (rider.air?.y ?? t.y(s) + rider.ground) - (rider.fall ? 40 : 0), -s)
    dome.position.set(0, t.y(s), -s)
    if (!Number.isFinite(t.end)) valley.position.set(0, -s * 0.087, -s)
    return updateRidge(s, quality)
  }
  function patch(points, r) {
    for (let i = 0; i < 2; i++) {
      const tip = i ? uniforms.rearPatch.value : uniforms.frontPatch.value
      if (!points || !groundContact(r,i,t,points[i].y))
        tip.z = -1
      else tip.set(points[i].x, points[i].y, scuff(r, i))
    }
  }
  return { sun, beam: uniforms.beam, update, printsMap, patch }
}
