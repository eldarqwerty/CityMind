import * as THREE from "three";
import { GLTFLoader } from "three/examples/jsm/loaders/GLTFLoader.js";
import { CYCLE } from "./network";
import { SNOW, uniforms } from "../materials";
import { NOISE, noiseTexture } from "../nature/noise";

export type StreetModels = Record<string, THREE.BufferGeometry>;
let loading: Promise<StreetModels> | null = null;
/** Models made by assets/blender/street.py, shops.py, animals.py and fun.py. They are read once and stay for the life of the page. */
export function streetModels(): Promise<StreetModels> {
  const loader = new GLTFLoader();
  // Without the other files there are simply no shops, no animals and no fun fair
  return (loading ??= Promise.all([loader.loadAsync("/models/street.glb"), ...["shops", "animals", "fun"].map((k) => loader.loadAsync(`/models/${k}.glb`).catch(() => null))]).then((files) => {
    const out: StreetModels = {};
    for (const file of files) file?.scene.traverse((o) => { if (o instanceof THREE.Mesh) { out[o.name] = o.geometry; (o.material as THREE.Material).dispose(); } });
    return out;
  }).catch((e) => { loading = null; throw e; }));
}

export const streetTime = { value: 0 };
/** What the two codes of the UV channel mean is written in assets/blender/street.py. */
/** gloss: roughness of a shiny surface. Matt ones use a simpler light model. snow: how much of it stays in winter, an expression of the shader. */
export function patched(key: string, gloss: number | null, vertex: { head: string; color: string; move?: string }, fragment: { head?: string; color?: string; glow: string; snow?: string }, own: Record<string, THREE.IUniform> = {}) {
  const m: THREE.Material = gloss === null ? new THREE.MeshLambertMaterial({ vertexColors: true }) : new THREE.MeshStandardMaterial({ vertexColors: true, roughness: gloss, metalness: 0.08 });
  m.customProgramCacheKey = () => "street-" + key;
  m.onBeforeCompile = (shader) => {
    Object.assign(shader.uniforms, { uNight: uniforms.uNight, uSky: uniforms.uSky, uStreet: streetTime, uSnow: uniforms.uSnow, ...(fragment.snow ? { uNoise: { value: noiseTexture() }, uDetail: uniforms.uDetail } : {}), ...own });
    const lies = fragment.snow ? `if (uSnow > 0.0 && vRise.y > 0.0) { pixel(vPlace.xz); float n = 0.5 * fbm(vPlace.xz * 1.3 + vPlace.y, 1.3) + 0.5 * vn(vPlace.xz * 17.0 + vPlace.y * 9.0, 17.0), l = snowOn(normalize(vRise).y, n) * (${fragment.snow}); diffuseColor.rgb = mix(diffuseColor.rgb, snowTone(n), l); gBare = 1.0 - l; }` : "";
    shader.vertexShader = shader.vertexShader
      .replace("#include <common>", "#include <common>\nattribute vec4 aState;\nvarying vec4 vState;\nvarying vec2 vCode;\nvarying vec3 vPlace, vRise;\n" + vertex.head)
      .replace("#include <color_vertex>", "vColor = vec4(1.0);\nvColor.rgb = color.rgb;\nvState = aState; vCode = uv;\n" + vertex.color)
      .replace("#include <begin_vertex>", "#include <begin_vertex>\n" + (vertex.move ?? "") + (fragment.snow ? "\nvPlace = (instanceMatrix * vec4(transformed, 1.0)).xyz; vRise = mat3(instanceMatrix) * normal;" : ""));
    shader.fragmentShader = shader.fragmentShader
      .replace("#include <common>", "#include <common>\nuniform float uNight, uStreet;\nuniform vec3 uSky;\nvarying vec4 vState;\nvarying vec2 vCode;\nvarying vec3 vPlace, vRise;\nfloat gBare = 1.0;\n" + (fragment.snow ? NOISE + SNOW : "") + (fragment.head ?? ""))
      .replace("#include <color_fragment>", "#include <color_fragment>\n" + (fragment.color ?? "") + lies)
      .replace("#include <emissivemap_fragment>", "#include <emissivemap_fragment>\n" + fragment.glow);
  };
  return m;
}

