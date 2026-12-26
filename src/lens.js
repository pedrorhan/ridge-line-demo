import * as T from 'three'

// Map the direction of each vertex straight to the sensor. The original
// perspective matrix supplies view coordinates and conservative frustum bounds.
// The light's orthographic depth pass never passes through this projection.
const project = `
uniform vec4 sensor;
uniform vec2 framing;
void projectLens(inout vec4 clip) {
  vec2 xy=clip.xy/vec2(projectionMatrix[0][0],projectionMatrix[1][1]);
  float z=clip.w;
  float r=max(length(xy),.000001);
  // Equidistant, stereographic and rectilinear radial laws respectively.
  if(sensor.z<.5) {
    clip.xy=xy*sensor.xy;
  } else {
    // Radial depth lets shared vertices interpolate consistently at wide angles.
    float depth=length(vec2(r,z));
    float radius=sensor.z>1.5 ? atan(r,z) : 2.*r/max(depth+z,.000001);
    vec2 p=xy*(radius/r)*sensor.xy;
    if(framing.x>0.){
      // Keep the diagonal rays fixed. Recover sky above the steeper view
      // and bow the shoulders without widening the centre of the tyre.
      float across=1.-smoothstep(.42,.96,abs(p.x));
      p.y*=1.-framing.y*smoothstep(-.4,.82,p.y)*across;
      float arc=1.-smoothstep(.0,.69,abs(p.y-.055));
      p.x*=1.+framing.x*arc*across*smoothstep(.02,.20,abs(p.x));
    }
    clip.xy=p*depth;
    clip.z=-projectionMatrix[2][2]*depth+projectionMatrix[3][2];
    clip.w=depth;
    if(z<-.045*depth) clip.z=-depth+z;
  }
  clip.y+=sensor.w*clip.w;
}
`
export function lens() {
  const framing = { value: new T.Vector2() }
  const sensor = { value: new T.Vector4() }
  const wired = new WeakSet()
  function bind(scene) {
    scene.traverse((o) => {
      const m = o.material
      if (!m || wired.has(m)) return
      wired.add(m)
      const original = m.onBeforeCompile,
        key = m.customProgramCacheKey()
      m.customProgramCacheKey = () => key + '-action'
      m.onBeforeCompile = function (shader, renderer) {
        original.call(this, shader, renderer)
        shader.uniforms.framing = framing
        shader.uniforms.sensor = sensor
        shader.vertexShader =
          project +
          shader.vertexShader.replace(/void\s+main\s*\(\s*(void)?\s*\)/, 'void drawVertex()') +
          '\nvoid main(){drawVertex();projectLens(gl_Position);}\n'
      }
    })
  }
  function set(camera, cockpit, aspect, angle) {
    const mode = angle === -10 ? 0 : angle === -5 ? 1 : 2
    const diagonal = Math.hypot(1, aspect)
    const radius =
      mode === 2
        ? (82.5 * Math.PI) / 180
        : mode === 1
          ? 2 * Math.tan((136 * Math.PI) / 720)
          : Math.tan((112 * Math.PI) / 360)
    const scale = diagonal / radius
    const wide = mode === 2 ? T.MathUtils.smoothstep(aspect, 0.75, 1.6) : 0
    const coverage = wide * T.MathUtils.clamp(0.215 + 0.235 * (aspect - 1.68), 0.08, 0.41)
    framing.value.set(0.195 * wide, coverage)
    sensor.value.set(scale / aspect, scale, mode, mode === 2 ? -0.105 : 0)
    // Identical optics, a fresh depth pass for the near rig and distant terrain.
    if (camera.aspect !== aspect || camera.fov !== 176) {
      camera.aspect = cockpit.aspect = aspect
      camera.fov = cockpit.fov = 176
      camera.updateProjectionMatrix()
      cockpit.updateProjectionMatrix()
    }
    return mode
  }
  function cinema(camera, aspect, fov) {
    if (camera.aspect !== aspect || camera.fov !== fov) {
      camera.aspect = aspect
      camera.fov = fov
      camera.updateProjectionMatrix()
    }
    const f = 1 / Math.tan((fov * Math.PI) / 360)
    framing.value.set(0, 0)
    sensor.value.set(f / aspect, f, 0, 0)
  }
  return { bind, set, cinema }
}
