import { hash01 } from "@/sim/rng";

/** Smooth noise in 0..1 for shapes that are built once. The shaders below have their own copy for colours. */
export function noise(x: number, z: number, salt = 0) {
  const ix = Math.floor(x), iz = Math.floor(z), fx = x - ix, fz = z - iz, u = fx * fx * (3 - 2 * fx), v = fz * fz * (3 - 2 * fz);
  const h = (a: number, b: number) => hash01(ix + a, iz + b, salt, 77);
  return (h(0, 0) * (1 - u) + h(1, 0) * u) * (1 - v) + (h(0, 1) * (1 - u) + h(1, 1) * u) * v;
}
export const smooth = (a: number, b: number, x: number) => { const t = Math.min(1, Math.max(0, (x - a) / (b - a))); return t * t * (3 - 2 * t); };

export const NOISE = /* glsl */ `
float nh(vec2 p) { p = fract(p * vec2(123.34, 456.21)); p += dot(p, p + 45.32); return fract(p.x * p.y); }
float vn(vec2 p) { vec2 i = floor(p), f = fract(p); f = f * f * (3.0 - 2.0 * f); return mix(mix(nh(i), nh(i + vec2(1.0, 0.0)), f.x), mix(nh(i + vec2(0.0, 1.0)), nh(i + vec2(1.0, 1.0)), f.x), f.y); }
float fbm(vec2 p) { return 0.55 * vn(p) + 0.29 * vn(p * 2.03 + 11.3) + 0.16 * vn(p * 4.1 + 5.7); }`;

/**
 * Dry steppe that turns into sand. The same function colours free land inside the city and everything around it, so there is no border.
 * sand: 0 grass, 1 sand. w: size of a pixel on the ground, it fades details that are too small to see. ripple: slope of the wind ripples.
 */
export const LAND = /* glsl */ `
vec3 landColor(vec2 p, float sand, float w, out vec2 ripple) {
  float a = fbm(p * 0.13), b = fbm(p * 0.47 + 7.0), c = vn(p * 2.3);
  float mid = 1.0 - smoothstep(0.1, 0.45, w), fine = 1.0 - smoothstep(0.012, 0.06, w);
  float grain = mix(0.5, 0.6 * vn(p * 17.0) + 0.4 * vn(p * 41.0), fine);
  vec3 grass = mix(vec3(0.27, 0.262, 0.12), vec3(0.135, 0.205, 0.066), smoothstep(0.34, 0.66, a * 0.6 + b * 0.4));
  grass *= 0.86 + 0.28 * mix(0.5, c, mid);
  // Blades: short strokes that are only visible close to the ground
  grass *= 1.0 + 0.55 * fine * (vn(p * vec2(55.0, 19.0)) - 0.5);
  vec3 soil = vec3(0.285, 0.205, 0.12) * (0.9 + 0.2 * c);
  grass = mix(grass, soil, smoothstep(0.6, 0.72, b) * 0.8);
  float s = smoothstep(0.4, 0.62, sand + (b - 0.5) * 0.7 + (a - 0.5) * 0.55 + (c - 0.5) * 0.12 * mid);
  vec3 dune = mix(vec3(0.47, 0.335, 0.175), vec3(0.4, 0.275, 0.14), smoothstep(0.3, 0.7, a));
  float warp = p.x * 0.82 + p.y * 0.57 + 1.5 * vn(p * 0.32) + 0.3 * vn(p * 1.3), wave = warp * 13.0, show = s * (1.0 - smoothstep(0.03, 0.14, w));
  dune *= 1.0 + 0.09 * show * sin(wave) + 0.1 * (b - 0.5);
  ripple = vec2(0.82, 0.57) * cos(wave) * 0.2 * show * (0.4 + 0.6 * smoothstep(0.35, 0.6, a));
  vec3 col = mix(grass, dune, s);
  return col * (0.86 + 0.28 * grain);
}`;