/** aState: 1 while braking, 1 with blue lights on, snow on a car that has stood for long. Code 0.05 marks the windows of boats. */
export const vehicleMaterial = () => patched("vehicle", 0.34,
  { head: "", color: "vColor.rgb *= mix(vec3(1.0), instanceColor, step(0.5, uv.x));" },
  {
    color: `{ float fres = pow(1.0 - abs(dot(normalize(vViewPosition), normalize(vNormal))), 3.0);
      float dark = 1.0 - smoothstep(0.02, 0.09, max(diffuseColor.r, max(diffuseColor.g, diffuseColor.b)));
      diffuseColor.rgb = mix(diffuseColor.rgb, uSky, fres * 0.4 + dark * 0.1 * step(vCode.x, 0.5)); }`,
    glow: `if (vCode.y > 0.07 && vCode.y < 0.25) totalEmissiveRadiance += diffuseColor.rgb * (0.15 + 4.5 * vState.y * step(0.5, fract(uStreet * 1.4 + step(0.15, vCode.y) * 0.5)));
    else if (vCode.y > 0.03 && vCode.y < 0.07) totalEmissiveRadiance += vec3(1.0, 0.72, 0.4) * uNight * 0.9;
    totalEmissiveRadiance += vCode.y > 0.75 ? diffuseColor.rgb * (0.1 + 5.0 * uNight) : vCode.y > 0.25 ? vec3(1.0, 0.03, 0.02) * (0.06 + 1.1 * uNight + 1.5 * vState.x) : vec3(0.0);`,
    snow: "vState.z",
  });

/** aState: phase of the step, strength of the swing, tone of the skin, height relative to 1.76 m. aPants is the second colour. */
export const personMaterial = () => patched("person", null,
  {
    head: `attribute vec3 aPants;
      vec3 hair(float tone) {
        float h = fract(tone * 7.13);
        return tone > 0.7 || h < 0.3 ? vec3(0.02, 0.014, 0.011) : h < 0.58 ? vec3(0.07, 0.036, 0.018) : h < 0.78 ? vec3(0.17, 0.08, 0.03) : h < 0.93 ? vec3(0.46, 0.29, 0.12) : vec3(0.28, 0.07, 0.02);
      }`,
    color: `vColor.rgb *= uv.x < 0.1 ? vec3(1.0) : uv.x < 0.3 ? hair(aState.z) : uv.x < 0.5 ? instanceColor : uv.x < 0.8 ? aPants : mix(vec3(0.78, 0.52, 0.37), vec3(0.42, 0.24, 0.15), aState.z);`,
    // A step of 2 means sitting: the thighs lie, the shins hang, the hands are in front
    move: `if (uv.y > 0.1 && uv.y < 0.6 && aState.y > 1.5) {
      float hip = 0.88 * aState.w, thigh = 0.42 * aState.w, drop = max(0.0, hip - transformed.y), z = transformed.z, shin = step(thigh, drop);
      transformed.y = mix(min(hip, transformed.y + drop) + z, hip - (drop - thigh), shin); transformed.z = min(drop, thigh) + z * shin;
    } else if (uv.y > 0.1) {
      float arm = step(0.6, uv.y), side = (abs(uv.y - 0.25) < 0.1 || abs(uv.y - 0.75) < 0.1) ? 1.0 : -1.0;
      float a = aState.y > 1.5 ? -0.8 : sin(aState.x) * side * aState.y * mix(0.5, 0.42, arm), pivot = mix(0.88, 1.4, arm) * aState.w;
      float y = transformed.y - pivot, z = transformed.z;
      transformed.y = pivot + y * cos(a) - z * sin(a); transformed.z = y * sin(a) + z * cos(a);
    }
    transformed.y += abs(cos(aState.x)) * 0.03 * aState.y * step(aState.y, 1.5);`,
  }, { glow: "totalEmissiveRadiance += diffuseColor.rgb * uNight * 0.1;" });

