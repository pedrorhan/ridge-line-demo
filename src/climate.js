// Display-space horizon shared by the sky and both geographic terrain shaders.
// Continue open water below the horizon, beyond the finite Ölüdeniz grid.
export const horizon = /* glsl */ `
vec3 horizonLight(vec3 ray){
  vec3 air=haze;
  if(season==2)air=mix(air,vec3(.47,.545,.637),.24+.62*storm);
  if(season==3)air=mix(air,vec3(.805,.865,.944),.16+.31*storm);
  if(night)air=vec3(.122,.181,.279);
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
