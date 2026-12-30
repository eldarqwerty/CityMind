import * as THREE from "three";
import { NOISE, noiseTexture } from "./nature/noise";
import { leafyGeometry, snow, spruceGeometry } from "./nature/trees";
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
  /** 0 summer, 1 snow on everything that looks up. */
  uSnow: snow,
};
/** Colour of snow and how much of it lies on a surface. up: height of the normal, n: noise from 0 to 1. */
export const SNOW = /* glsl */ `
uniform float uSnow;
vec3 snowTone(float n) { return mix(vec3(0.66, 0.73, 0.84), vec3(0.88, 0.91, 0.95), n); }
float snowOn(float up, float n) { return uSnow * smoothstep(0.3, 0.62, up + 0.5 * (n - 0.5)); }`;

let geometries: Record<Geo | "post" | "bush", THREE.BufferGeometry> | null = null;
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
  // Railings, legs and bushes are a few pixels wide, so they get along with fewer sides
  const post = new THREE.CylinderGeometry(0.5, 0.5, 1, 7).translate(0, 0.5, 0), bush = new THREE.SphereGeometry(0.5, 8, 4, 0, Math.PI * 2, 0, Math.PI / 2);
  geometries = { post, bush, cone, hip, box, prism, cyl, cool, dome, tree: leafyGeometry(), spruce: spruceGeometry() };
  return geometries;
}