/** Detailed trees: moving crowns, leaves drawn by noise and small gaps at the outline. aState.x is the phase of the wind, 0 for bushes and stones. */
export const leafMaterial = () => patched("leaf", null,
  {
    head: "uniform float uStreet; varying vec3 vLeaf;", color: "vColor.rgb *= instanceColor; vLeaf = position;",
    move: "{ float sway = aState.x == 0.0 ? 0.0 : 0.0016 * transformed.y * transformed.y; transformed.x += sway * sin(uStreet * 1.1 + aState.x); transformed.z += sway * cos(uStreet * 0.8 + aState.x * 1.7); }",
  },
  {
    head: `varying vec3 vLeaf;
      float lh(vec3 p) { p = fract(p * vec3(0.1031, 0.1130, 0.0973)); p += dot(p, p.yzx + 33.33); return fract((p.x + p.y) * p.z); }`,
    color: `if (vCode.y > 0.5 && vState.x == 0.0) diffuseColor.rgb *= 1.25 + 0.75 * vLeaf.y; // thin blades let the light through
    if (vCode.y > 0.5 && vState.x != 0.0) {
      // Cells of about 20 cm are single bunches of leaves. They blur into the average tone when they get too small.
      vec3 q = vLeaf * 4.6, r = vLeaf * 10.5; float show = 1.0 - smoothstep(0.35, 1.1, length(fwidth(q)));
      float n = 0.6 * lh(floor(q + 0.35 * sin(q.yzx * 1.7)) + 91.0) + 0.4 * lh(floor(r + 0.3 * sin(r.zxy * 1.3)) + 37.0);
      diffuseColor.rgb *= mix(1.0, 0.62 + 0.76 * n, show);
      float edge = abs(dot(normalize(vViewPosition), normalize(vNormal)));
      if (edge < 0.42 && n < (0.42 - edge) * 1.9 * show) discard;
    }`,
    glow: "", snow: "vState.x == 0.0 ? 0.75 : vCode.y > 0.5 ? 0.85 : 0.0",
  });

/** Traffic lights (aState.y = 1, aState.x is the shift of the cycle) and street lamps. The same clock drives the cars. */
export const poleMaterial = () => patched("pole", null, { head: "", color: "" }, {
  glow: `if (vCode.y > 0.1) {
    if (vState.y < 0.5) totalEmissiveRadiance += vec3(1.0, 0.72, 0.4) * uNight * 3.0;
    else {
      float t = mod(uStreet + vState.x, ${CYCLE.toFixed(1)}), now = t < 5.8 ? 1.0 : t < 6.8 ? 0.6667 : 0.3333;
      float on = step(abs(vCode.y - now), 0.1);
      totalEmissiveRadiance += diffuseColor.rgb * on * 1.7; diffuseColor.rgb *= 0.25 + 0.75 * on;
    }
  }`,
});

/** Soft shadow under everything that moves and pools of light at night, both on one flat square. aState: shadow, light, 0 lamp or 1 headlights. */
export function groundMaterial() {
  return new THREE.ShaderMaterial({
    transparent: true, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -4,
    blending: THREE.CustomBlending, blendSrc: THREE.OneFactor, blendDst: THREE.OneMinusSrcAlphaFactor,
    uniforms: { uNight: uniforms.uNight },
    vertexShader: `attribute vec4 aState; varying vec4 vS; varying vec2 vP;
      void main(){ vS = aState; vP = position.xz; gl_Position = projectionMatrix * modelViewMatrix * instanceMatrix * vec4(position, 1.0); }`,
    fragmentShader: `uniform float uNight; varying vec4 vS; varying vec2 vP;
      void main(){
        float shadow = 0.0, light = 0.0;
        if (vS.z > 0.5) {
          // The car stands in the rear third, the beams open to the front
          vec2 q = vec2(vP.x * 2.0, (vP.y + 0.32) * 3.2);
          shadow = (1.0 - smoothstep(0.35, 1.0, length(max(abs(q) - vec2(0.12, 0.35), 0.0)) * 1.75));
          float z = (vP.y + 0.16) / 0.66, spread = 0.14 + 0.3 * z;
          light = step(0.0, z) * (1.0 - smoothstep(spread * 0.35, spread, abs(vP.x))) * (1.0 - z) * (1.0 - z) * smoothstep(0.0, 0.1, z);
        } else { float r = length(vP) * 2.0; shadow = 1.0 - smoothstep(0.1, 1.0, r); light = pow(max(0.0, 1.0 - r), 1.7); }
        vec3 c = mix(vec3(1.0, 0.62, 0.3), vec3(1.0, 0.88, 0.68), vS.z) * light * vS.y * uNight;
        gl_FragColor = vec4(c, shadow * vS.x);
      }`,
  });
}

