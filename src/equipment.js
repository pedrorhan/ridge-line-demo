import * as T from 'three'
import { random } from './trail.js'

// Packed roughness and height swatches in local UVs. Mipmaps filter the
// weave and knurl as the bar rolls away from the camera.
export function finish(material, kind) {
  const rng = random(515),
    size = 256,
    data = new Uint8Array(size * size * 4)
  const twill = kind === 'finger' || kind === 'cuff' || kind === 'cloth' || kind === 'glove',
    rubber = kind === 'grip' || kind === 'tyre',
    alloy = kind === 'brushed'
  const tau = Math.PI * 2
  for (let j = 0; j < size; j++) {
    const streak = rng() - 0.5
    for (let i = 0; i < size; i++) {
      const u = i / size,
        v = j / size,
        k = (i + j * size) * 4
      const x = Math.sin(tau * (u + v) * 16),
        y = Math.sin(tau * (u - v) * 16)
      const weave = twill
        ? Math.cos(tau * (32 * u + 8 * v)) * Math.sin(tau * 40 * v)
        : rubber
          ? Math.min(x, y)
          : alloy
            ? streak
            : Math.sin(tau * (u + v) * 8) * Math.cos(tau * (u - v) * 8)
      const noise = rng() - 0.5
      const h = 132 + weave * 65 + noise * 66
      data[k] = h
      data[k + 1] = 200 + weave * 27 + noise * 51
      data[k + 2] = 128 + noise * 118 + weave * (twill ? 38 : 19)
      data[k + 3] = 255
    }
  }
  const map = new T.DataTexture(data, size, size)
  map.wrapS = map.wrapT = T.RepeatWrapping
  map.generateMipmaps = true
  map.magFilter = T.LinearFilter
  map.minFilter = T.LinearMipmapLinearFilter
  map.repeat.set(twill ? 3 : 2, twill ? 2 : 1)
  map.needsUpdate = true
  material.bumpMap = material.roughnessMap = map
  material.bumpScale = twill ? 0.0018 : rubber ? 0.0026 : 0.00062
  material.customProgramCacheKey = () => kind
  material.userData.mud = {value:0}
  material.onBeforeCompile = (shader) => {
    shader.uniforms.mudLoad = material.userData.mud
    shader.vertexShader =
      'varying vec3 item;\n' +
      shader.vertexShader.replace('#include <begin_vertex>', `
        #include <begin_vertex>
        item=position;
        #ifdef USE_INSTANCING
          item=(instanceMatrix*vec4(position,1.)).xyz;
        #endif
      `)
    shader.fragmentShader =
      'uniform float mudLoad; varying vec3 item;\n' +
      shader.fragmentShader.replace(
        '#include <color_fragment>',
        `
    #include <color_fragment>
    float fleck=texture2D(roughnessMap,vRoughnessMapUv*.58).b;
    float dust=smoothstep(.51,.87,fleck)*(.5+.5*sin(43.*item.x+56.*item.z+9.*sin(item.y*15.)));
    diffuseColor.rgb*=.71+.5*fleck;
    ${
      twill
        ? `
      vec2 uvCloth=vRoughnessMapUv;
      float fold=sin(41.*uvCloth.y+3.*sin(12.*uvCloth.x)+2.*sin(uvCloth.y*17.));
      diffuseColor.rgb*=1.-.21*pow(abs(fold),8.)+.08*fold;
    `
        : ''
    }
    
    diffuseColor.rgb=mix(diffuseColor.rgb,vec3(.115,.052,.019),smoothstep(.83-.59*mudLoad,.97-.59*mudLoad,dust)*mudLoad);
    diffuseColor.rgb+=vec3(.041,.032,.021)*dust;
    ${
      kind === 'tape'
        ? `
       float wrapPhase=fract(vRoughnessMapUv.x*12. + vRoughnessMapUv.y*.5);
       float lip=smoothstep(.0,.075,wrapPhase)*(1.-smoothstep(.91,1.,wrapPhase));
       vec2 holes=fract(vRoughnessMapUv*vec2(60.,12.))-.5;
       diffuseColor.rgb*=(.49+.57*lip)*(1.-.39*(1.-smoothstep(.085,.16,length(holes))));
      `
        : kind === 'tyre'
        ? `
       // Wheel-local coordinates keep the deposits on the rotating tread.
       vec3 tyrePoint=item/max(.01,length(item.yz));
       vec2 grainUV=vec2(tyrePoint.x+.31*tyrePoint.y,tyrePoint.z-.63*tyrePoint.y);
       float grains=texture2D(roughnessMap,grainUV*.65).b;
       float clumps=.5+.25*sin(41.*tyrePoint.z+23.*tyrePoint.y+31.*tyrePoint.x)
                       +.25*sin(77.*tyrePoint.x+57.*tyrePoint.y-31.*tyrePoint.z);
       float crust=clamp(.57*clumps+.43*grains,0.,1.);
       float shoulder=1.-.58*smoothstep(.045,.106,abs(tyrePoint.x));
       float deposits=smoothstep(.81-.65*mudLoad,.96-.65*mudLoad,crust);
       float coating=shoulder*min(.98,mudLoad*(.56+1.04*deposits));
       vec3 earth=mix(vec3(.30,.165,.075),vec3(.092,.036,.011),smoothstep(.45,.94,mudLoad));
       diffuseColor.rgb=mix(diffuseColor.rgb,earth*(.55+.76*grains),coating);
      `
        : kind === 'finger'
        ? `
       float lengthwise=vRoughnessMapUv.x/3.;
       float panelEdge=abs(lengthwise-.43);
       float joint=min(abs(lengthwise-.30),abs(lengthwise-.58));
       diffuseColor.rgb*=.55+.58*smoothstep(.003,.024,joint);
       diffuseColor.rgb+=vec3(.075,.057,.035)*(1.-smoothstep(.112,.133,panelEdge));
       diffuseColor.rgb+=vec3(.14,.12,.08)*step(.45,fract(vRoughnessMapUv.y*11.))*(1.-smoothstep(.002,.011,abs(lengthwise-.685)));
      `
        : kind === 'cuff'
          ? `
       float band=vRoughnessMapUv.y*.5;
       float stripe=1.-smoothstep(.012,.019,abs(band-.56));
       float binding=1.-smoothstep(.034,.044,abs(band-.31));
       diffuseColor.rgb=mix(diffuseColor.rgb,vec3(.085,.071,.053),binding);
       diffuseColor.rgb=mix(diffuseColor.rgb,vec3(.62,.51,.35),stripe);
       diffuseColor.rgb*=.9+.1*cos(320.*vRoughnessMapUv.x);
    `
        : kind === 'glove'
          ? `
     vec2 panel=vRoughnessMapUv/vec2(3.,2.);
     float across=abs(panel.x-.75);
     float seam=panel.y-.56+.39*across+.055*cos(across*23.);
     float pad=smoothstep(-.018,.003,seam)*(1.-smoothstep(.16,.21,across));
     diffuseColor.rgb*=1.-.43*pad;
     float thread=(1.-smoothstep(.002,.011,abs(seam+.028)))*step(.32,fract(panel.x*51.));
     diffuseColor.rgb+=vec3(.28,.235,.164)*thread;
     float badge=max(across-.054,abs(panel.y-.334)-.078);
     diffuseColor.rgb*=.32+.68*smoothstep(-.004,.004,badge);
     float accent=abs(panel.y-.34+1.15*across);
     diffuseColor.rgb+=vec3(.7,.42,.139)*(1.-smoothstep(.009,.017,accent))*(1.-step(.048,across));
    `
          : ''
    }
  `,
      )
  }
  return material
}

