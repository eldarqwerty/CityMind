import * as THREE from "three";
import { plotAt, plotsOf, type Deposit, type Plot } from "@/sim/land";
import { at, Cell, D, inside, W, type Layout, type Rect } from "@/sim/layout";
import { hash01 } from "@/sim/rng";
import { ROW, TILE, tileOf } from "../ground";
import { groundsOf } from "../grounds";
import { SNOW, uniforms } from "../materials";
import { LAND, NOISE, noise, noiseTexture, smooth } from "./noise";
import { leafColor, Tree, type Spot } from "./trees";

const OX = W / 2, OZ = D / 2;
/** Distance to the plate of the city, zero on it. */
const outside = (x: number, z: number) => Math.hypot(Math.max(0, Math.abs(x) - OX), Math.max(0, Math.abs(z) - OZ));
/** Distance to the bank of the river, negative on the water. */
const toBank = (layout: Layout, x: number, z: number) => { const { top, bottom } = layout.river(x + OX); return Math.max(top - OZ - z, z - bottom + OZ); };

/** Distance to the nearest plot that is for sale around the city, zero on it. */
const toPlot = (plots: Plot[], x: number, z: number) => plots.reduce((m, p) => Math.min(m, Math.hypot(Math.max(0, p.x - OX - x, x - p.x - p.w + OX), Math.max(0, p.z - OZ - z, z - p.z - p.d + OZ))), Infinity);

/** 0 grass, 1 sand. Sand comes from the desert around the city, the river keeps the land green. */
export function sandAt(layout: Layout, x: number, z: number) {
  const out = outside(x, z), inner = Math.min(OX - Math.abs(x), OZ - Math.abs(z));
  const wide = out > 0 ? 0.52 + 0.36 * smooth(0, 14, out) - 0.42 * smooth(45, 100, out) : 0.52 - 0.42 * smooth(0, 9, inner);
  return wide + 0.5 * (noise(x * 0.035, z * 0.035, 3) - 0.5) - 0.35 * (1 - smooth(1.5, 11, toBank(layout, x, z))) * smooth(0, 6, out);
}

export function heightAt(layout: Layout, x: number, z: number) {
  const out = outside(x, z), bank = toBank(layout, x, z);
  // Low dunes with a long and a steep side begin behind the last streets, hills follow
  const run = x * 0.13 + z * 0.075 + 2.6 * noise(x * 0.045, z * 0.045, 1), t = run - Math.floor(run), ridge = t < 0.7 ? smooth(0, 0.7, t) : 1 - smooth(0.7, 1, t);
  const dunes = ridge * 1.5 * noise(x * 0.06, z * 0.06, 2) * smooth(2, 16, out);
  const far = Math.max(0, Math.min(1, (out - 14) / 95)), peaks = 0.5 * noise(x * 0.022, z * 0.022, 4) + 0.3 * noise(x * 0.055, z * 0.055, 5) + 0.2 * noise(x * 0.13, z * 0.13, 6);
  const land = dunes + far * far * (3 - 2 * far) * (10 + 40 * peaks * peaks * 1.9);
  // Plots are level ground, the triangles beside them are up to three units wide
  return -0.04 + land * smooth(3, 9, toPlot(plotsOf(layout.seed), x, z)) * smooth(1.5, 30, bank) - 1.9 * (1 - smooth(-1.4, 1.7, bank));
}

