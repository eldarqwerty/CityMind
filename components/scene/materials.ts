import * as THREE from "three";
import { leafyGeometry, spruceGeometry } from "./nature/trees";
import type { Geo } from "./parts";

/** One set of shared uniforms drives every material, so a change of light or heat layer costs nothing. */
export const uniforms = {
  uNight: { value: 0 },
  uTime: { value: 0 },
  uSky: { value: new THREE.Color(0x9fc3e8) },
  uHeat: { value: Array.from({ length: 10 }, () => new THREE.Color(0x3984ff)) },
  uHeatMix: { value: 0 },
  uFocus: { value: -1 },
  /** 0 leaves out the finest details of ground and water. */
  uDetail: { value: 1 },
};

let geometries: Record<Geo, THREE.BufferGeometry> | null = null;
export function sharedGeometries() {
  if (geometries) return geometries;
  const box = new THREE.BoxGeometry(1, 1, 1).translate(0, 0.5, 0);
  // Gable roof with the ridge along x
  const shape = new THREE.Shape([new THREE.Vector2(-0.5, 0), new THREE.Vector2(0.5, 0), new THREE.Vector2(0, 1)]);
  const prism = new THREE.ExtrudeGeometry(shape, { depth: 1, bevelEnabled: false }).translate(0, 0, -0.5);
  const cyl = new THREE.CylinderGeometry(0.5, 0.5, 1, 14).translate(0, 0.5, 0);
  const cool = new THREE.LatheGeometry([[0.5, 0], [0.4, 0.35], [0.33, 0.68], [0.36, 1], [0.32, 1], [0.29, 0.7]].map(([x, y]) => new THREE.Vector2(x, y)), 18);
  const dome = new THREE.SphereGeometry(0.5, 14, 7, 0, Math.PI * 2, 0, Math.PI / 2);
  const cone = new THREE.ConeGeometry(0.5, 1, 14, 1, true).translate(0, 0.5, 0);
  // Four sloping sides over a square
  const hip = new THREE.ConeGeometry(Math.SQRT1_2, 1, 4, 1, true).rotateY(Math.PI / 4).translate(0, 0.5, 0).toNonIndexed();
  hip.computeVertexNormals();
  geometries = { cone, hip, box, prism, cyl, cool, dome, tree: leafyGeometry(), spruce: spruceGeometry() };
  return geometries;
}

