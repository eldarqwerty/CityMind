import * as THREE from "three";
import { hash01 } from "@/sim/rng";

/** Smooth noise in 0..1 for shapes that are built once. The shaders below have their own copy for colours. */
export function noise(x: number, z: number, salt = 0) {
  const ix = Math.floor(x), iz = Math.floor(z), fx = x - ix, fz = z - iz, u = fx * fx * (3 - 2 * fx), v = fz * fz * (3 - 2 * fz);
  const h = (a: number, b: number) => hash01(ix + a, iz + b, salt, 77);
  return (h(0, 0) * (1 - u) + h(1, 0) * u) * (1 - v) + (h(0, 1) * (1 - u) + h(1, 1) * u) * v;
}
export const smooth = (a: number, b: number, x: number) => { const t = Math.min(1, Math.max(0, (x - a) / (b - a))); return t * t * (3 - 2 * t); };

/**
 * Noise for the shaders, computed once. Red: smooth noise, 128 cells across. Green: three octaves, 32 cells. Blue and alpha: slope of the red one.
 * The mipmaps remove details that are smaller than a pixel.
 */
const SIZE = 512;
let texture: THREE.DataTexture | null = null;
export function noiseTexture() {
  if (texture) return texture;
  const data = new Uint8Array(SIZE * SIZE * 4), byte = (v: number) => Math.max(0, Math.min(255, Math.round(v * 255)));
  const grid = (cells: number, salt: number) => {
    const v = Float32Array.from({ length: cells * cells }, (_, i) => hash01(i % cells, Math.floor(i / cells), salt, 78));
    return (x: number, z: number, out: number[]) => {
      const ix = Math.floor(x), iz = Math.floor(z), fx = x - ix, fz = z - iz, u = fx * fx * (3 - 2 * fx), w = fz * fz * (3 - 2 * fz);
      const at = (a: number, b: number) => v[((iz + b) % cells) * cells + ((ix + a) % cells)], a = at(0, 0), b = at(1, 0), c = at(0, 1), d = at(1, 1), k = a - b - c + d;
      out[0] = a + (b - a) * u + (c - a) * w + k * u * w;
      out[1] = 6 * fx * (1 - fx) * (b - a + k * w); out[2] = 6 * fz * (1 - fz) * (c - a + k * u);
    };
  };
  const one = grid(128, 1), octaves = [grid(32, 2), grid(64, 3), grid(128, 4)], r = [0, 0, 0], q = [0, 0, 0];
  for (let y = 0, i = 0; y < SIZE; y++) for (let x = 0; x < SIZE; x++, i += 4) {
    const s = (x + 0.5) / SIZE, t = (y + 0.5) / SIZE;
    one(s * 128, t * 128, r);
    let sum = 0;
    octaves.forEach((o, k) => { o(s * (32 << k), t * (32 << k), q); sum += q[0] * [0.55, 0.29, 0.16][k]; });
    data[i] = byte(r[0]); data[i + 1] = byte(sum); data[i + 2] = byte(r[1] / 3 + 0.5); data[i + 3] = byte(r[2] / 3 + 0.5);
  }
  texture = new THREE.DataTexture(data, SIZE, SIZE, THREE.RGBAFormat);
  texture.wrapS = texture.wrapT = THREE.RepeatWrapping;
  texture.magFilter = THREE.LinearFilter; texture.minFilter = THREE.LinearMipmapLinearFilter;
  texture.generateMipmaps = true; texture.needsUpdate = true;
  return texture;
}

/** gL is the binary logarithm of the size of a pixel on the ground, f the cells per unit. Fixed levels allow calls inside branches. uDetail is 0 on the lowest quality. */
export const NOISE = /* glsl */ `
uniform sampler2D uNoise; uniform float uDetail;
float gL = 0.0;
vec4 vn4(vec2 q, float f) { return textureLod(uNoise, q / 128.0, gL + log2(f) + 2.0); }
float vn(vec2 q, float f) { return vn4(q, f).r; }
float fbm(vec2 q, float f) { return textureLod(uNoise, q / 32.0, gL + log2(f) + 4.0).g; }
float pixel(vec2 p) { float w = max(length(dFdx(p)), length(dFdy(p))); gL = log2(max(w, 1e-5)); return w; }`;

/**
 * Dry steppe that turns into sand. The same function colours free land inside the city and everything around it, so there is no border.
 * sand: 0 grass, 1 sand. w: size of a pixel on the ground, it fades details that are too small to see. ripple: slope of the wind ripples.
 */
export const LAND = /* glsl */ `
vec3 landColor(vec2 p, float sand, float w, out vec2 ripple) {
  float a = fbm(p * 0.13, 0.13), b = fbm(p * 0.47 + 7.0, 0.47), c = vn(p * 2.3, 2.3), fine = uDetail * (1.0 - smoothstep(0.012, 0.06, w)), grain = 0.5;
  float s = smoothstep(0.4, 0.62, sand + (b - 0.5) * 0.7 + (a - 0.5) * 0.55 + (c - 0.5) * 0.12);
  vec3 col = vec3(0.0);
  ripple = vec2(0.0);
  if (fine > 0.0) grain = mix(0.5, fbm(p * 13.0, 13.0), fine);
  if (s < 1.0) {
    vec3 grass = mix(vec3(0.27, 0.262, 0.12), vec3(0.135, 0.205, 0.066), smoothstep(0.34, 0.66, a * 0.6 + b * 0.4)) * (0.86 + 0.28 * c);
    // Blades: short strokes that are only visible close to the ground
    if (fine > 0.0) grass *= 1.0 + 0.55 * fine * (vn(p * vec2(55.0, 19.0), 55.0) - 0.5);
    col = mix(grass, vec3(0.285, 0.205, 0.12) * (0.9 + 0.2 * c), smoothstep(0.6, 0.72, b) * 0.8);
  }
  if (s > 0.0) {
    vec3 dune = mix(vec3(0.47, 0.335, 0.175), vec3(0.4, 0.275, 0.14), smoothstep(0.3, 0.7, a)) * (1.0 + 0.1 * (b - 0.5));
    float show = s * (1.0 - smoothstep(0.03, 0.14, w));
    if (show > 0.0) {
      float wave = (p.x * 0.82 + p.y * 0.57 + 1.9 * fbm(p * 0.32, 0.32)) * 13.0;
      dune *= 1.0 + 0.09 * show * sin(wave);
      ripple = vec2(0.82, 0.57) * cos(wave) * 0.2 * show * (0.4 + 0.6 * smoothstep(0.35, 0.6, a));
    }
    col = mix(col, dune, s);
  }
  return col * (0.86 + 0.28 * grain);
}`;