// Values that choose a lit window are flat: interpolation errors would turn them into noise
const VERTEX = /* glsl */ `
attribute vec4 aFx;
flat varying vec4 vFx;
flat varying vec4 vBox;
varying vec3 vLocal, vRay, vWorld;
varying float vUp;
flat varying vec3 vFace;`;
const FRAGMENT = /* glsl */ `
uniform float uNight, uHeatMix, uFocus, uTime;
uniform vec3 uSky;
uniform vec3 uHeat[10];
flat varying vec4 vFx;
flat varying vec4 vBox;
varying vec3 vLocal, vRay, vWorld;
varying float vUp;
flat varying vec3 vFace;
vec3 gGlow = vec3(0.0);
float gGlass = 0.0;
${NOISE}${SNOW}
float h21(vec2 p) { p = fract(p * vec2(123.34, 456.21)); p += dot(p, p + 45.32); return fract(p.x * p.y); }
float band(float f, float a, float b, float w) { return smoothstep(a - w, a + w, f) * (1.0 - smoothstep(b - w, b + w, f)); }
float line(float f, float at, float half1, float w) { return band(f, at - half1, at + half1, w); }
// What a pane mirrors: the sky, thin clouds and the dark outline of the houses across the street
vec3 mirrored(vec3 r, float jitter) {
  float turn = atan(r.x, r.z) * 3.0 + jitter, house = 0.06 + 0.2 * h21(vec2(floor(turn * 2.3), 3.0));
  vec3 sky = mix(uSky * 1.12, uSky * vec3(0.5, 0.66, 0.92), clamp(r.y * 1.6, 0.0, 1.0));
  if (uDetail > 0.0) sky = mix(sky, vec3(0.95) * (0.25 + 0.75 * (1.0 - uNight)), 0.4 * smoothstep(0.5, 0.75, textureLod(uNoise, vec2(turn * 0.02, r.y * 0.11 + jitter * 0.01), 2.0).g));
  return mix(uSky * (r.y < 0.0 ? vec3(0.42, 0.47, 0.54) : vec3(0.34, 0.39, 0.46)), sky, smoothstep(-0.02, 0.05, r.y + jitter * 0.03 - house));
}`;
const FACADE = /* glsl */ `
#include <color_fragment>
{
  float style = vFx.x, side = step(abs(vFace.y), 0.5), px = pixel(vWorld.xz + vWorld.y);
  bool bare = style < -0.5 || style > 9.5;
  if (style > 9.5) gGlow = diffuseColor.rgb * (0.06 + 2.6 * uNight);
  vec2 q = vec2(abs(vFace.x) > 0.5 ? vLocal.z : vLocal.x, vLocal.y);
  // Direction of the view in the plane of the wall: across, up, into the wall
  vec3 into = vec3(abs(vFace.x) > 0.5 ? vRay.z : vRay.x, vRay.y, max(0.08, abs(abs(vFace.x) > 0.5 ? vRay.x : vRay.z)));
  float wide = abs(vFace.x) > 0.5 ? vBox.z : vBox.x, near = uDetail * (1.0 - smoothstep(0.004, 0.012, px));
  if (side > 0.5 && style > 5.5 && style < 8.5) {
    vec2 w = fwidth(q);
    if (style < 6.5) {
      // Sheet metal with ribs
      float f = fract(q.x / 0.05), show = 1.0 - smoothstep(0.2, 0.6, w.x / 0.05);
      diffuseColor.rgb *= mix(0.94, 0.78 + 0.3 * smoothstep(0.1, 0.35, f) - 0.2 * smoothstep(0.6, 0.8, f), show);
      diffuseColor.rgb *= 1.0 - 0.18 * near * smoothstep(0.55, 0.8, fbm(vec2(q.x * 3.0, q.y * 0.7) + vFx.y, 3.0));
    } else if (style < 7.5) {
      // Slats of a rolling door
      float f = fract(q.y / 0.034), show = 1.0 - smoothstep(0.2, 0.6, w.y / 0.034);
      diffuseColor.rgb *= mix(0.92, 0.72 + 0.34 * smoothstep(0.0, 0.3, f), show);
    } else {
      // Shop window: a lit room with shelves behind large panes
      float n = max(1.0, floor(wide / 0.36 + 0.5)), cell = wide / n, k = q.x / cell, id = floor(k), top = vBox.y;
      vec2 at = vec2((k - id) * cell, q.y), deep = at + into.xy / into.z * 0.02;
      float pane = band(at.x, 0.012, cell - 0.012, w.x) * band(at.y, 0.035, top - 0.02, w.y), r = h21(vec2(id, vFx.y));
      vec2 room = (at + into.xy / into.z * 0.13) / vec2(cell, top);
      float shelf = fract(room.y * 3.0), thing = h21(vec2(floor(room.x * 7.0) + id * 9.0, floor(room.y * 3.0) + vFx.y));
      vec3 goods = mix(vec3(0.4, 0.36, 0.31), 0.36 + 0.36 * cos(6.28 * (thing + vec3(0.0, 0.33, 0.67))), 0.5), inner = mix(vec3(0.32, 0.27, 0.2), vec3(0.42, 0.4, 0.37), step(0.5, r));
      inner = mix(inner, goods, step(shelf, 0.35 + 0.4 * thing) * step(0.12, room.y) * step(0.1, fract(room.x * 7.0)) * step(0.15, thing));
      inner *= 0.45 + 0.6 * clamp(room.y, 0.0, 1.0);
      float fres = pow(1.0 - clamp(into.z / length(vRay), 0.0, 1.0), 3.0);
      vec3 seen = mix(inner, mirrored(reflect(normalize(vRay), vec3(0.0, 0.0, 1.0)), r), 0.16 + 0.6 * fres);
      diffuseColor.rgb = mix(diffuseColor.rgb, seen, pane);
      gGlass = pane;
      gGlow = inner * pane * vec3(1.0, 0.86, 0.66) * (0.12 + 1.5 * uNight) * step(0.02, vFx.w);
    }
  } else if (style > 0.5 && style < 5.5 && side > 0.5) {
    vec2 size = style < 1.5 ? vec2(0.24, 0.3) : style < 2.5 ? vec2(0.19, 0.27) : style < 3.5 ? vec2(0.31, 0.32) : style < 4.5 ? vec2(0.6, 0.9) : vec2(0.45, 0.42);
    vec4 m = style < 1.5 ? vec4(0.24, 0.76, 0.27, 0.82) : style < 2.5 ? vec4(0.045, 0.955, 0.17, 0.97) : style < 3.5 ? vec4(0.035, 0.965, 0.34, 0.88) : style < 4.5 ? vec4(0.14, 0.86, 0.55, 0.8) : vec4(0.1, 0.9, 0.12, 0.88);
    // Whole windows between the corners of the wall
    if (style < 3.5) size.x = wide / max(1.0, floor(wide / size.x + 0.5));
    float kind = fract(vFx.y * 0.317);
    // Taller windows in some houses, pairs of narrow ones in others
    if (style < 1.5) { if (kind < 0.3) m.zw = vec2(0.14, 0.86); else if (kind > 0.7) m.xy = vec2(0.14, 0.86); }
    // The ground floor of an office is a hall behind high panes
    bool hall = style > 1.5 && style < 3.5 && vBox.w < 0.2 && vBox.y > 0.7 && q.y < size.y * 1.12;
    if (hall) { size.y *= 1.12; m = vec4(0.03, 0.97, 0.05, 0.86); }
    vec2 g = q / size, id = floor(g), f = fract(g);
    if (!hall && style > 1.5 && style < 3.5 && vBox.w < 0.2 && vBox.y > 0.7) { g.y = (q.y - size.y * 0.12) / size.y; id = floor(g); f = fract(g); }
    vec2 w = fwidth(q) / size;
    vec3 wall = diffuseColor.rgb;
    float win = band(f.x, m.x, m.y, min(w.x, 0.4)) * band(f.y, m.z, m.w, min(w.y, 0.4));
    // Far facades fade to the average tone, which removes flicker of tiny windows
    float cover = (m.y - m.x) * (m.w - m.z), far = smoothstep(0.28, 0.85, max(w.x, w.y)), fine = near * (1.0 - smoothstep(0.03, 0.12, max(w.x, w.y)));
    win = mix(win, cover, far);
    if (style > 4.5) diffuseColor.rgb = mix(wall, vec3(0.1, 0.11, 0.12), win * 0.75);
    else {
      float r0 = h21(id + vFx.y + vFace.x * 7.0 + vFace.z * 3.0), r = mix(r0, 0.5, far), r1 = h21(id.yx + vFx.y * 1.7 + 0.5);
      // The wall itself: brick, large panels or plaster
      if (fine > 0.0) {
        if (style < 1.5 && kind > 0.36 && kind < 0.62) {
          vec2 b = q / vec2(0.036, 0.0135); b.x += 0.5 * mod(floor(b.y), 2.0);
          vec2 e = fract(b), v = fwidth(q) / vec2(0.036, 0.0135); float show = 1.0 - smoothstep(0.15, 0.6, max(v.x, v.y));
          float joint = 1.0 - band(e.x, 0.05, 0.95, v.x) * band(e.y, 0.1, 0.9, v.y);
          wall *= mix(1.0, mix(0.86 + 0.24 * h21(floor(b)), 1.2, joint * 0.6), fine * show);
        } else if (style < 1.5 || style > 2.5) wall *= 1.0 - 0.3 * fine * max(line(f.y, 0.0, 0.012, w.y) + line(f.y, 1.0, 0.012, w.y), kind > 0.62 || style > 2.5 ? line(f.x, 0.0, 0.01, w.x) + line(f.x, 1.0, 0.01, w.x) : 0.0);
        wall *= 1.0 - 0.16 * fine * smoothstep(0.45, 0.75, fbm(vec2(q.x * 2.2, q.y * 0.6) + vFx.y, 2.2));
        if (style < 1.5) {
          // Window sill with its shadow and a light surround
          float across = band(f.x, m.x - 0.05, m.y + 0.05, w.x), sill = across * line(f.y, m.z - 0.025, 0.025, w.y);
          wall *= 1.0 - 0.3 * fine * across * band(f.y, m.z - 0.13, m.z - 0.05, 0.03);
          wall = mix(wall, vec3(0.62, 0.61, 0.58) + 0.3 * uSnow, sill * fine);
          if (kind > 0.62) wall = mix(wall, vec3(0.75, 0.73, 0.69), 0.75 * fine * band(f.x, m.x - 0.045, m.y + 0.045, w.x) * band(f.y, m.z, m.w + 0.05, w.y));
        }
      }
      wall *= mix(0.78, 1.0, smoothstep(0.0, 0.3, vWorld.y));
      // The glass lies deeper than the wall, so its edges cover it when the view is not straight
      vec2 deep = f + into.xy / into.z * (style < 1.5 ? 0.02 : style < 2.5 ? 0.007 : 0.014) * near / size;
      float inside1 = band(deep.x, m.x, m.y, min(w.x, 0.4)) * band(deep.y, m.z, m.w, min(w.y, 0.4)), rim = mix(1.0, inside1, near * (1.0 - far));
      vec2 e = vec2(0.011, 0.011) / size;
      float bar = style < 1.5 ? line(deep.x, kind < 0.5 ? mix(m.x, m.y, 0.5) : mix(m.x, m.y, 0.34), 0.5 * e.x, w.x) : hall ? line(deep.y, 0.62, 0.4 * e.y, w.y) : 0.0;
      float frame = max(bar, 1.0 - band(deep.x, m.x + e.x, m.y - e.x, w.x) * band(deep.y, m.z + e.y, m.w - e.y, w.y)) * near * (1.0 - far);
      vec3 eye = normalize(vWorld - cameraPosition), n = normalize((vec4(vNormal, 0.0) * viewMatrix).xyz), mirror = reflect(eye, dot(n, eye) > 0.0 ? -n : n);
      float fres = pow(1.0 - abs(dot(eye, n)), 2.5), share = vFx.w * (0.15 + 0.6 * uNight) * uNight, lit = mix(step(1.0 - share, r0), share, far);
      if (hall) lit = 0.6 + 0.4 * uNight;
      // Behind the pane: a dark room, curtains at the sides or a blind from above
      vec2 u = (deep - m.xz) / (m.yw - m.xz);
      vec3 cloth = mix(vec3(0.5, 0.47, 0.42), r1 < 0.33 ? vec3(0.42, 0.3, 0.24) : r1 < 0.66 ? vec3(0.36, 0.42, 0.45) : vec3(0.62, 0.6, 0.55), 0.7);
      float curtain = style < 1.5 ? step(0.35, r1) * max(step(u.x, 0.1 + 0.22 * r0), step(0.9 - 0.22 * fract(r0 * 7.0), u.x)) : 0.0;
      float blind = step(1.0 - 0.75 * fract(r1 * 5.0) * step(0.55, r0), u.y);
      float drawn = max(curtain, hall ? 0.0 : blind) * (1.0 - far) * 0.85;
      vec3 room = mix(vec3(0.035, 0.05, 0.07), vec3(0.1, 0.095, 0.085), hall ? 0.8 : 0.35 * r), pane = mix(room, cloth * (0.8 + 0.2 * sin(u.x * 60.0) * fine), drawn);
      if (style > 1.5 && style < 2.5) pane = mix(pane, diffuseColor.rgb * 0.55, 0.5);
      vec3 glass = mix(pane, mirrored(mirror, (r0 - 0.5) * (style > 1.5 ? 0.9 : 0.5)), clamp((style < 1.5 ? 0.26 : hall ? 0.25 : 0.6) + 0.45 * fres, 0.0, 0.92));
      glass = mix(glass, mix(vec3(0.05, 0.085, 0.13), uSky, 0.3 + 0.3 * fres), far * 0.7);
      vec3 rail = style < 1.5 ? (kind < 0.75 ? vec3(0.78, 0.78, 0.76) : vec3(0.12, 0.1, 0.09)) : style < 2.5 ? mix(vec3(0.07, 0.08, 0.09), vec3(0.45, 0.48, 0.5), step(0.6, kind)) : vec3(0.1, 0.11, 0.12);
      vec3 reveal = wall * (f.y > 0.5 * (m.z + m.w) ? 0.42 : 0.6);
      vec3 hole = mix(reveal, mix(glass, rail, frame), rim);
      if (style > 1.5 && style < 2.5) wall = mix(wall * 0.55, rail, 0.55 * (1.0 - far));
      diffuseColor.rgb = mix(wall, hole, win * mix(0.96, 0.86, far));
      gGlass = win * rim * (1.0 - frame);
      vec3 warm = mix(vec3(1.0, 0.72, 0.38), vec3(0.75, 0.88, 1.0), step(0.78, r1));
      warm = mix(warm, vec3(0.95, 0.76, 0.52), far);
      gGlow = warm * lit * gGlass * (0.5 + 0.5 * uNight) * mix((0.55 + 0.75 * h21(id * 1.7 + vFx.y)) * mix(1.0, 0.55 + 0.5 * u.y, near) * mix(vec3(1.0), 0.5 + cloth, drawn), vec3(0.85), far) * (hall ? uNight * 1.1 + 0.04 : 1.0);
    }
  } else if (style > 8.5 && !bare && side < 0.5 && near > 0.0) {
    // Paving stones
    vec2 b = vWorld.xz / 0.09, v = fwidth(b); b.x += 0.5 * mod(floor(b.y), 2.0); vec2 e = fract(b);
    diffuseColor.rgb *= mix(1.0, (0.9 + 0.2 * h21(floor(b))) * (0.72 + 0.28 * band(e.x, 0.05, 0.95, v.x) * band(e.y, 0.05, 0.95, v.y)), near * (1.0 - smoothstep(0.2, 0.6, max(v.x, v.y))));
  }
  bool edge = side > 0.5 && vBox.w + vBox.y > 0.16 && vLocal.y > vBox.y - 0.05 - px;
  // Walls have no snow, so most pixels skip this
  if (uSnow > 0.0 && !bare && (vUp > 0.02 || edge)) {
    float n = fbm(vWorld.xz * 0.9 + vWorld.y, 0.9), soft = near > 0.0 ? mix(0.5, vn(vWorld.xz * 14.0, 14.0), near) : 0.5, low = 1.0 - smoothstep(0.03, 0.09, vWorld.y);
    float lum0 = dot(diffuseColor.rgb, vec3(0.3, 0.59, 0.11)), lies = snowOn(vUp, 0.6 * n + 0.4 * soft);
    // Drives and yards are cleared, only patches stay there
    lies *= mix(1.0, smoothstep(0.42, 0.62, n * 0.7 + 0.3 * soft) * mix(0.35, 0.9, smoothstep(0.03, 0.2, lum0)), low * (1.0 - smoothstep(1.12, 1.3, diffuseColor.g / max(diffuseColor.r, 0.01)) * step(diffuseColor.b * 1.15, diffuseColor.g)));
    // The layer has an edge that hangs over the wall
    if (edge) lies = max(lies, uSnow * step(0.0, vUp + 0.3) * smoothstep(0.0, 0.004 + px, vLocal.y - vBox.y + min(0.02 + 0.012 * sin(q.x * 31.0 + vFx.y) * near, vBox.y * 0.6)) * step(0.05, wide));
    diffuseColor.rgb = mix(diffuseColor.rgb, snowTone(0.5 * n + 0.5 * soft), lies);
    gGlow *= 1.0 - lies; gGlass *= 1.0 - lies;
  }
  if (uSnow > 0.0) {
    // Fairy lights along the edges of many roofs
    if (side > 0.5 && !bare && style < 0.5 && vBox.y < 0.13 && vBox.w > 0.28 && wide > 0.8 && fract(vFx.y * 0.271) < 0.6) {
      float k = q.x / 0.085, i = floor(k); vec2 d = vec2((fract(k) - 0.5) * 0.085, q.y - vBox.y * 0.5 + 0.008 * sin(q.x * 9.0));
      float on = 0.65 + 0.35 * sin(uTime * 2.4 + i * 2.1), dot1 = exp(-dot(d, d) / (0.00012 + px * px)) + 0.16 * exp(-dot(d, d) / 0.0011);
      vec3 hue = i - 4.0 * floor(i / 4.0) < 0.5 ? vec3(1.0, 0.16, 0.08) : i - 4.0 * floor(i / 4.0) < 1.5 ? vec3(1.0, 0.72, 0.2) : i - 4.0 * floor(i / 4.0) < 2.5 ? vec3(0.15, 0.9, 0.3) : vec3(0.2, 0.45, 1.0);
      gGlow += hue * dot1 * on * uSnow * (0.35 + 1.9 * uNight) * (1.0 - smoothstep(0.02, 0.07, px));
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
    Object.assign(shader.uniforms, uniforms, { uNoise: { value: noiseTexture() } });
    shader.vertexShader = shader.vertexShader
      .replace("#include <common>", "#include <common>" + VERTEX)
      .replace("#include <begin_vertex>", `#include <begin_vertex>
vec3 aSize = vec3(length(instanceMatrix[0].xyz), length(instanceMatrix[1].xyz), length(instanceMatrix[2].xyz));
mat3 turn = mat3(instanceMatrix[0].xyz / aSize.x, instanceMatrix[1].xyz / aSize.y, instanceMatrix[2].xyz / aSize.z);
vFx = aFx; vFace = normal; vBox = vec4(aSize, instanceMatrix[3].y);
vLocal = (position + vec3(0.5, 0.0, 0.5)) * aSize;
vWorld = (instanceMatrix * vec4(position, 1.0)).xyz;
vRay = (vWorld - cameraPosition) * turn;
vUp = (turn * normalize(normal / aSize)).y;`);
    shader.fragmentShader = shader.fragmentShader
      .replace("#include <common>", "#include <common>" + FRAGMENT)
      .replace("#include <color_fragment>", FACADE)
      .replace("#include <roughnessmap_fragment>", "#include <roughnessmap_fragment>\nroughnessFactor = mix(roughnessFactor, 0.2, gGlass);")
      .replace("#include <emissivemap_fragment>", "#include <emissivemap_fragment>\ntotalEmissiveRadiance += gGlow;");
  };
  return material;
}