// Values that choose a lit window are flat: interpolation errors would turn them into noise
const VERTEX = /* glsl */ `
attribute vec4 aFx;
flat varying vec4 vFx;
varying vec3 vLocal;
flat varying vec3 vFace;`;
const FRAGMENT = /* glsl */ `
uniform float uNight, uHeatMix, uFocus;
uniform vec3 uSky;
uniform vec3 uHeat[10];
flat varying vec4 vFx;
varying vec3 vLocal;
flat varying vec3 vFace;
vec3 gGlow = vec3(0.0);
float gGlass = 0.0;
float h21(vec2 p) { p = fract(p * vec2(123.34, 456.21)); p += dot(p, p + 45.32); return fract(p.x * p.y); }
float band(float f, float a, float b, float w) { return smoothstep(a - w, a + w, f) * (1.0 - smoothstep(b - w, b + w, f)); }`;
const FACADE = /* glsl */ `
#include <color_fragment>
{
  float style = vFx.x;
  float side = step(abs(vFace.y), 0.5);
  if (style > 0.5 && side > 0.5) {
    vec2 q = vec2(abs(vFace.x) > 0.5 ? vLocal.z : vLocal.x, vLocal.y);
    vec2 size = style < 1.5 ? vec2(0.24, 0.3) : style < 2.5 ? vec2(0.19, 0.27) : style < 3.5 ? vec2(0.62, 0.32) : style < 4.5 ? vec2(0.6, 0.9) : vec2(0.45, 0.42);
    vec4 m = style < 1.5 ? vec4(0.25, 0.75, 0.3, 0.8) : style < 2.5 ? vec4(0.07, 0.93, 0.1, 0.9) : style < 3.5 ? vec4(0.03, 0.97, 0.36, 0.86) : style < 4.5 ? vec4(0.14, 0.86, 0.55, 0.8) : vec4(0.1, 0.9, 0.12, 0.88);
    vec2 g = q / size, id = floor(g), f = fract(g);
    vec2 w = fwidth(g);
    float win = band(f.x, m.x, m.y, min(w.x, 0.4)) * band(f.y, m.z, m.w, min(w.y, 0.4));
    // Far facades fade to the average tone, which removes flicker of tiny windows
    float cover = (m.y - m.x) * (m.w - m.z), far = smoothstep(0.28, 0.85, max(w.x, w.y));
    win = mix(win, cover, far);
    if (style > 4.5) diffuseColor.rgb = mix(diffuseColor.rgb, vec3(0.1, 0.11, 0.12), win * 0.75);
    else {
      float r0 = h21(id + vFx.y + vFace.x * 7.0 + vFace.z * 3.0), r = mix(r0, 0.5, far);
      float fres = pow(1.0 - abs(dot(normalize(vViewPosition), normalize(vNormal))), 2.0);
      vec3 glass = mix(vec3(0.05, 0.085, 0.13), uSky, 0.16 + 0.45 * fres + 0.12 * r);
      if (style > 1.5 && style < 2.5) glass = mix(glass, diffuseColor.rgb, 0.35);
      diffuseColor.rgb = mix(diffuseColor.rgb, glass, win * 0.92);
      gGlass = win;
      float share = vFx.w * (0.15 + 0.6 * uNight) * uNight, lit = mix(step(1.0 - share, r0), share, far) * win * (0.5 + 0.5 * uNight);
      vec3 warm = mix(vec3(1.0, 0.72, 0.38), vec3(0.75, 0.88, 1.0), step(0.78, h21(id.yx + vFx.y)) );
      warm = mix(warm, vec3(0.95, 0.76, 0.52), far);
      gGlow = warm * lit * mix(0.55 + 0.75 * h21(id * 1.7 + vFx.y), 0.85, far);
    }
  }
  int di = int(vFx.z + 0.5);
  vec3 heat = uHeat[di];
  float lum = dot(diffuseColor.rgb, vec3(0.3, 0.59, 0.11));
  diffuseColor.rgb = mix(diffuseColor.rgb, heat * (0.45 + 0.7 * lum), uHeatMix * 0.85);
  gGlow *= 1.0 - uHeatMix * 0.8;
  if (uFocus > -0.5 && abs(uFocus - vFx.z) > 0.5) { diffuseColor.rgb = mix(diffuseColor.rgb, vec3(lum) * 0.45, 0.55); gGlow *= 0.35; }
}`;

export function facadeMaterial() {
  const material = new THREE.MeshStandardMaterial({ roughness: 0.82, metalness: 0.02 });
  material.onBeforeCompile = (shader) => {
    Object.assign(shader.uniforms, uniforms);
    shader.vertexShader = shader.vertexShader
      .replace("#include <common>", "#include <common>" + VERTEX)
      .replace("#include <begin_vertex>", `#include <begin_vertex>
vFx = aFx; vFace = normal;
vLocal = (position + vec3(0.5, 0.0, 0.5)) * vec3(length(instanceMatrix[0].xyz), length(instanceMatrix[1].xyz), length(instanceMatrix[2].xyz));`);
    shader.fragmentShader = shader.fragmentShader
      .replace("#include <common>", "#include <common>" + FRAGMENT)
      .replace("#include <color_fragment>", FACADE)
      .replace("#include <roughnessmap_fragment>", "#include <roughnessmap_fragment>\nroughnessFactor = mix(roughnessFactor, 0.22, gGlass);")
      .replace("#include <emissivemap_fragment>", "#include <emissivemap_fragment>\ntotalEmissiveRadiance += gGlow;");
  };
  return material;
}
