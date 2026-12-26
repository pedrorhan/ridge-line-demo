// Display-space horizon shared by the sky and both geographic terrain shaders.
// Continue open water below the horizon, beyond the finite Ölüdeniz grid.
export const horizon = /* glsl */ `
uniform float beam;
float daylight(){return .58+.42*beam;}
vec3 horizonLight(vec3 ray){
  vec3 air=haze;
  if(season==2)air=mix(air,vec3(.47,.545,.637),.24+.62*storm);
  if(season==3)air=mix(air,vec3(.805,.865,.944),.16+.31*storm);
  if(night)air=vec3(.122,.181,.279);
  else {
    float forward=pow(max(0.,dot(ray,sun)),5.);
    vec3 sunHaze=(morning||sunset)?vec3(1.,.81,.61):vec3(1.,.962,.86);
    air=mix(air*vec3(.94,.973,1.),sunHaze,.56*forward*beam);
  }
  if(region==4){
    vec3 deep=vec3(.047,.26,.44);
    if(morning||sunset)deep=mix(deep,vec3(.49,.351,.328),.43);
    if(night)deep=vec3(.013,.045,.084);
    air=mix(air,deep,smoothstep(.022,.205,-ray.y)*(.64-.19*storm));
  }
  return air;
}
`

// Snow catches on ledges and in hollows. Keep the accumulation pattern
// anchored in world space, independent of the camera and weather animation.
export const slopes = /* glsl */ `
// Inclined seams break up broad DEM faces without moving the surveyed peaks.
uniform vec3 bedAxis,stoneHue;
vec3 escarpment(vec3 p,vec3 n,vec3 rock,float mass,float grainValue){
  float plane=dot(p,bedAxis)*.047+mass*1.46+grainValue*.38;
  float edge=abs(fract(plane)-.5);
  float seam=(1.-smoothstep(.015,.13,edge))*(1.-smoothstep(.12,.65,fwidth(plane)));
  float steep=smoothstep(.08,.43,1.-n.y);
  rock=mix(rock,stoneHue*(.68+.53*mass),steep*(region==10?.06:.21));
  return rock*(1.+steep*(.29*(mass-.5)+.22*(grainValue-.5)-.26*seam));
}
vec3 seasonalSlope(vec3 base,vec3 up,float h,float line,float broad,float grainValue){
  float mosaic=.64*broad+.36*grainValue;
  if(season==0){
    base*=mix(vec3(.83,1.16,.81),vec3(1.),smoothstep(.15,.49,1.-up.y));
  }else if(season==2){
    base*=mix(vec3(1.12,.91,.70),vec3(.87,.86,.84),mosaic);
    base*=1.-.18*storm;
  }
  if(season==3 || (region!=8 && region!=10 && region!=4)){
    float level=h+370.*(mosaic-.5)+74.*up.z;
    float deposit=smoothstep(line-175.,line+165.,level)
                  *smoothstep(.29,.83,up.y+.39*(grainValue-.5));
    vec3 snow=vec3(.866,.918,.99)*(.86+.24*grainValue);
    base=mix(base,snow,deposit);
  }
  return base;
}
`