/**
 * Head and tail lamps as points with a smallest size in pixels, so traffic at night is visible from any distance.
 * aLamp: direction the lamp looks (x, z), 1 for head or 0 for tail, brightness.
 */
export function beaconMaterial() {
  return new THREE.ShaderMaterial({
    transparent: true, depthWrite: false, blending: THREE.AdditiveBlending,
    uniforms: { uNight: uniforms.uNight, uScale: { value: 900 }, uDpr: { value: 1 } },
    vertexShader: `attribute vec4 aLamp; uniform float uNight, uScale, uDpr; varying vec3 vC;
      void main(){
        vec4 mv = modelViewMatrix * vec4(position, 1.0); float d = -mv.z;
        vec3 to = normalize(cameraPosition - position);
        // Bright from the front of the lamp, still visible from the side, dark from behind
        float facing = smoothstep(-0.35, 0.55, dot(normalize(vec3(aLamp.x, 0.35, aLamp.y)), to));
        float real = 0.17 * uScale / d;
        gl_PointSize = clamp(real, 6.5 * uDpr, 30.0 * uDpr);
        vC = (aLamp.z > 1.5 ? vec3(0.12, 0.3, 1.0) : mix(vec3(1.0, 0.07, 0.04), vec3(1.0, 0.9, 0.7), aLamp.z) * facing) * aLamp.w * uNight * smoothstep(3.0, 14.0, d) * (1.0 - 0.45 * smoothstep(60.0, 170.0, d));
        gl_Position = projectionMatrix * mv;
        gl_Position.z -= 0.0006 * gl_Position.w;
      }`,
    fragmentShader: `varying vec3 vC;
      void main(){ float r = length(gl_PointCoord - 0.5) * 2.0; float a = exp(-r * r * 7.0) * 2.4 + 0.5 * pow(max(0.0, 1.0 - r), 2.0); gl_FragColor = vec4(vC * a, 1.0); }`,
  });
}

/** Fun fair and New Year square: u 1 takes the tint, v 1 is a warm lamp, v 0.5 a coloured one that blinks. */
export const funMaterial = () => patched("fun", null, { head: "varying vec3 vSpot;", color: "vColor.rgb *= mix(vec3(1.0), instanceColor, step(0.5, uv.x)); vSpot = position;" }, {
  head: "varying vec3 vSpot;", snow: "vCode.y > 0.3 ? 0.0 : vState.x",
  // aState.y: how strongly the lamps on a thing light it up at night
  glow: `if (vCode.y > 0.75) totalEmissiveRadiance += diffuseColor.rgb * (0.5 + 3.6 * uNight);
    else if (vCode.y > 0.3) { float wave = 0.5 + 0.5 * sin(uStreet * 3.2 + vSpot.x * 1.3 + vSpot.y * 2.1 + vSpot.z * 0.9); totalEmissiveRadiance += diffuseColor.rgb * (0.35 + 6.0 * uNight) * (0.3 + 0.7 * wave * wave); }
    else totalEmissiveRadiance += diffuseColor.rgb * uNight * (0.16 + vState.y) * (gBare * 0.6 + 0.4);`,
});
