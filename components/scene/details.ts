import { hash01 } from "@/sim/rng";
import type { Kind } from "@/sim/catalog";
import { Style, type Pen } from "./parts";

/** What turns a block into a building: storeys, corners, doors, shop fronts, machines on the roof, yards. Fine things (2) are only drawn close to the camera. */
const STEEL = 0x8d969e, DARK = 0x3a4149, PALE = 0xd9dcdd, WHITE = 0xf1f2f0, LEAF = 0x47703c, STONE = 0xa9a49a;
export const ASPHALT = 0x565c63, PAVING = 0xb9b2a4, LAWN = 0x6f9455, KERB = 0xc9c6be;
const SHOPS = [0xc8453b, 0x2f7d6b, 0xe0a13a, 0x33628f, 0xd06f93, 0x6d4f8c, 0x3c8a4c, 0x2c343d];

/** Level ground under and around a building. */
export const floor = ({ box }: Pen, x: number, z: number, sx: number, sz: number, color = PAVING, style = Style.Paving, y = 0) => box(x, y, z, sx, 0.016, sz, color, style);

export interface Wall { ledges?: number; ledge?: number; fins?: number; fin?: number; corners?: number; crown?: number; base?: number; plant?: boolean }
/** A body with windows and real relief: bands between storeys, ribs, corners, a base and an edge around the roof. */
export function shaft(pen: Pen, x: number, y: number, z: number, sx: number, h: number, sz: number, color: number, style: Style, o: Wall = {}) {
  const { box } = pen, top = y + h;
  box(x, y, z, sx, h, sz, color, style);
  if (o.base !== undefined) box(x, y, z, sx + 0.05, 0.075, sz + 0.05, o.base);
  if (o.corners !== undefined) for (const a of [-1, 1]) for (const b of [-1, 1]) box(x + a * (sx / 2 - 0.03), y, z + b * (sz / 2 - 0.03), 0.095, h, 0.095, o.corners);
  if (o.ledges) for (let i = 1, n = Math.max(1, Math.round(h / o.ledges)); i < n; i++) box(x, y + (h * i) / n - 0.012, z, sx + 0.055, 0.028, sz + 0.055, o.ledge ?? PALE, 0, h / n < 0.5);
  if (o.fins) {
    const across = Math.max(1, Math.round(sx / o.fins)), along = Math.max(1, Math.round(sz / o.fins));
    for (const s of [-1, 1]) {
      for (let i = 0; i <= across; i++) box(x - sx / 2 + (sx * i) / across, y, z + s * (sz / 2 + 0.014), 0.024, h, 0.034, o.fin ?? PALE, 0, true);
      for (let i = 1; i < along; i++) box(x + s * (sx / 2 + 0.014), y, z - sz / 2 + (sz * i) / along, 0.034, h, 0.024, o.fin ?? PALE, 0, true);
    }
  }
  if (o.crown !== undefined) crown(pen, x, top, z, sx, sz, o.crown);
  if (o.plant) plant(pen, x, top + 0.02, z, sx, sz, Math.round(x * 11 + z * 5 + y));
}
/** Edge of a flat roof: a gravel floor inside a parapet with a metal cap. */
export function crown({ box }: Pen, x: number, y: number, z: number, sx: number, sz: number, color: number, high = 0.1) {
  box(x, y - 0.03, z, sx + 0.09, 0.05, sz + 0.09, color);
  for (const s of [-1, 1]) { box(x, y + 0.02, z + s * (sz / 2 + 0.01), sx + 0.06, high - 0.02, 0.04, color); box(x + s * (sx / 2 + 0.01), y + 0.02, z, 0.04, high - 0.02, sz + 0.06, color); }
}
/** Balcony with a floor, side walls and things that people keep on it. */
export function balcony({ box }: Pen, x: number, y: number, z: number, side: 1 | -1, rail: number, u: number) {
  box(x, y, z + side * 0.07, 0.38, 0.022, 0.16, 0xe8e6e0, 0, true); box(x, y + 0.02, z + side * 0.145, 0.38, 0.09, 0.012, rail, 0, true);
  for (const s of [-1, 1]) box(x + s * 0.185, y + 0.02, z + side * 0.075, 0.012, 0.09, 0.14, rail, 0, 2);
  if (u < 0.3) { box(x, y + 0.11, z + side * 0.145, 0.36, 0.15, 0.008, 0x9fc3d4, 0, 2); box(x, y + 0.255, z + side * 0.075, 0.38, 0.014, 0.16, 0xe8e6e0, 0, 2); }
  else if (u < 0.55) for (let i = 0; i < 3; i++) box(x - 0.1 + i * 0.1, y + 0.1, z + side * 0.13, 0.06, 0.03, 0.03, [0xd8647a, 0x5c8a48, 0xe8c25a][i], 0, 2);
  else if (u < 0.7) { box(x + 0.08, y + 0.02, z + side * 0.07, 0.07, 0.07, 0.07, 0xc65b45, 0, 2); }
}
/** Air conditioning: a cabinet with louvres and two fans. */
export function cooler({ add, box }: Pen, x: number, y: number, z: number, s = 1, turn = 0) {
  const a = Math.cos(turn), b = -Math.sin(turn);
  box(x, y, z, 0.34 * s, 0.03, 0.18 * s, DARK, 0, true, turn);
  box(x, y + 0.025, z, 0.32 * s, 0.13 * s, 0.16 * s, 0xb9c0c5, Style.Roller, true, turn);
  for (const k of [-0.08, 0.08]) { add("cyl", x + k * s * a, y + 0.025 + 0.13 * s, z + k * s * b, 0.12 * s, 0.018, 0.12 * s, 0x5a636b, { detail: true }); add("cyl", x + k * s * a, y + 0.03 + 0.13 * s, z + k * s * b, 0.045 * s, 0.018, 0.045 * s, PALE, { detail: 2 }); }
}
/** Machines on a roof: stair house with a door, coolers, ducts, hatches, a mast and a dish. */
export function plant(pen: Pen, x: number, y: number, z: number, sx: number, sz: number, n = 0) {
  const { add, box, r } = pen, u = (k: number) => r(400 + n * 7 + k), long = sx > sz;
  if (Math.min(sx, sz) > 0.7) {
    const hx = x + (u(0) - 0.5) * sx * 0.3, hz = z - sz * 0.18;
    box(hx, y, hz, 0.36, 0.22, 0.28, 0xc3c6c7); box(hx, y + 0.22, hz, 0.4, 0.02, 0.32, DARK, 0, true); box(hx - 0.07, y, hz + 0.145, 0.09, 0.17, 0.01, 0x5b6670, 0, true); box(hx + 0.08, y + 0.08, hz + 0.145, 0.1, 0.07, 0.01, 0x55606a, Style.Roller, 2);
  }
  const many = Math.min(4, Math.max(1, Math.round(sx * sz * 1.1)));
  for (let i = 0; i < many; i++) { const t = (i + 0.5) / many - 0.5; cooler(pen, x + (long ? t * sx * 0.8 : sx * 0.24), y, z + (long ? sz * 0.25 : t * sz * 0.75), 0.8 + 0.3 * u(i + 1), long ? 0 : Math.PI / 2); }
  if (long) box(x, y + 0.03, z + sz * 0.05, sx * 0.62, 0.05, 0.07, 0xaab2b8, 0, true); else box(x - sx * 0.08, y + 0.03, z, 0.07, 0.05, sz * 0.55, 0xaab2b8, 0, true);
  add("cyl", x - sx * 0.36, y, z + sz * 0.34, 0.012, 0.5, 0.012, STEEL, { detail: true }); for (let i = 0; i < 3; i++) box(x - sx * 0.36, y + 0.28 + i * 0.07, z + sz * 0.34, 0.16 - i * 0.04, 0.007, 0.007, STEEL, 0, 2);
  add("dome", x + sx * 0.36, y + 0.1, z - sz * 0.3, 0.13, 0.05, 0.13, WHITE, { rx: 0.9, detail: true }); add("cyl", x + sx * 0.36, y, z - sz * 0.3, 0.014, 0.1, 0.014, STEEL, { detail: true });
}
/** Glazed entrance of a large building: doors, side panes, a roof on posts, steps, a mat, bollards and two planters. */
export function lobby(pen: Pen, x: number, z: number, color: number, w = 0.7, y = 0.016) {
  const { add, box } = pen;
  box(x, y, z + 0.015, w, 0.36, 0.05, 0x343b42, 0, true);
  for (const s of [-1, 1]) { box(x + s * w * 0.13, y + 0.02, z + 0.04, w * 0.22, 0.27, 0.012, 0x9cc3d6, Style.Bare, true); box(x + s * w * 0.37, y + 0.02, z + 0.04, w * 0.18, 0.27, 0.012, 0x7faabd, Style.Bare, true); box(x + s * 0.025, y + 0.1, z + 0.055, 0.008, 0.1, 0.012, PALE, 0, 2); }
  box(x, y + 0.36, z + 0.17, w + 0.22, 0.035, 0.36, color); box(x, y + 0.355, z + 0.345, w + 0.23, 0.05, 0.014, WHITE, 0, true);
  for (const s of [-1, 1]) {
    add("cyl", x + s * (w / 2 + 0.05), y, z + 0.31, 0.026, 0.36, 0.026, STEEL, { detail: true });
    planter(pen, x + s * (w / 2 + 0.2), z + 0.12, 0.15, 0.15);
  }
  box(x, 0, z + 0.2, w + 0.14, 0.032, 0.4, STONE, 0, true); box(x, 0.032, z + 0.14, w * 0.5, 0.004, 0.16, DARK, 0, 2);
}
export function planter({ add, box }: Pen, x: number, z: number, sx = 0.3, sz = 0.14, y = 0) {
  box(x, y, z, sx, 0.065, sz, 0x6b7076, 0, true); box(x, y + 0.055, z, sx * 0.86, 0.05, sz * 0.8, LEAF, 0, true);
  for (let i = 0, n = Math.max(1, Math.round(sx / 0.12)); i < n; i++) add("dome", x + ((i + 0.5) / n - 0.5) * sx * 0.9, y + 0.08, z, 0.1, 0.08, 0.1, i % 2 ? 0x5c8a48 : LEAF, { detail: 2 });
}
export function flag({ add, box }: Pen, x: number, z: number, color: number, h = 0.95, y = 0) {
  add("cyl", x, y, z, 0.018, h, 0.018, PALE, { detail: true }); add("dome", x, y + h, z, 0.035, 0.03, 0.035, 0xe7b53c, { detail: 2 });
  box(x + 0.14, y + h - 0.2, z, 0.26, 0.16, 0.01, color, Style.Bare, true); box(x + 0.14, y + h - 0.13, z, 0.265, 0.025, 0.014, WHITE, Style.Bare, 2);
}
export function hedge({ box }: Pen, x: number, z: number, sx: number, sz: number, h = 0.11) { box(x, 0, z, sx, h, sz, LEAF, 0, true); box(x, h, z, sx * 0.94, 0.012, sz * 0.8, 0x5c8a48, 0, 2); }
export function lampPost({ add, box }: Pen, x: number, z: number) { add("cyl", x, 0, z, 0.02, 0.46, 0.02, DARK, { detail: true }); box(x, 0.46, z, 0.12, 0.016, 0.045, DARK, 0, true); box(x, 0.452, z, 0.1, 0.008, 0.035, 0xfff1cf, Style.Lamp, true); }
export function ladder({ box }: Pen, x: number, y: number, z: number, h: number) { for (const s of [-1, 1]) box(x + s * 0.026, y, z, 0.008, h, 0.008, STEEL, 0, true); for (let i = 1, n = Math.round(h / 0.07); i < n; i++) box(x, y + i * 0.07, z, 0.05, 0.006, 0.006, STEEL, 0, 2); }
/** Fence of posts and two rails around a rectangle. gate: x and width of the opening in the front. */
export function railing({ box }: Pen, x: number, z: number, sx: number, sz: number, color: number, h = 0.16, gate?: [number, number]) {
  const rail = (cx: number, cz: number, a: number, b: number) => { if (a > 0 && b > 0) for (const y of [h * 0.35, h - 0.015]) box(cx, y, cz, a, 0.012, b, color, 0, true); }, t = 0.012, front = z + sz / 2;
  rail(x, z - sz / 2, sx, t); rail(x - sx / 2, z, t, sz); rail(x + sx / 2, z, t, sz);
  if (gate) { const l = gate[0] - gate[1] / 2 - x + sx / 2, r = x + sx / 2 - gate[0] - gate[1] / 2; rail(x - sx / 2 + l / 2, front, l, t); rail(x + sx / 2 - r / 2, front, r, t); for (const s of [-1, 1]) { box(gate[0] + (s * gate[1]) / 2, 0, front, 0.045, h + 0.06, 0.045, STONE, 0, true); box(gate[0] + (s * gate[1]) / 2, h + 0.06, front, 0.06, 0.015, 0.06, PALE, 0, 2); } } else rail(x, front, sx, t);
  const open = (px: number, pz: number) => gate && Math.abs(pz - front) < 0.01 && Math.abs(px - gate[0]) < gate[1] / 2;
  for (let i = 0, n = Math.max(1, Math.round(sx / 0.24)); i <= n; i++) for (const s of [-1, 1]) { const px = x - sx / 2 + (sx * i) / n, pz = z + (s * sz) / 2; if (!open(px, pz)) box(px, 0, pz, 0.016, h, 0.016, color, 0, true); }
  for (let i = 1, n = Math.max(1, Math.round(sz / 0.24)); i < n; i++) for (const s of [-1, 1]) box(x + (s * sx) / 2, 0, z - sz / 2 + (sz * i) / n, 0.016, h, 0.016, color, 0, true);
}
/** A row of small shops in the ground floor: panes, a sign and an awning for each. side: which way they look, along x or z. */
export function boutiques(pen: Pen, x: number, z: number, long: number, face: 0 | 1 | 2 | 3, n = Math.max(1, Math.round(long / 0.62)), seed = 0) {
  const { box, r } = pen, along = face % 2 === 0, out = face < 2 ? 1 : -1;
  const put = (a: number, y: number, o: number, sa: number, sy: number, so: number, color: number, style: Style = 0, detail: boolean | 2 = true, tilt = 0) =>
    tilt ? pen.add("box", along ? x + a : x + out * o, y, along ? z + out * o : z + a, sa, sy, so, color, { style, detail, ry: (face * Math.PI) / 2, rx: tilt }) : box(along ? x + a : x + out * o, y, along ? z + out * o : z + a, along ? sa : so, sy, along ? so : sa, color, style, detail);
  put(0, 0, 0.02, long, 0.3, 0.05, 0x4a5058, Style.Shop, false);
  put(0, 0.3, 0.03, long + 0.02, 0.03, 0.09, PALE);
  for (let i = 0; i < n; i++) {
    const w = long / n, a = ((i + 0.5) / n - 0.5) * long, c = SHOPS[Math.floor(r(300 + seed * 9 + i) * SHOPS.length)], d = SHOPS[Math.floor(r(310 + seed * 9 + i) * SHOPS.length)];
    put(a, 0.235, 0.055, w * 0.9, 0.06, 0.02, c, Style.Bare); put(a - w * 0.1, 0.252, 0.068, w * 0.4, 0.022, 0.006, WHITE, Style.Bare, 2);
    if (r(320 + seed * 9 + i) < 0.7) { put(a, 0.2, 0.12, w * 0.86, 0.012, 0.17, d, 0, true, 0.42); for (let k = 0; k < 3; k++) put(a + (k - 1) * w * 0.28, 0.203, 0.121, w * 0.13, 0.013, 0.172, WHITE, 0, 2, 0.42); }
    put(a + w * 0.3, 0.016, 0.048, 0.11, 0.19, 0.012, 0x20262c, 0, true); put(a + w * 0.3, 0.03, 0.055, 0.085, 0.165, 0.008, 0x8fb6c8, Style.Bare, 2);
  }
}
/** Loading gate with a frame, a shelter, a ramp, bumpers, a number and a lamp. */
export function dock({ add, box }: Pen, x: number, z: number, n: number, w = 0.36, h = 0.42) {
  box(x, 0.02, z + 0.006, w + 0.08, h + 0.05, 0.03, 0x2c3238, 0, true); box(x, 0.03, z + 0.018, w, h, 0.02, [0xd6d9db, 0xc8cdd1][n % 2], Style.Roller, true);
  box(x, h + 0.07, z + 0.09, w + 0.14, 0.02, 0.2, 0x5b6670, 0, true); box(x, 0, z + 0.14, w, 0.03, 0.26, 0x8f9295, 0, true);
  for (const s of [-1, 1]) { box(x + s * (w / 2 - 0.03), 0.02, z + 0.04, 0.035, 0.09, 0.03, 0x17191c, 0, 2); add("cyl", x + s * (w / 2 + 0.07), 0, z + 0.3, 0.03, 0.12, 0.03, 0xe7b53c, { detail: true }); }
  box(x, h + 0.1, z + 0.012, 0.09, 0.075, 0.012, 0x33628f, Style.Bare, true); box(x, h + 0.115, z + 0.02, 0.012 + 0.02 * (n % 2), 0.045, 0.006, WHITE, Style.Bare, 2);
}
/** Shipping container with ribs, corner posts and doors at one end. */
export function container({ box }: Pen, x: number, y: number, z: number, color: number, turned = false) {
  const long = 0.56, w = 0.215, h = 0.228, put = (a: number, yy: number, b: number, sa: number, sy: number, sb: number, c: number, style: Style = 0, detail: boolean | 2 = 2) => box(turned ? x + b : x + a, y + yy, turned ? z + a : z + b, turned ? sb : sa, sy, turned ? sa : sb, c, style, detail);
  put(0, 0, 0, long, h, w, color, Style.Ribs, false);
  for (const a of [-1, 1]) { for (const b of [-1, 1]) put((a * long) / 2, 0, (b * w) / 2, 0.018, h + 0.004, 0.018, color, 0, true); for (const yy of [0, h - 0.012]) put(0, yy, (a * w) / 2, long, 0.016, 0.012, color, 0, true); }
  for (const b of [-0.07, -0.028, 0.028, 0.07]) put(long / 2 + 0.006, 0.01, b, 0.006, h - 0.02, 0.007, PALE);
  put(long / 2 + 0.006, h * 0.45, 0.06, 0.004, 0.03, 0.06, WHITE); put(-long * 0.2, h * 0.55, w / 2 + 0.006, 0.17, 0.05, 0.003, WHITE);
}
export const SPACE = 0.25, DEEP = 0.46;
/** Asphalt with marked places. Cars are put on them by Street.tsx, see bays(). Places lie along x. */
export function parkingRow({ box }: Pen, x: number, z: number, n: number, deep = DEEP) {
  for (let i = 0; i <= n; i++) box(x + (i - n / 2) * SPACE, 0.0205, z, 0.016, 0.003, deep, 0xe9e9e4, Style.Bare, true);
}
type Bay = [x: number, z: number, turn: number];
const rowOf = (x: number, z: number, n: number): Bay[] => Array.from({ length: n }, (_, i) => [x + (i - (n - 1) / 2) * SPACE, z, Math.PI]);
/** Places for cars that belong to a building, in its own frame. The front looks along +z. */
export function bays(kind: Kind, variant: number): Bay[] {
  if (kind === "office") return rowOf(0.85, 1.2, 4);
  if (kind === "mall") return [...rowOf(-1.12, 1.24, 6), ...rowOf(1.12, 1.24, 6)];
  if (kind === "apartments") return variant === 0 ? rowOf(0.78, 1.24, 4) : variant === 1 ? rowOf(0, 1.24, 4) : [];
  if (kind === "techpark") return rowOf(1.05, 1.68, 6);
  if (kind === "factory") return rowOf(-1.2, 1.24, 5);
  if (kind === "hospital") return rowOf(1.2, 1.24, 4);
  return [];
}
export function marked(pen: Pen, kind: Kind, variant: number) {
  const list = bays(kind, variant);
  if (!list.length) return;
  for (let from = 0, i = 1; i <= list.length; i++) if (i === list.length || list[i][0] - list[i - 1][0] > SPACE * 1.1) { parkingRow(pen, (list[from][0] + list[i - 1][0]) / 2, list[from][1], i - from); from = i; }
}
/** Trees, tufts and small things differ from house to house. */
export const some = (seed: number, n: number, share: number) => hash01(seed, n, 401) < share;