// Ring cross-sections run down the forearm to the metacarpals. The outside
// seam stays on the back of the hand as its section flattens around the grip.
export function garment(side, rings, folds = 0, forward = false) {
  const pos = [],
    uv = [],
    idx = [],
    steps = 32
  const curve = new T.CatmullRomCurve3(rings.map(([x, y, z]) => new T.Vector3(side * x, y, z)))
  const segments = (rings.length - 1) * 5
  for (let i = 0; i <= segments; i++) {
    const t = i / segments,
      p = curve.getPoint(t)
    const n = Math.min(Math.floor(i / 5), rings.length - 2)
    const dim = (k) => T.MathUtils.lerp(rings[n][k], rings[n + 1][k], i / 5 - n)
    const dir = curve.getTangent(t)
    const xAxis = forward
      ? new T.Vector3(1,0,0).addScaledVector(dir,-dir.x).normalize()
      : new T.Vector3(dir.y, -dir.x, 0).normalize()
    const yAxis = new T.Vector3().crossVectors(dir, xAxis)
    for (let j = 0; j <= steps; j++) {
      const a = (j * Math.PI * 2) / steps
      const ripple =
        folds *
        (0.023 * Math.sin(5 * a + 13 * t) +
          0.046 * Math.sin(58 * t + 3 * Math.cos(3 * a) + 0.6 * Math.sin(19 * t)) +
          0.017 * Math.cos(118 * t + 5 * Math.sin(2 * a)))
      const q = p
        .clone()
        .addScaledVector(xAxis, dim(3) * Math.cos(a) * (1 + ripple))
        .addScaledVector(yAxis, dim(4) * Math.sin(a) * (1 + ripple))
      pos.push(...q.toArray())
      uv.push(j / steps, t)
      const k = i * (steps + 1) + j
      if (i && j) idx.push(k - steps - 2, k - steps - 1, k, k - steps - 2, k, k - 1)
    }
  }
  const geo = new T.BufferGeometry()
  geo.setAttribute('position', new T.Float32BufferAttribute(pos, 3))
  geo.setAttribute('uv', new T.Float32BufferAttribute(uv, 2))
  geo.setIndex(idx)
  geo.computeVertexNormals()
  const normals = geo.attributes.normal,
    a = new T.Vector3(),
    b = new T.Vector3()
  for (let i = 0; i <= segments; i++) {
    const k = i * (steps + 1)
    a.fromBufferAttribute(normals, k)
      .add(b.fromBufferAttribute(normals, k + steps))
      .normalize()
    normals.setXYZ(k, a.x, a.y, a.z)
    normals.setXYZ(k + steps, a.x, a.y, a.z)
  }
  return geo
}