/** Terrain around the city: fine beside the streets and the river, coarse in the distance. */
export function terrain(layout: Layout) {
  const lines = (half: number, inner: (v: number) => number) => {
    const out: number[] = [];
    for (let v = 0; v < half - 0.01; v += inner(v)) out.push(v);
    for (let v = half, step = 1.3; v < 215; v += step, step *= 1.055) out.push(v);
    return [...out.slice(1).toReversed().map((v) => -v), ...out];
  };
  const xs = lines(OX, () => 3), zs = lines(OZ, (v) => (v < 10 ? 0.7 : 3));
  const position: number[] = [], sand: number[] = [], index: number[] = [];
  for (const z of zs) for (const x of xs) { position.push(x, heightAt(layout, x, z), z); sand.push(sandAt(layout, x, z)); }
  for (let j = 0; j + 1 < zs.length; j++) for (let i = 0; i + 1 < xs.length; i++) {
    const inside = Math.max(Math.abs(xs[i]), Math.abs(xs[i + 1])) <= OX - 2.9 && Math.max(Math.abs(zs[j]), Math.abs(zs[j + 1])) <= OZ - 2.9;
    if (inside) continue;
    const a = j * xs.length + i, b = a + 1, c = a + xs.length, d = c + 1;
    index.push(a, c, b, b, c, d);
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute("position", new THREE.Float32BufferAttribute(position, 3));
  g.setAttribute("aSand", new THREE.Float32BufferAttribute(sand, 1));
  g.setIndex(index);
  g.computeVertexNormals();
  return g;
}

const RIPPLE = "#include <normal_fragment_maps>\nnormal = normalize(normal + (viewMatrix * vec4(gRipple.x, 0.0, gRipple.y, 0.0)).xyz);";
export function terrainMaterial() {
  const m = new THREE.MeshLambertMaterial();
  m.onBeforeCompile = (s) => {
    s.uniforms.uNoise = { value: noiseTexture() }; s.uniforms.uDetail = uniforms.uDetail; s.uniforms.uSnow = uniforms.uSnow;
    s.vertexShader = s.vertexShader.replace("#include <common>", "#include <common>\nattribute float aSand; varying float vSand; varying vec3 vGround, vUp;")
      .replace("#include <begin_vertex>", "#include <begin_vertex>\nvSand = aSand; vGround = position; vUp = normal;");
    s.fragmentShader = s.fragmentShader.replace("#include <common>", `#include <common>\nvarying float vSand; varying vec3 vGround, vUp; vec2 gRipple = vec2(0.0);${NOISE}${LAND}${SNOW}`)
      .replace("#include <color_fragment>", `{ float w = pixel(vGround.xz);
        // Deep snow on flat ground hides everything else
        bool deep = uSnow > 0.99 && normalize(vUp).y > 0.88 && vGround.y > -0.14;
        if (!deep) diffuseColor.rgb = landColor(vGround.xz, vSand, w, gRipple);
        // Bare rock on steep slopes, wet sand at the water
        float slope = 1.0 - normalize(vUp).y;
        if (slope > 0.12) {
          float steep = smoothstep(0.2, 0.42, slope + 0.16 * (fbm(vGround.xz * 0.3, 0.3) - 0.5));
          vec3 rock = mix(vec3(0.23, 0.195, 0.155), vec3(0.34, 0.29, 0.23), fbm(vec2(vGround.y * 0.9, (vGround.x + vGround.z) * 0.12), 0.9));
          diffuseColor.rgb = mix(diffuseColor.rgb, rock, steep);
        }
        diffuseColor.rgb *= mix(vec3(0.5, 0.47, 0.42), vec3(1.0), smoothstep(-0.52, -0.3, vGround.y));
        if (uSnow > 0.0) {
          // Thin on the dunes, deep on the hills, bare where it is too steep or wet
          float n = fbm(vGround.xz * 0.35, 0.35), l = snowOn(1.0 - slope * 2.1, n) * smoothstep(-0.42, -0.14, vGround.y + 0.16 * n);
          diffuseColor.rgb = mix(diffuseColor.rgb, snowTone(n), l * 0.96); gRipple *= 1.0 - 0.7 * l;
        } }`)
      .replace("#include <normal_fragment_maps>", RIPPLE);
  };
  return m;
}

/** What lies in each cell: 1 free land, 0.75 lawn, 0.5 sandy bank, 0 paved. */
export function coverTexture(layout: Layout, roads: Rect[]) {
  const data = new Uint8Array(W * D);
  layout.cells.forEach((c, i) => { data[i] = c === Cell.Land ? 255 : c === Cell.Park || c === Cell.Yard ? 191 : c === Cell.Water ? 128 : 0; });
  for (const r of roads) for (let z = r.z; z < r.z + r.d; z++) for (let x = r.x; x < r.x + r.w; x++) if (inside(x, z)) data[at(x, z)] = 0;
  const { drives, lots } = groundsOf(layout);
  for (const c of [...drives, ...lots.flatMap((l) => l.cells)]) data[c] = 0;
  const t = new THREE.DataTexture(data, W, D, THREE.RedFormat);
  t.unpackAlignment = 1;
  t.needsUpdate = true;
  return t;
}
/** The same for the picture of the plots around the city, see paintPlots. */
export function plotCover(plots: Plot[], roads: Rect[]) {
  const w = ROW * TILE, d = Math.ceil(plots.length / ROW) * TILE, data = new Uint8Array(w * d).fill(255);
  for (const p of plots) { const t = tileOf(p); for (const r of roads) for (let z = Math.max(r.z, p.z); z < Math.min(r.z + r.d, p.z + p.d); z++) for (let x = Math.max(r.x, p.x); x < Math.min(r.x + r.w, p.x + p.w); x++) data[(z - p.z + t.z) * w + x - p.x + t.x] = 0; }
  const t = new THREE.DataTexture(data, w, d, THREE.RedFormat);
  t.unpackAlignment = 1;
  t.needsUpdate = true;
  return t;
}
/** Colour of the ground over a deposit. */
export const SOIL: Record<Deposit, number> = { oil: 0x2b2620, ore: 0x7a3f28, stone: 0xa59c8b, soil: 0x4a3320 };
/**
 * The painted streets of the city with real ground between them. The plots have two attributes more:
 * the colour of their deposit and the distance to their border.
 */
export function plateMaterial(map: THREE.Texture, cover: THREE.Texture, plots = false) {
  const m = new THREE.MeshLambertMaterial({ map });
  if (plots) { m.defines = { PLOT: 1 }; m.customProgramCacheKey = () => "plots"; }
  m.onBeforeCompile = (s) => {
    s.uniforms.uCover = { value: cover }; s.uniforms.uNoise = { value: noiseTexture() }; s.uniforms.uDetail = uniforms.uDetail; s.uniforms.uSnow = uniforms.uSnow;
    s.vertexShader = s.vertexShader.replace("#include <common>", "#include <common>\nvarying vec2 vGround;\n#ifdef PLOT\nattribute vec3 aSoil; attribute vec2 aRim; varying vec3 vSoil; varying vec2 vRim;\n#endif").replace("#include <begin_vertex>", "#include <begin_vertex>\nvGround = position.xz;\n#ifdef PLOT\nvSoil = aSoil; vRim = aRim;\n#endif");
    s.fragmentShader = s.fragmentShader.replace("#include <common>", `#include <common>\nuniform sampler2D uCover; varying vec2 vGround;\n#ifdef PLOT\nvarying vec3 vSoil; varying vec2 vRim;\n#endif\nvec2 gRipple = vec2(0.0);${NOISE}${LAND}${SNOW}`)
      .replace("#include <color_fragment>", `{ vec2 half2 = vec2(${OX.toFixed(1)}, ${OZ.toFixed(1)});
        float cover = texture2D(uCover, vec2(vMapUv.x, 1.0 - vMapUv.y)).r, w = pixel(vGround);
        // Kerbs and markings stay sharp however near the camera is: between two texels only one pixel is mixed
        #ifdef USE_MAP
        if (cover < 0.6) {
          vec2 size = vec2(textureSize(map, 0)), q = vMapUv * size, seam = floor(q + 0.5), px = max(fwidth(q), vec2(1e-4));
          if (max(px.x, px.y) < 1.0) diffuseColor.rgb = diffuse * textureLod(map, (seam + clamp((q - seam) / px, -0.5, 0.5)) / size, 0.0).rgb;
        }
        #endif
        float fine = uDetail * (1.0 - smoothstep(0.012, 0.06, w)), grain = 0.5;
        if (fine > 0.0 && cover < 0.9) grain = mix(0.5, fbm(vGround * 13.0, 13.0), fine);
        // Deep snow hides the ground, so its colour is not needed
        if (cover > 0.4 && uSnow > 0.99) { } else if (cover > 0.9) {
          float inner = min(half2.x - abs(vGround.x), half2.y - abs(vGround.y));
          float away = length(max(abs(vGround) - half2, 0.0));
          diffuseColor.rgb = landColor(vGround, 0.52 - 0.42 * smoothstep(0.0, 9.0, inner) + 0.3 * smoothstep(0.0, 14.0, away) + 0.5 * (vn(vGround * 0.05, 0.05) - 0.5), w, gRipple);
          #ifdef PLOT
          // The deposit shows through in ragged patches and ends before the border
          float rim = min(vRim.x, vRim.y), patch1 = fbm(vGround * 0.28 + 3.0, 0.28), patch2 = fbm(vGround * 1.1, 1.1);
          float shown = smoothstep(0.38, 0.62, patch1 * 0.7 + patch2 * 0.3 + 0.12) * smoothstep(0.1, 1.6, rim + 1.2 * (patch2 - 0.5));
          diffuseColor.rgb = mix(diffuseColor.rgb, vSoil * (0.7 + 0.6 * fbm(vGround * 3.0, 3.0)) * (0.8 + 0.4 * grain), shown * 0.8);
          #endif
        } else if (cover > 0.6) {
          float a = fbm(vGround * 0.4, 0.4), blades = fine > 0.0 ? 1.0 + 0.5 * fine * (vn(vGround * vec2(55.0, 19.0), 55.0) - 0.5) : 1.0;
          diffuseColor.rgb *= mix(vec3(0.84, 0.9, 0.8), vec3(1.14, 1.08, 1.0), a) * blades * (0.9 + 0.2 * grain);
        } else {
          float rough = fine > 0.0 && w < 0.012 ? 0.16 * (1.0 - smoothstep(0.004, 0.012, w)) * (vn(vGround * 150.0, 150.0) - 0.5) : 0.0;
          diffuseColor.rgb *= (cover > 0.3 ? 0.8 : 0.94) + (cover > 0.3 ? 0.4 : 0.12) * grain + rough;
        }
        if (uSnow > 0.0) {
          float n = cover < 0.4 ? 0.5 * fbm(vGround * 0.35, 0.35) + 0.5 * fbm(vGround * 2.1 + 5.0, 2.1) : fbm(vGround * 0.6, 0.6), l = snowOn(1.0, n);
          // Streets are cleared: grey slush at the sides, thin patches on the pavement
          if (cover < 0.4) { float lum = dot(diffuseColor.rgb, vec3(0.3, 0.59, 0.11)); l *= lum > 0.3 ? 0.85 * smoothstep(0.4, 0.68, n + 0.2) : 0.05 * smoothstep(0.35, 0.7, n); }
          diffuseColor.rgb = mix(diffuseColor.rgb, snowTone(0.5 * n + 0.5 * grain) * (cover < 0.4 ? 0.9 : 1.0), l); gRipple *= 1.0 - 0.8 * l;
        }
      }`)
      .replace("#include <normal_fragment_maps>", RIPPLE);
  };
  return m;
}

/** Bushes, tufts of grass and stones on free land. Only the near ones are drawn. */
export function wildSpots(layout: Layout, taken: (x: number, z: number) => boolean): Spot[] {
  const out: Spot[] = [];
  const add = (x: number, y: number, z: number, i: number, sand: number) => {
    if (plotAt(layout.seed, Math.floor(x + OX), Math.floor(z + OZ))) return;
    const r = hash01(i, 91), q = hash01(i, 92), stone = r > 0.9;
    const color = stone ? new THREE.Color().setScalar(0.75 + 0.4 * q) : new THREE.Color().setHSL(sand > 0.5 ? 0.12 : 0.2 + 0.05 * q, 0.35, 0.55 + 0.25 * q);
    const s = stone ? 0.025 + 0.06 * q * q : (r > 0.72 ? 0.085 : 0.042) * (0.7 + 0.7 * q);
    out.push({ x, y, z, s, h: s * (stone ? 1 : 0.8 + 0.5 * r), turn: r * 40, kind: stone ? Tree.Rock : Tree.Shrub, color, order: 0 });
  };
  for (let z = 0; z < D; z++) for (let x = 0; x < W; x++) {
    if (layout.cells[at(x, z)] !== Cell.Land || taken(x, z)) continue;
    const many = Math.floor(noise(x * 0.3, z * 0.3, 8) * 8);
    for (let k = 0; k < many; k++) { const i = at(x, z) * 8 + k, px = x + 0.08 + 0.84 * hash01(i, 93) - OX, pz = z + 0.08 + 0.84 * hash01(i, 94) - OZ; add(px, 0, pz, i, sandAt(layout, px, pz)); }
  }
  for (let i = 0; i < 3200; i++) {
    const side = hash01(i, 95) * 4, away = hash01(i, 96) ** 1.6 * 34 + 0.4, along = hash01(i, 97) * 2 - 1;
    const x = side < 2 ? along * (OX + 20) : (side < 3 ? -1 : 1) * (OX + away), z = side < 2 ? (side < 1 ? -1 : 1) * (OZ + away) : along * OZ;
    const y = heightAt(layout, x, z);
    if (y > -0.12) add(x, y, z, 100_000 + i, sandAt(layout, x, z));
  }
  return out;
}

/** Woods outside: thick on the green hills, single trees in the sand. */
export function woodSpots(layout: Layout): Spot[] {
  const out: Spot[] = [];
  for (let i = 0; i < 5200; i++) {
    const a = hash01(i, 71) * Math.PI * 2, r = 46 + hash01(i, 72) * 100, x = Math.cos(a) * r * 1.12, z = Math.sin(a) * r;
    if (outside(x, z) < 1.2 || toPlot(plotsOf(layout.seed), x, z) < 0.8) continue;
    const y = heightAt(layout, x, z), sand = sandAt(layout, x, z), group = noise(x * 0.11, z * 0.11, 9);
    if (y < -0.1 || toBank(layout, x, z) < 1 || group < 0.36 + 0.55 * sand) continue;
    const kind = y > 6 && hash01(i, 76) < 0.8 ? Tree.Spruce : hash01(i, 77) < 0.5 ? Tree.Poplar : Tree.Linden, s = 1.05 + hash01(i, 74) * 0.75;
    out.push({ x, y: y - 0.05, z, s, h: s, turn: i, kind, color: leafColor(kind, hash01(i, 75)), order: 0 });
  }
  return out;
}

/** Boats keep to the right and pass under the bridges between the piers. grow: they fade in and out at the ends of the river. Number 1 is a ferry. */
export const BOATS = 4;
export function boatAt(layout: Layout, i: number, time: number) {
  const dir = i % 2 ? 1 : -1, ferry = i === 1, run = 190, u = ((time * (ferry ? 0.55 : 0.85 + 0.2 * i) + i * 53) % run) / run, x = (u - 0.5) * run * dir;
  const lane = (px: number) => { const { top, bottom } = layout.river(px + OX); return (top + bottom) / 2 - OZ + 0.125 * dir * (bottom - top); };
  const z = lane(x);
  return { x, z, dir, ferry, turn: Math.atan2(dir * 0.6, lane(x + dir * 0.6) - z), grow: Math.min(1, 12 * Math.min(u, 1 - u)) };
}

/** River: banks, moving ripples, sky, sun, wakes of boats and the lights of the city at night. */
/** For each boat: x of the bow, how much of it is seen, direction, length (0 without a wake). */
export const wakes = { value: Array.from({ length: BOATS }, () => new THREE.Vector4(0, 999, 1, 0)) };
export function waterMaterial(layout: Layout, sun: THREE.Vector3, sunColor: THREE.Color) {
  const n = 512, banks = new Uint16Array(n * 4);
  for (let i = 0; i < n; i++) { const { top, bottom } = layout.river(((i + 0.5) / n - 0.5) * 420 + OX); banks.set([THREE.DataUtils.toHalfFloat(top - OZ), THREE.DataUtils.toHalfFloat(bottom - OZ), 0, 0], i * 4); }
  const texture = new THREE.DataTexture(banks, n, 1, THREE.RGBAFormat, THREE.HalfFloatType);
  texture.magFilter = texture.minFilter = THREE.LinearFilter;
  texture.needsUpdate = true;
  const m = new THREE.ShaderMaterial({
    fog: true,
    uniforms: { ...THREE.UniformsUtils.clone(THREE.UniformsLib.fog), uBanks: { value: texture }, uNoise: { value: noiseTexture() }, uDetail: uniforms.uDetail, uSun: { value: sun }, uSunColor: { value: sunColor }, uTime: uniforms.uTime, uNight: uniforms.uNight, uSnow: uniforms.uSnow, uSky: uniforms.uSky, uWakes: wakes },
    vertexShader: /* glsl */ `
      #include <fog_pars_vertex>
      varying vec3 vW;
      void main() {
        vec4 w = modelMatrix * vec4(position, 1.0); vW = w.xyz;
        vec4 mvPosition = viewMatrix * w; gl_Position = projectionMatrix * mvPosition;
        #include <fog_vertex>
      }`,
    fragmentShader: /* glsl */ `
      #include <common>
      #include <fog_pars_fragment>
      uniform sampler2D uBanks; uniform vec3 uSky, uSun, uSunColor; uniform vec4 uWakes[4]; uniform float uTime, uNight; varying vec3 vW;
      ${NOISE}${SNOW}
      // Trains of waves from several sides, bent by noise so that no pattern repeats. Only their slope is needed. Short ones fade with the distance.
      vec2 train(vec2 p, vec2 dir, float size, float speed) { return dir * size * cos(dot(p, dir) * size + uTime * speed); }
      vec2 slope(vec4 n) { return (n.ba - 0.5) * 3.0; }
      void main() {
        vec2 p = vW.xz, bank = texture2D(uBanks, vec2(p.x / 420.0 + 0.5, 0.5)).rg;
        float shore = max(0.0, min(p.y - bank.x, bank.y - p.y)), w = pixel(p), foam = 0.0;
        vec4 long4 = vn4(p * vec2(0.8, 1.7) + vec2(uTime * 0.35, 0.0), 1.7), bend = vn4(p * 0.9 + vec2(0.11, -0.09) * uTime, 0.9);
        float broad = fbm(p * vec2(0.09, 0.22) + uTime * 0.015, 0.22), gust = 0.45 + 0.9 * smoothstep(0.25, 0.75, broad), k = 0.3 * exp(-w * 5.0);
        vec2 q0 = p + 0.55 * bend.rb, rise = slope(long4) * vec2(0.8, 1.7) * 0.42;
        if (w < 0.4) rise += (train(q0, vec2(0.37, 0.93), 5.2, 1.1) + train(q0, vec2(-0.51, 0.86), 6.9, 1.4) + train(q0, vec2(0.83, 0.56), 8.3, 1.3)) * 0.025 * gust * (1.0 - smoothstep(0.1, 0.4, w));
        if (w < 0.12 && uDetail > 0.0) rise += (slope(vn4(q0 * 9.0 + uTime * vec2(0.5, 0.7), 9.0)) * 0.675 + slope(vn4(q0 * 19.0 - uTime * vec2(0.8, 0.6), 19.0)) * 0.61) * gust * (1.0 - smoothstep(0.03, 0.12, w));
        vec2 swell = vec2(0.0); float calmed = 0.0, milk = 0.0, relief = 1.0;
        for (int i = 0; i < 4; i++) {
          float len = uWakes[i].w, dir = uWakes[i].z, back = (uWakes[i].x - p.x) * dir, age = back / max(len, 0.01);
          if (len <= 0.0 || age < -0.06 || age > 15.0) continue;
          // The way behind the boat follows its lane, so the wake bends with the river
          float side = p.y - mix(bank.x, bank.y, 0.5 + 0.125 * dir), Y = abs(side), beam = 0.14 * len;
          if (Y > back * 0.46 + len * 0.4) continue;
          float grow = uWakes[i].y, X = max(back, 0.0) + 0.05 * len, last = grow * (1.0 - smoothstep(8.0, 15.0, age));
          // Ship waves after Kelvin: at every point two trains meet, one runs across the way and one runs away from it. Both end at a wedge of 19.5 degrees.
          float K = 9.6 / sqrt(len), q = 1.0 - 8.0 * Y * Y / (X * X), r = sqrt(max(q, 0.0)), t1 = (1.0 + r) * X / (4.0 * Y + 0.002), t2 = 2.0 * Y / (X * (1.0 + r));
          float s1 = sqrt(1.0 + t1 * t1), s2 = sqrt(1.0 + t2 * t2), p1 = K * (X - Y * t1) * s1 + 0.9 * (bend.g - 0.5), p2 = K * (X - Y * t2) * s2;
          float edge = smoothstep(-0.28, 0.06, q), high = last * edge * smoothstep(0.0, 0.3, age) / sqrt(1.0 + 0.7 * age), cusp = 0.62 / sqrt(0.2 + r);
          float a1 = high * cusp * (1.0 - smoothstep(1.1, 3.4, t1)) * exp(-w * K * s1 * 0.5), a2 = high * cusp * 0.4 * exp(-w * K * s2 * 0.5);
          vec2 up = a1 * cos(p1) * vec2(1.0, -t1) + a2 * cos(p2) * vec2(1.0, -t2);
          swell += 0.3 * up * vec2(-dir, side < 0.0 ? -1.0 : 1.0);
          // Spray on the crests of the outer waves, only near the boat
          float f = 1.0 / sqrt(len), lace = 0.42 * vn(p * vec2(6.0, 8.0) * f, 8.0 * f) + 0.34 * vn(p * 19.0 * f + 3.0, 19.0 * f) + 0.24 * vn(p * 45.0 * f, 45.0 * f);
          foam += smoothstep(0.1, 1.0, sin(p1)) * a1 * exp(-age * 0.85) * smoothstep(0.36, 0.78, lace) * 1.25;
          // Water that the propeller has stirred: dense foam at the stern, later torn rags, last a smooth stripe
          float past = age - 0.9, sway = side + 0.1 * len * (vn(p * 1.5 / len, 1.5) - 0.5) * smoothstep(0.3, 3.0, past), wide = beam * (0.72 + 0.42 * sqrt(max(past, 0.0)));
          float core = (1.0 - smoothstep(0.55, 1.15, abs(sway) / wide)) * smoothstep(-0.06, 0.05, past) * last, fresh = exp(-max(past, 0.0) * 0.62);
          float roll = exp(-pow((abs(sway) / wide - 0.62) * 4.0, 2.0)) * smoothstep(-0.02, 0.2, past) * last, rags = lace + 0.1 * roll + 0.12 * core - 0.08, rim = abs(sway) / wide, open = 0.5 - 0.3 * fresh + 0.3 * rim * rim;
          foam += max(core, 0.8 * roll) * smoothstep(open, open + 0.36, rags) * (0.3 + 0.6 * fresh);
          relief = mix(relief, 0.72 + 0.6 * lace, core);
          milk = max(milk, core * exp(-max(past, 0.0) * 0.3)); calmed = max(calmed, core * exp(-max(past, 0.0) * 0.12));
          // Froth along the hull, thrown up most at the bow
          float hull = beam * sqrt(clamp(age * 3.5, 0.0, 1.0)), skirt = 1.0 - smoothstep(0.0, 0.035 * len * (1.5 - clamp(age, 0.0, 1.0)), Y - hull);
          foam += skirt * step(age, 1.0) * smoothstep(-0.05, 0.02, age) * grow * smoothstep(0.22, 0.72, lace) * 0.8;
        }
        rise *= 1.0 - 0.6 * calmed;
        vec3 nrm = normalize(vec3(-swell.x - rise.x * k, 1.0, -swell.y - rise.y * k));
        vec3 v = normalize(cameraPosition - vW);
        float fres = 0.05 + 0.95 * pow(1.0 - max(dot(nrm, v), 0.0), 4.0);
        // Shallow water at the banks is lighter and shows the sandy ground
        float deep = 1.0 - exp(-shore * (0.62 + 0.3 * broad));
        vec3 body = mix(vec3(0.15, 0.27, 0.22), mix(vec3(0.012, 0.075, 0.115), vec3(0.018, 0.115, 0.15), broad), deep);
        body += vec3(0.015, 0.05, 0.05) * smoothstep(0.35, 0.8, long4.r);
        body += vec3(0.05, 0.15, 0.15) * milk;
        vec3 day = mix(vec3(1.0), vec3(0.05, 0.1, 0.17), uNight);
        vec3 col = mix(body * day, uSky * (0.9 + 0.25 * nrm.x), clamp(fres, 0.0, 1.0));
        vec3 r = reflect(-v, nrm), s = normalize(uSun);
        col += uSunColor * (pow(max(dot(r, s), 0.0), 260.0) * 2.2 + pow(max(dot(r, s), 0.0), 26.0) * 0.12);
        // Foam that washes against the banks
        if (shore < 0.6 + w && w < 0.7) {
          float wash = shore - 0.1 - 0.09 * sin(uTime * 0.7 + p.x * 0.9) - 0.16 * vn(p * vec2(1.7, 2.5) + uTime * 0.12, 2.5);
          foam += (1.0 - smoothstep(0.0, 0.07 + w, abs(wash))) * (0.35 + 0.65 * vn(p * 8.0 + uTime * 0.2, 8.0)) * (1.0 - smoothstep(0.2, 0.7, w));
        }
        col = mix(col, vec3(0.78, 0.85, 0.86) * relief * (1.0 - 0.93 * uNight), clamp(foam, 0.0, 0.85));
        // A rim of ice with snow on it, open water in the middle
        if (uSnow > 0.0 && shore < 0.76) {
          float n = 0.6 * vn(p * 1.6, 1.6) + 0.4 * vn(p * 5.0 + 3.0, 5.0), rim = 0.12 + 0.62 * n - shore, sheet = smoothstep(0.0, 0.02 + w, rim) * uSnow, crack = 1.0 - smoothstep(0.0, 0.03 + w, abs(vn(p * 2.3 + 9.0, 2.3) - 0.5));
          vec3 ice = mix(vec3(0.42, 0.56, 0.64), snowTone(n), smoothstep(0.05, 0.3, rim + 0.2 * n)) * (1.0 - 0.3 * crack);
          col = mix(col, ice * mix(vec3(0.95), vec3(0.09, 0.12, 0.2), uNight), sheet * 0.92);
        }
        // Windows and lamps of the embankment draw broken streaks over the water
        if (uNight > 0.01) {
          float a = p.x * 3.1 + nrm.x * 1.6, dash = smoothstep(0.35, 0.8, vn(vec2(p.x * 3.0, p.y * 5.0 + uTime * 0.6), 5.0));
          float lamp = smoothstep(0.6, 0.95, vn(vec2(a, 7.5), 3.1)) * exp(-max(p.y - bank.x, 0.0) * 0.55) + smoothstep(0.6, 0.95, vn(vec2(a, 21.5), 3.1)) * exp(-max(bank.y - p.y, 0.0) * 0.55);
          col += mix(vec3(1.0, 0.6, 0.26), vec3(0.55, 0.72, 1.0), smoothstep(0.58, 0.72, vn(vec2(p.x * 0.45, 3.5), 0.45))) * lamp * (0.25 + 0.75 * dash) * uNight * 0.42;
        }
        gl_FragColor = vec4(col, 1.0);
        #include <tonemapping_fragment>
        #include <colorspace_fragment>
        #include <fog_fragment>
      }`,
  });
  m.addEventListener("dispose", () => texture.dispose());
  return m;
}
