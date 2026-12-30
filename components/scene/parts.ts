import { CATALOG, type Kind } from "@/sim/catalog";
import { hash01 } from "@/sim/rng";
import { ASPHALT, balcony, boutiques, container, crown, dock, flag, floor, hedge, KERB, ladder, lampPost, LAWN, lobby, marked, plant, planter, railing, shaft } from "./details";
import { bench, entrance, houseParts, playground, rooftop } from "./houses";
import { parkParts, schoolParts } from "./play";
import { siteParts } from "./sites";

/** What the renderer needs to know about one object. Both the 3D scene and the 2D map draw this list. */
export interface SceneBuilding {
  id: string; kind: Kind; x: number; z: number; w: number; d: number; rot: number; district: number;
  height: number; variant: number; seed: number; level: number;
  /** 0..1, below 1 while under construction */
  progress: number;
  disabled: boolean;
}
export type Geo = "box" | "prism" | "cyl" | "cool" | "dome" | "cone" | "hip" | "tree" | "spruce";
/** Surfaces drawn by the shader. Bare: the same as plain, but no snow stays on it. */
export const enum Style { Bare = -1, Plain, Residential, Glass, Bands, Industrial, Scaffold, Ribs, Roller, Shop, Paving, Lamp }
/** true: drawn near the camera, 2: only close to it. */
export type Detail = boolean | 2;
export interface Part {
  geo: Geo; x: number; y: number; z: number; sx: number; sy: number; sz: number;
  ry: number; rx: number; color: number; style: Style; detail: Detail;
  /** what comes out of the top of a chimney */
  smoke?: "dark" | "steam" | "flame";
  /** drawn by Outskirts.tsx because it moves */
  move?: "beam"; phase?: number;
}
interface Extra { style?: Style; detail?: Detail; ry?: number; rx?: number; smoke?: Part["smoke"]; move?: "beam"; phase?: number }
/** Tools for composing a building out of simple shapes. The middle of the footprint is 0, the ground is 0. */
export interface Pen {
  add: (geo: Geo, x: number, y: number, z: number, sx: number, sy: number, sz: number, color: number, o?: Extra) => void;
  box: (x: number, y: number, z: number, sx: number, sy: number, sz: number, color: number, style?: Style, detail?: Detail, ry?: number) => void;
  tree: (x: number, z: number, s?: number) => void;
  /** the same number for the same object and n */
  r: (n: number) => number;
  pick: <T>(list: T[], n?: number) => T;
}

const WALLS = [0xe9e2d6, 0xd9cfc1, 0xcfd6dc, 0xe3d3bd, 0xc9b8a6, 0xdfe3e6], ACCENTS = [0xc06a4a, 0x3f7f8c, 0xd9a441, 0x5a7f5f, 0x7a5f8f];
const ROOFS = [0xa9563f, 0x8d4a3a, 0x5a6472, 0x6f4e3f];
const GLASS = [0x7f9fbf, 0x6d8aa8, 0x8fb0c4, 0x5f7f9c, 0x93a7b8];
const CONCRETE = 0xb9bec5, DARK = 0x77808a, WHITE = 0xf2f4f6, GRASS = 0x5f8f55, YELLOW = 0xe7b53c;

const small = { detail: true };
function penFor(seed: number, out: Part[]): Pen {
  const r = (n: number) => hash01(seed, n);
  const add: Pen["add"] = (geo, x, y, z, sx, sy, sz, color, o = {}) =>
    out.push({ geo, x, y, z, sx, sy, sz, color, style: o.style ?? Style.Plain, detail: o.detail ?? false, ry: o.ry ?? 0, rx: o.rx ?? 0, ...(o.smoke ? { smoke: o.smoke } : {}), ...(o.move ? { move: o.move, phase: o.phase } : {}) });
  return {
    add, r, pick: (list, n = 0) => list[Math.floor(r(90 + n) * list.length)],
    box: (x, y, z, sx, sy, sz, color, style = Style.Plain, detail = false, ry = 0) => add("box", x, y, z, sx, sy, sz, color, { style, detail, ry }),
    tree: (x, z, s = 0.8) => add("tree", x, 0.04, z, s, s, s, 0xffffff, small),
  };
}
/** Parts of something that is not a building of the simulation. */
export function composed(seed: number, draw: (pen: Pen) => void): Part[] { const out: Part[] = []; draw(penFor(seed, out)); return out; }

export function partsFor(b: SceneBuilding): Part[] {
  const out: Part[] = [], pen = penFor(b.seed, out), { add, box, tree, r, pick } = pen;
  const [w, d] = CATALOG[b.kind].size;
  const accent = pick(ACCENTS, 5), rail = r(77) < 0.4 ? 0x9fb7c4 : r(78) < 0.5 ? accent : 0xb9c0c6;
  const balconies = (x: number, z: number, sx: number, h: number, side: 1 | -1, from = 1) => {
    const floors = Math.min(24, Math.floor(h / 0.3)), cols = Math.max(1, Math.floor(sx / 0.75));
    for (let f = from; f < floors; f++) for (let c = 0; c < cols; c++) balcony(pen, x + (c - (cols - 1) / 2) * (sx / cols), f * 0.3 + 0.01, z, side, rail, r(500 + f * 7 + c));
  };
  const h = b.height * (1 + 0.18 * (b.level - 1));

  if (b.progress < 1) {
    box(0, 0, 0, w - 0.25, 0.06, d - 0.25, 0x8a7a63);
    const g = Math.max(0.25, h * Math.min(1, b.progress * 1.15));
    if (b.progress > 0.08 && b.kind !== "park" && b.kind !== "solar") box(0, 0.06, 0, w - 0.9, g, d - 0.9, 0xa9a59c, Style.Scaffold);
    const mast = Math.max(2.2, h + 1.4), px = w / 2 - 0.3, pz = -d / 2 + 0.3;
    box(px, 0, pz, 0.12, mast, 0.12, YELLOW);
    box(px - 0.75, mast, pz + 0.3, 2.3, 0.09, 0.09, YELLOW, 0, false, 0.45);
    box(px + 0.42, mast - 0.18, pz - 0.2, 0.26, 0.26, 0.2, 0x59616b);
    box(px - 1.4, mast * 0.55, pz + 0.62, 0.02, mast * 0.45, 0.02, 0xcfd4da, 0, true);
    for (let i = 0; i < 4; i++) box(-w / 2 + 0.4 + i * 0.35, 0.06, d / 2 - 0.35, 0.22, 0.16, 0.4, pick([0x4f7fb5, 0xb5683e, 0x8a8f96], i), 0, true);
    return out;
  }

  switch (b.kind) {
    case "house": houseParts(pen, h, b.variant); break;
    case "apartments": {
      const c = pick(WALLS), c2 = pick(WALLS, 3), s = Style.Residential, shops = r(6) < 0.6;
      floor(pen, 0, 0, 3, 3, LAWN, Style.Plain);
      const slab = (x: number, z: number, sx: number, sz: number, sh: number, col = c) => {
        shaft(pen, x, 0, z, sx, sh, sz, col, s, { corners: 0xe6e3da, base: 0x8d8a84, ledges: 1.2, ledge: 0xe6e3da });
        box(x, sh, z, sx + 0.08, 0.05, sz + 0.08, DARK);
        rooftop(pen, x, sh + 0.05, z, sx, sz, Math.round(x * 7 + z * 3) & 7);
        plant(pen, x, sh + 0.05, z, sx * 0.8, sz * 0.8, Math.round(x * 5 + z * 9) & 7);
        // Air conditioners hang beside some windows
        for (let i = 0, n = Math.round(sh * 2); i < n; i++) if (r(540 + i) < 0.7) { const f = 1 + Math.floor(r(560 + i) * (sh / 0.3 - 1.5)), side = i % 2 ? 1 : -1; box(x + (r(580 + i) - 0.5) * sx * 0.8, f * 0.3 + 0.02, z + side * (sz / 2 + 0.03), 0.075, 0.055, 0.05, 0xe4e6e6, Style.Roller, 2); }
      };
      /** Coloured strip with the windows of the staircase over a door. */
      const stairs = (x: number, z: number, sh: number) => { box(x, 0, z, 0.36, sh + 0.12, 0.05, accent, Style.Bands); entrance(pen, x, z + 0.025, accent); };
      const path = (x: number, z: number, sx: number, sz: number) => box(x, 0.012, z, sx, 0.012, sz, 0xc3b8a4, Style.Paving);
      if (b.variant === 0) {
        slab(0, -0.85, 2.6, 0.85, h); slab(-0.88, 0.45, 0.85, 1.7, h * 0.72, c2); balconies(0.42, -0.42, 1.5, h, 1); stairs(-0.2, -0.41, h);
        box(0.78, 0, 1.22, 1.3, 0.016, 0.52, ASPHALT); playground(pen, 0.72, 0.55); bench(pen, 0.2, 0.25); path(0.35, 0.05, 1.7, 0.16); path(0.02, 0.62, 0.16, 1.3); hedge(pen, 0.78, 0.93, 1.2, 0.07);
        if (shops) boutiques(pen, -0.88, 1.3, 0.84, 0, 2, 1); for (let f = 1; f * 0.3 < h * 0.72 - 0.2; f++) balcony(pen, -0.88, f * 0.3 + 0.01, 1.3, 1, rail, r(700 + f));
      } else if (b.variant === 1) {
        slab(0, -0.9, 2.6, 0.75, h); slab(-0.95, 0.35, 0.7, 1.75, h * 0.8); slab(0.95, 0.35, 0.7, 1.75, h * 0.8); balconies(-0.3, -0.52, 0.6, h, 1); stairs(0.25, -0.51, h);
        box(0, 0, 1.23, 1.1, 0.016, 0.5, ASPHALT); playground(pen, 0, 0.45); bench(pen, -0.35, -0.05); path(0, 0.02, 1.1, 0.14); path(0.25, -0.2, 0.16, 0.4); hedge(pen, 0, 0.93, 0.9, 0.07);
        for (const x of [-0.95, 0.95]) { if (shops) boutiques(pen, x, 1.225, 0.69, 0, 1, x > 0 ? 2 : 1); for (let f = 1; f * 0.3 < h * 0.8 - 0.2; f++) balcony(pen, x, f * 0.3 + 0.01, 1.225, 1, rail, r(700 + f)); }
      } else if (b.variant === 2) {
        slab(-0.75, 0, 0.85, 2.5, h, c2); slab(0.75, 0, 0.85, 2.5, h * 0.86); entrance(pen, -0.75, 1.25, accent); entrance(pen, 0.75, 1.25, accent);
        for (const x of [-0.75, 0.75]) box(x, 0.4, 1.25, 0.18, h * (x < 0 ? 1 : 0.86) - 0.4, 0.03, accent, Style.Bands);
        for (let i = 0; i < 3; i++) bench(pen, 0.12, -0.7 + i * 0.6, "z");
        path(0, 0.1, 0.24, 2.6); for (let i = 0; i < 4; i++) planter(pen, -0.2, -0.9 + i * 0.6, 0.12, 0.3); lampPost(pen, 0.2, 0.2); lampPost(pen, 0.2, -1);
        for (const [x, side] of [[-0.75, -1], [0.75, 1]] as const) for (let f = 1; f * 0.3 < h * 0.8; f++) for (const z of [-0.7, 0, 0.7]) box(x + side * 0.475, f * 0.3 + 0.01, z, 0.12, 0.1, 0.4, r(f * 3 + z) < 0.5 ? 0xdfe3e2 : rail, 0, true);
      } else {
        slab(-0.7, -0.6, 1.2, 1.2, h * 1.15); slab(0.65, -0.6, 1.3, 1.2, h * 0.85, c2); slab(-0.1, 0.75, 2.4, 0.9, h * 0.55); balconies(0.85, 0.0, 0.7, h * 0.85, 1, Math.ceil((h * 0.55) / 0.3)); balconies(-0.1, 1.2, 2.2, h * 0.55, 1);
        if (shops) { boutiques(pen, -0.95, 1.2, 0.62, 0, 1, 1); boutiques(pen, 0.75, 1.2, 0.62, 0, 1, 2); }
        entrance(pen, -0.4, 1.2, accent); entrance(pen, 0.2, 1.2, accent); box(-0.7, h * 1.15 - 0.22, -0.6, 1.28, 0.14, 1.28, accent); path(0, 1.4, 2.9, 0.14);
      }
      tree(b.variant === 3 ? 1.3 : 0.2, b.variant === 1 ? 0.75 : 0.72, 0.55); tree(b.variant === 3 ? -1.35 : b.variant === 1 ? -0.42 : 1.32, b.variant === 1 ? 0.2 : 0.2, 0.5);
      break;
    }
    case "tower": {
      const c = pick(WALLS), g = pick(GLASS), top = 0.5;
      floor(pen, 0, 0, 3, 3); shaft(pen, 0, 0, 0, 2.5, top, 2.5, 0x9aa3ad, Style.Bands, { corners: 0xd9dcdd }); crown(pen, 0, top, 0, 2.5, 2.5, 0xd9dcdd, 0.08); box(0, top, 0, 2.4, 0.02, 2.4, LAWN);
      boutiques(pen, -0.82, 1.25, 0.8, 0, 1, 1); boutiques(pen, 0.82, 1.25, 0.8, 0, 1, 2); boutiques(pen, 1.25, 0, 2.3, 1, 4, 3); boutiques(pen, -1.25, 0, 2.3, 3, 4, 4);
      if (b.variant === 0) { shaft(pen, 0, top, 0, 1.5, h - top, 1.5, c, Style.Residential, { corners: 0xf0eee6, ledges: 1.5, ledge: 0xf0eee6 }); box(0, h, 0, 1.0, 0.5, 1.0, g, Style.Glass); crown(pen, 0, h, 0, 1.5, 1.5, 0xf0eee6); plant(pen, 0, h + 0.5, 0, 0.9, 0.9); balconies(0, 0.75, 1.5, h, 1, 2); balconies(0, -0.75, 1.5, h, -1, 2); for (const s of [-1, 1]) box(s * 0.77, top, 0, 0.05, h - 0.4, 0.4, accent, Style.Bands); }
      else if (b.variant === 1) { shaft(pen, -0.6, top, -0.4, 1, h - top, 1, c, Style.Residential, { corners: accent }); shaft(pen, 0.6, top, 0.4, 1, h * 0.8 - top, 1, c, Style.Residential, { corners: accent, crown: accent }); box(-0.6, h, -0.4, 0.7, 0.3, 0.7, DARK, Style.Roller); crown(pen, -0.6, h, -0.4, 1, 1, accent); plant(pen, 0.6, h * 0.8, 0.4, 1, 1); balconies(0.6, 0.9, 1, h * 0.78, 1, 2); balconies(-0.75, 0.1, 0.7, h - 0.2, 1, 2); for (let i = 1; i < 4; i++) box(-0.6, top + ((h - top) * i) / 4, -0.4, 1.06, 0.06, 1.06, accent); }
      else if (b.variant === 2) { const m = h * 0.75; shaft(pen, 0, top, 0, 2.2, m, 0.95, c, Style.Residential, { corners: 0xe6e3da, ledges: 1.2 }); shaft(pen, -0.35, m + top, 0, 1.3, h * 0.2, 0.95, c, Style.Residential, { crown: 0xe6e3da, plant: true }); balconies(0, 0.48, 2.1, m, 1, 2); balconies(0, -0.48, 2.1, m, -1, 2); rooftop(pen, 0.75, m + top, 0, 0.6, 0.9); box(1.1, top, 0, 0.05, m, 0.3, accent, Style.Bands); }
      else { box(0, top, 0, 1.45, h - top, 1.45, g, Style.Glass, false, Math.PI / 4); for (let i = 0; i < 4; i++) { const a = (i * Math.PI) / 2; box(Math.cos(a) * 1.02, top, Math.sin(a) * 1.02, 0.09, h - top + 0.2, 0.09, WHITE, 0, false, Math.PI / 4); } for (let y = top + 0.9; y < h - 0.3; y += 0.9) box(0, y, 0, 1.5, 0.035, 1.5, WHITE, 0, false, Math.PI / 4); box(0, h, 0, 1.55, 0.08, 1.55, WHITE, 0, false, Math.PI / 4); plant(pen, 0, h + 0.08, 0, 0.9, 0.9); }
      lobby(pen, 0, 1.25, accent, 0.5);
      for (const s of [-1, 1]) for (const z of [-0.95, 0.98]) { hedge(pen, s * 0.9, z, 0.5, 0.2, top + 0.1); tree(s * 1.05, z > 0 ? -1.4 : 1.4, 0.4); }
      break;
    }
    case "office": {
      const g = pick(GLASS), bands = b.variant % 2, s = bands ? Style.Bands : Style.Glass, stone = pick([0xd6d0c4, 0xb9bec5, 0xc4b39c, 0xe2e4e4], 2), rim = pick([0xf0f1f0, 0x3a4149, 0xc9b79c], 4);
      floor(pen, 0, 0, 3, 3);
      const wall = bands ? { ledges: 0.32, ledge: rim, corners: rim, plant: true, crown: rim } : { fins: 0.38, fin: rim, ledges: 1.08, ledge: rim, corners: rim, plant: true, crown: rim };
      if (b.variant < 2) {
        shaft(pen, -0.3, 0, -0.4, 2.1, h, 1.7, bands ? stone : g, s, wall); shaft(pen, 0.95, 0, -0.35, 0.9, h * 0.5, 1.5, stone, Style.Bands, { ledges: 0.64, crown: rim, plant: true, corners: rim });
        // The staircase stands out as a narrow tower
        box(-1.28, 0, -0.4, 0.3, h + 0.28, 0.62, stone, Style.Residential); box(-1.28, h + 0.28, -0.4, 0.34, 0.03, 0.66, rim); lobby(pen, -0.55, 0.45, accent, 0.62);
      } else {
        shaft(pen, -0.72, 0, -0.35, 1.05, h, 2.0, bands ? stone : g, s, wall); shaft(pen, 0.72, 0, -0.35, 1.05, h * 0.7, 2.0, bands ? stone : g, s, wall); shaft(pen, 0, 0, -0.35, 0.5, h * 0.55, 1.4, 0xa9c6d8, Style.Glass, { ledges: 0.54, ledge: rim, crown: rim });
        for (const y of [h * 0.55]) box(0, y - 0.05, 0.36, 0.42, 0.05, 0.03, accent); lobby(pen, -0.72, 0.65, accent, 0.6);
      }
      // Name over the entrance and at the top
      const sx = b.variant < 2 ? -0.55 : -0.72, sz = b.variant < 2 ? 0.47 : 0.67; box(sx, 0.47, sz, 0.5, 0.09, 0.03, accent, Style.Bare); for (let i = 0; i < 5; i++) box(sx - 0.16 + i * 0.08, 0.49, sz + 0.018, 0.045, 0.05, 0.006, WHITE, Style.Bare, 2);
      box(sx, h - 0.22, sz, 0.42, 0.15, 0.03, accent, Style.Bare);
      box(0.85, 0, 1.2, 1.16, 0.02, 0.52, ASPHALT); marked(pen, b.kind, b.variant); box(0.85, 0, 0.92, 1.16, 0.035, 0.03, KERB); lampPost(pen, 0.24, 0.98);
      box(-1.0, 0.012, 1.1, 0.8, 0.014, 0.5, LAWN); for (const x of [-1.3, -0.72]) bench(pen, x, 0.78); planter(pen, -0.12, 1.1, 0.14, 0.5); for (let i = 0; i < 3; i++) flag(pen, -1.35 + i * 0.22, 1.36, [accent, 0x3984ff, 0xf0b429][i], 0.85);
      tree(-1.15, 1.1, 0.5); tree(-0.8, 1.15, 0.42); tree(1.38, 0.62, 0.42);
      break;
    }
    case "skyscraper": {
      const g = pick(GLASS), s = Style.Glass, rim = pick([0xe9ecee, 0x4a5560, 0xcdb58e], 4), y0 = 0.55, edge = { fins: 0.5, fin: rim, ledges: 1.35, ledge: rim, corners: rim };
      floor(pen, 0, 0, 3, 3); shaft(pen, 0, 0, 0, 2.7, y0, 2.7, 0x9aa3ad, Style.Glass, { corners: rim }); crown(pen, 0, y0, 0, 2.7, 2.7, rim, 0.08); box(0, y0, 0, 2.6, 0.02, 2.6, LAWN);
      if (b.variant === 0) {
        shaft(pen, 0, y0, 0, 2, h * 0.5, 2, g, s, { ...edge, crown: rim }); shaft(pen, 0, h * 0.5 + y0, 0, 1.5, h * 0.3, 1.5, g, s, { ...edge, crown: rim }); shaft(pen, 0, h * 0.8 + y0, 0, 1, h * 0.2, 1, g, s, { ...edge, crown: rim });
        add("cyl", 0, h + y0, 0, 0.09, 1.6, 0.09, 0xd7dde3); add("cyl", 0, h + y0, 0, 0.3, 0.3, 0.3, rim); for (let i = 0; i < 3; i++) add("cyl", 0, h + y0 + 0.5 + i * 0.35, 0, 0.17 - i * 0.03, 0.03, 0.17 - i * 0.03, 0xc05643, small);
        plant(pen, 0.62, h * 0.8 + y0, 0, 0.3, 1.2, 1);
      } else if (b.variant === 1) {
        const n = 10;
        for (let i = 0; i < n; i++) { const w = 1.75 - i * 0.06, a = i * 0.11, y = y0 + (i * h) / n; box(0, y, 0, w, h / n, w, g, s, false, a); box(0, y - 0.02, 0, w + 0.09, 0.05, w + 0.09, rim, 0, false, a); }
        box(0, y0 + h, 0, 1.24, 0.06, 1.24, rim, 0, false, n * 0.11); add("cyl", 0, y0 + h + 0.06, 0, 0.8, 0.03, 0.8, 0x46586b); box(0, y0 + h + 0.09, 0, 0.07, 0.006, 0.36, WHITE, Style.Bare, true); for (const q of [-0.12, 0.12]) box(q, y0 + h + 0.09, 0, 0.06, 0.007, 0.36, WHITE, Style.Bare, true);
      } else if (b.variant === 2) {
        shaft(pen, -0.62, y0, 0, 0.95, h, 1.7, g, s, { ...edge, crown: rim }); shaft(pen, 0.62, y0, 0, 0.95, h * 0.82, 1.7, g, s, { ...edge, crown: rim, plant: true });
        for (const k of [0.3, 0.55]) { box(0, h * k, 0, 0.6, 0.35, 0.7, WHITE, Style.Bands); box(0, h * k - 0.03, 0, 0.6, 0.04, 0.76, rim); box(0, h * k + 0.35, 0, 0.6, 0.04, 0.76, rim); }
        box(-0.62, h + y0, 0, 0.6, 0.3, 1.1, DARK, Style.Roller); plant(pen, -0.62, h + y0 + 0.3, 0, 0.55, 1);
      } else {
        shaft(pen, 0, y0, 0, 1.9, h * 0.9, 1.25, g, Style.Bands, { ledges: 0.64, ledge: rim, corners: rim, crown: rim }); shaft(pen, 0.25, y0, 0, 1.2, h, 1.45, pick(GLASS, 2), s, edge);
        add("prism", 0.25, h + y0, 0, 1.24, 0.8, 1.48, 0x9fb4c6); for (let i = -2; i <= 2; i++) box(0.25 + i * 0.26, h + y0, 0, 0.03, 0.2, 1.5, rim, 0, true); add("cyl", 0.25, h + y0 + 0.8, 0, 0.05, 0.9, 0.05, 0xd7dde3);
      }
      lobby(pen, 0, 1.35, rim, 0.8); for (const x of [-0.95, 0.95]) { planter(pen, x, 1.42, 0.5, 0.1); }
      for (let i = 0; i < 4; i++) { hedge(pen, (i % 2 ? 1 : -1) * 1.12, (i < 2 ? 1 : -1) * 1.12, 0.3, 0.3, y0 + 0.1); tree(i % 2 ? 1.4 : -1.4, i < 2 ? 1.4 : -1.4, 0.4); }
      break;
    }
    case "techpark": {
      const g = pick(GLASS), rim = 0xf0f1f0;
      floor(pen, 0, 0, 4, 4, LAWN, Style.Plain);
      shaft(pen, -0.95, 0, -0.95, 1.7, h, 1.7, g, Style.Glass, { fins: 0.42, fin: rim, ledges: 0.81, ledge: rim, crown: rim }); box(-0.95, h, -0.95, 1.6, 0.04, 1.6, GRASS); for (let i = 0; i < 5; i++) add("dome", -1.5 + i * 0.27, h + 0.03, -0.4 - (i % 3) * 0.4, 0.22, 0.17, 0.22, i % 2 ? 0x5c8a48 : 0x47703c, small);
      shaft(pen, 1, 0, -0.95, 1.5, h * 0.7, 1.7, WHITE, Style.Bands, { ledges: 0.32, ledge: accent, crown: rim }); shaft(pen, -0.95, 0, 1.05, 1.7, h * 0.6, 1.3, WHITE, Style.Bands, { ledges: 0.32, ledge: rim, crown: rim, plant: true, corners: accent });
      box(-0.02, h * 0.35, -0.95, 0.5, 0.22, 0.4, g, Style.Glass);
      add("dome", 0.95, 0, 0.6, 1.45, 1.25, 1.45, 0x9cc7dc); for (let i = 0; i < 6; i++) add("cyl", 0.95, 0.06 + i * 0.09, 0.6, 1.47 * Math.cos(Math.asin(Math.min(1, (0.06 + i * 0.09) / 0.625))), 0.014, 1.47 * Math.cos(Math.asin(Math.min(1, (0.06 + i * 0.09) / 0.625))), WHITE, small);
      for (let i = 0; i < 4; i++) for (const z of [-1.32, -0.62]) add("box", 0.45 + i * 0.36, h * 0.7 + 0.12, z, 0.3, 0.025, 0.55, 0x27435f, { rx: 0.35, style: Style.Bare, detail: true });
      box(0, 0.012, 0.05, 0.3, 0.014, 3.8, 0xcfc7b7, Style.Paving); box(-0.9, 0.012, 0.18, 1.8, 0.014, 0.26, 0xcfc7b7, Style.Paving); lobby(pen, -0.95, -0.1, accent, 0.55); lobby(pen, -0.95, 1.7, accent, 0.5);
      box(1.05, 0, 1.68, 1.75, 0.02, 0.52, ASPHALT); marked(pen, b.kind, b.variant); for (let i = 0; i < 3; i++) { box(0.42 + i * 0.5, 0.02, 1.4, 0.05, 0.16, 0.04, WHITE, 0, true); box(0.42 + i * 0.5, 0.1, 1.422, 0.03, 0.04, 0.006, 0x36d399, Style.Bare, 2); }
      add("cyl", -0.35, 0.012, 0.6, 0.4, 0.012, 0.4, 0x4f9fc4, { style: Style.Bare }); for (let i = 0; i < 3; i++) lampPost(pen, 0.2, -0.6 + i * 0.8); bench(pen, -0.2, 0.35);
      tree(0.1, 1.75, 0.55); tree(-1.85, 0.2, 0.55); tree(1.85, 0.05, 0.5); tree(0.1, -1.7, 0.6);
      break;
    }
    case "factory": {
      const c = pick([0xb0a28c, 0x9da4a8, 0xa9927d]), top = h;
      floor(pen, 0, 0, 4, 3, 0x8b8d8d, Style.Plain);
      box(-0.3, 0, -0.3, 3, top, 1.9, c, Style.Industrial); box(-0.3, 0, -0.3, 3.04, 0.22, 1.94, 0x8a8f94); box(-0.3, top - 0.05, -0.3, 3.05, 0.05, 1.95, 0x5e6974);
      for (let i = 0; i <= 6; i++) for (const s of [-1, 1]) box(-1.8 + i * 0.5, 0, -0.3 + s * 0.97, 0.06, top, 0.05, 0x77808a);
      // Saw-tooth roof: each tooth has a glazed side
      for (let i = 0; i < 4; i++) { const x = -1.42 + i * 0.75; add("prism", x, top, -0.3, 0.74, 0.36, 1.9, 0x68727c); add("box", x + 0.2, top + 0.03, -0.3, 1.7, 0.012, 0.36, 0x9cc3d6, { ry: Math.PI / 2, rx: 0.77, style: Style.Bare, detail: true }); for (let k = 0; k < 5; k++) add("box", x + 0.205, top + 0.034, -1.1 + k * 0.4, 0.02, 0.016, 0.36, 0x4a5058, { ry: Math.PI / 2, rx: 0.77, detail: 2 }); }
      for (let i = 0; i < 2; i++) {
        const ch = h * 2.1 + r(i) * 0.8, z = -0.95 + i * 0.6;
        add("cyl", 1.6, 0, z, 0.34, 0.3, 0.34, 0x9a9488); add("cyl", 1.6, 0, z, 0.24, ch, 0.24, 0xc9c5bd, { smoke: "dark" }); add("cyl", 1.6, ch - 0.35, z, 0.27, 0.16, 0.27, 0xc05643, small); add("cyl", 1.6, ch - 0.8, z, 0.265, 0.12, 0.265, WHITE, small); add("cyl", 1.6, ch * 0.62, z, 0.4, 0.02, 0.4, DARK, small); ladder(pen, 1.6, 0.3, z + 0.135, ch - 0.4);
      }
      for (const [x, z] of [[1.5, 0.45], [1.5, 1.05]]) { add("cyl", x, 0.05, z, 0.5, 0.7, 0.5, 0xd4d8db); add("cone", x, 0.75, z, 0.51, 0.12, 0.51, 0xb9c0c5); for (const y of [0.2, 0.42, 0.62]) add("cyl", x, y, z, 0.515, 0.02, 0.515, 0x9aa3aa, small); ladder(pen, x, 0.05, z + 0.26, 0.7); }
      // Pipes from the tanks into the hall
      for (const y of [0.5, 0.6]) { add("cyl", 1.18, y, 0.45, 0.05, 0.5, 0.05, y > 0.55 ? 0xc6863a : 0x9aa3aa, { ry: Math.PI / 2, rx: Math.PI / 2, detail: true }); }
      shaft(pen, -1.5, 0, 0.8, 0.8, 0.62, 0.42, 0xc9ccc9, Style.Bands, { crown: 0xe6e8e8 }); entrance(pen, -1.5, 1.01, 0x33628f); dock(pen, -0.62, 0.68, 1); dock(pen, -0.1, 0.68, 2); dock(pen, 0.42, 0.68, 3);
      box(-1.2, 0, 1.22, 1.5, 0.02, 0.5, ASPHALT); marked(pen, b.kind, b.variant); box(0.35, 0, 1.08, 1.5, 0.02, 0.78, ASPHALT);
      for (let i = 0; i < 4; i++) { box(0.98 + (i % 2) * 0.13, 0.02 + Math.floor(i / 2) * 0.09, 1.36, 0.11, 0.08, 0.11, 0xa57a48, Style.Roller, true); } plant(pen, -0.3, top + 0.16, 0.55, 2.4, 0.3);
      break;
    }
    case "warehouse": {
      const c = pick([0x8fa0ae, 0xb7b0a3, 0x7d8b86, 0x9db0a6]), stripe = pick([0x33628f, 0xc8453b, 0x2f7d6b, 0xd98a2b], 3), wall = h * 0.8;
      floor(pen, 0, 0, 4, 3, ASPHALT, Style.Plain);
      for (let i = 0; i < 2; i++) {
        const x = -0.98 + i * 1.95, tilt = Math.atan2(0.26, 0.9), slab = 0.9 / Math.cos(tilt) + 0.07;
        box(x, 0, -0.45, 1.8, wall, 1.8, c, Style.Ribs); box(x, 0, -0.45, 1.84, 0.16, 1.84, 0x9a9a96); box(x, wall - 0.14, -0.45, 1.83, 0.09, 1.83, stripe); add("prism", x, wall, -0.45, 1.8, 0.26, 1.8, c);
        for (const s of [-1, 1]) {
          add("box", x + s * 0.46, wall + 0.125, -0.45, 1.9, 0.03, slab, 0x5e6974, { ry: Math.PI / 2, rx: s * tilt });
          // Panes and seams in the roof
          for (const z of [-0.95, -0.45, 0.05]) add("box", x + s * 0.5, wall + 0.145, z, 0.18, 0.016, 0.5, 0xb9d3de, { ry: Math.PI / 2, rx: s * tilt, style: Style.Bare, detail: true });
          for (let k = 0; k < 8; k++) add("box", x + s * 0.46, wall + 0.13, -1.33 + k * 0.25, 0.014, 0.036, slab, 0x6d7883, { ry: Math.PI / 2, rx: s * tilt, detail: 2 });
          for (const z of [-1.36, 0.46]) box(x + s * 0.89, 0, z, 0.03, wall, 0.03, 0xe6e8e8, 0, true);
        }
        box(x, wall + 0.27, -0.45, 0.12, 0.05, 1.86, 0x77828c); for (let k = 0; k < 3; k++) add("cyl", x, wall + 0.31, -1 + k * 0.55, 0.11, 0.07, 0.11, 0xc3c9cd, small);
        for (let k = 0; k < 3; k++) dock(pen, x - 0.55 + k * 0.55, 0.45, i * 3 + k, 0.36, Math.min(0.42, wall - 0.3));
        box(x, wall - 0.02, 0.465, 0.5, 0.15, 0.02, stripe, Style.Bare); for (let k = 0; k < 5; k++) box(x - 0.16 + k * 0.08, wall + 0.02, 0.478, 0.05, 0.07, 0.006, WHITE, Style.Bare, 2);
      }
      // Containers wait in two layers
      const paint = [0xc25b3f, 0x3f77a8, 0xd9a13b, 0x4f8a68, 0x8a4f7a, 0xd6d9db], left = r(9) < 0.5 ? -1 : 1;
      for (let i = 0; i < 6; i++) container(pen, left * (0.5 + (i % 3) * 0.6), i < 3 ? 0.016 : 0.246, i < 3 ? 1.32 : 1.32 + 0.01 * (i % 2), pick(paint, i)); container(pen, left * 1.1, 0.016, 1.08, pick(paint, 8));
      box(-left * 1.1, 0, 1.3, 0.62, 0.3, 0.28, 0xe3e5e4, Style.Bands); box(-left * 1.1, 0.3, 1.3, 0.68, 0.03, 0.34, stripe); entrance(pen, -left * 1.25, 1.44, stripe);
      for (let i = 0; i < 4; i++) box(-left * (0.45 + (i % 2) * 0.13), 0.016 + Math.floor(i / 2) * 0.09, 1.36, 0.115, 0.085, 0.115, 0xb08650, Style.Roller, true); lampPost(pen, -left * 0.62, 1.12); lampPost(pen, left * 1.85, 0.95);
      break;
    }
    case "mall": {
      const c = pick([0xd8d3ca, 0xe3dccd, 0xc9cfd2]), top = h;
      floor(pen, 0, 0, 4, 4); shaft(pen, 0, 0, -0.62, 3.6, top, 2.5, c, Style.Plain, { corners: accent, crown: 0xf0f1f0, base: 0x77808a }); plant(pen, -1.2, top, -0.6, 0.9, 1.8, 1); plant(pen, 1.2, top, -0.6, 0.9, 1.8, 2);
      // Shops along the front, a glass hall in the middle with a round roof
      for (const s of [-1, 1]) { boutiques(pen, s * 1.22, 0.63, 1.12, 0, 2, s + 2); for (let i = 0; i < 2; i++) { const x = s * (0.95 + i * 0.55), t = pick([0xc8453b, 0x2f7d6b, 0xe0a13a, 0x33628f, 0x6d4f8c], i + s * 3 + 5); box(x, 0.52, 0.645, 0.46, Math.min(0.4, top - 0.62), 0.03, t, Style.Bare); box(x, 0.58, 0.664, 0.3, 0.05, 0.006, WHITE, Style.Bare, true); add("cyl", x, 0.76, 0.655, 0.15, 0.012, 0.15, WHITE, { rx: Math.PI / 2, style: Style.Bare, detail: true }); } for (let i = 0; i < 6; i++) box(s * 1.815, 0.3, -1.6 + i * 0.4, 0.03, top - 0.4, 0.05, 0xf0f1f0, 0, true); }
      box(0, 0, 0.62, 1.15, top * 1.1, 0.62, 0x8fc0d8, Style.Glass); add("cyl", 0, top * 1.1 - 0.02, -1.6, 1.15, 2.5, 0.55, 0x9fd0e2, { rx: Math.PI / 2, style: Style.Bare }); for (let i = 0; i < 8; i++) add("cyl", 0, top * 1.1 - 0.02, -1.58 + i * 0.34, 1.175, 0.025, 0.57, WHITE, { rx: Math.PI / 2, detail: true });
      for (const x of [-0.58, -0.2, 0.2, 0.58]) box(x, 0, 0.94, 0.035, top * 1.1, 0.035, WHITE, 0, true); box(0, top * 1.1 - 0.02, 0.93, 1.24, 0.05, 0.07, WHITE); lobby(pen, 0, 0.94, accent, 0.72); box(0, 0.5, 0.97, 0.8, 0.13, 0.03, accent, Style.Bare); for (let i = 0; i < 6; i++) box(-0.26 + i * 0.105, 0.53, 0.988, 0.065, 0.07, 0.006, WHITE, Style.Bare, 2);
      // Parking with a lane in front of it
      for (const s of [-1, 1]) { box(s * 1.14, 0, 1.46, 1.62, 0.02, 0.98, ASPHALT); box(s * 1.14, 0, 0.97, 1.62, 0.036, 0.03, KERB); box(s * 1.12, 0.018, 1.72, 0.5, 0.004, 0.018, 0xe9e9e4, Style.Bare, true); lampPost(pen, s * 0.36, 1.5); tree(s * 1.88, 1.0, 0.4); tree(s * 0.36, 1.2, 0.36); }
      marked(pen, b.kind, b.variant); for (let i = 0; i < 4; i++) box(-0.62, 0.02, 1.05 + i * 0.05, 0.07, 0.07, 0.03, 0xaab2b8, 0, 2);
      for (let i = 0; i < 3; i++) flag(pen, -0.18 + i * 0.18, 1.82, [accent, 0x3984ff, 0xf0b429][i], 0.9);
      break;
    }
    // Shown while a site is chosen and as the outline of a selection. The finished building is drawn by street/shops.ts
    case "shops": for (let i = -1; i <= 1; i++) { box(i, 0, -0.15, 0.94, h, 1.1, WALLS[i + 1], Style.Bands); box(i, h * 0.55, 0.48, 0.9, 0.06, 0.24, ROOFS[i + 1]); } break;
    case "diner": box(0.2, 0, -0.1, 1.5, h, 1.1, WALLS[0], Style.Bands); box(0.2, h, -0.1, 1.6, 0.08, 1.2, 0xdd3520); break;
    case "fuel": box(0, h * 1.05, 0.15, 2.2, 0.1, 1.3, 0x0c2948); for (const s of [-0.7, 0.7]) box(s, 0, 0.15, 0.1, h * 1.05, 0.1, CONCRETE); box(0, 0, -0.95, 1.6, h * 0.8, 0.6, WHITE, Style.Bands); break;
    case "carwash": box(0, 0, -0.45, 1.8, h, 0.7, 0x0d69cb, Style.Bands); box(0, h, -0.45, 1.9, 0.07, 0.8, WHITE); break;
    case "school": schoolParts(pen, h, accent); break;
    case "university": {
      const c = 0xdcc9a8, trim = 0xf0e8d6;
      floor(pen, 0, 0, 5, 4, GRASS, Style.Plain);
      shaft(pen, 0, 0, -0.9, 2, h, 1.4, c, Style.Residential, { ledges: 0.6, ledge: trim, corners: trim, crown: trim, base: 0x9a9184 });
      add("cyl", 0, h, -0.9, 1.34, 0.3, 1.34, trim); for (let i = 0; i < 12; i++) { const a = (i / 12) * 6.283; add("cyl", Math.cos(a) * 0.68, h + 0.02, -0.9 + Math.sin(a) * 0.68, 0.05, 0.27, 0.05, WHITE, small); } add("cyl", 0, h + 0.3, -0.9, 1.42, 0.05, 1.42, trim); add("dome", 0, h + 0.35, -0.9, 1.3, 1.1, 1.3, 0x6f9c93);
      for (let i = 0; i < 8; i++) { const a = (i / 8) * 6.283; for (let k = 0; k < 3; k++) { const t = 0.25 + k * 0.45; add("box", Math.cos(a) * 0.65 * Math.cos(t), h + 0.35 + 0.55 * Math.sin(t) - 0.1, -0.9 + Math.sin(a) * 0.65 * Math.cos(t), 0.022, 0.26, 0.022, 0x5d877f, { ry: -a + Math.PI / 2, rx: -t, detail: 2 }); } }
      add("cyl", 0, h + 0.88, -0.9, 0.22, 0.18, 0.22, trim); add("dome", 0, h + 1.06, -0.9, 0.24, 0.2, 0.24, 0x6f9c93); add("cyl", 0, h + 1.14, -0.9, 0.02, 0.3, 0.02, YELLOW, small);
      for (const s of [-1, 1]) {
        const wh = h * 0.72; shaft(pen, s * 1.65, 0, -0.7, 1.25, wh, 1.9, c, Style.Residential, { ledges: 0.6, ledge: trim, corners: trim, base: 0x9a9184 }); add("prism", s * 1.65, wh, -0.7, 1.35, 0.32, 2, 0x7a5444); for (const z of [-1.2, -0.7, -0.2]) { box(s * 1.35, wh + 0.02, z, 0.16, 0.2, 0.2, trim, Style.Plain, true); add("prism", s * 1.35, wh + 0.22, z, 0.2, 0.08, 0.22, 0x7a5444, small); }
        shaft(pen, s * 1.9, 0, 1.0, 0.95, h * 0.6, 1.1, 0xc7d5de, Style.Bands, { ledges: 0.32, ledge: trim, crown: trim, plant: true }); entrance(pen, s * 1.65, 0.25, 0x7a5444);
      }
      // Portico with steps, doors and a pediment
      for (let i = 0; i < 4; i++) box(0, 0, 0.1 + i * 0.05, 2.1 + 0.1 * (3 - i), 0.14 - i * 0.035, 0.6 + 0.02 * i, 0xcfc8ba); for (let i = 0; i < 6; i++) { add("cyl", -0.8 + i * 0.32, 0.14, 0.05, 0.1, h * 0.72 - 0.16, 0.1, WHITE); box(-0.8 + i * 0.32, h * 0.72 - 0.05, 0.05, 0.15, 0.04, 0.15, WHITE, 0, true); box(-0.8 + i * 0.32, 0.14, 0.05, 0.14, 0.035, 0.14, WHITE, 0, true); }
      box(0, h * 0.72 - 0.02, -0.02, 2.1, 0.09, 0.36, trim); add("prism", 0, h * 0.72 + 0.07, -0.02, 2.1, 0.34, 0.36, trim); add("cyl", 0, h * 0.72 + 0.14, 0.17, 0.16, 0.012, 0.16, YELLOW, { rx: Math.PI / 2, detail: true }); for (const x of [-0.48, 0, 0.48]) { box(x, 0.14, -0.19, 0.24, 0.36, 0.03, 0x5b3a26, 0, true); box(x, 0.2, -0.172, 0.18, 0.24, 0.01, 0x8fb6c8, Style.Bare, 2); }
      box(0, 0.012, 1.15, 0.34, 0.014, 1.6, 0xd9d3c4, Style.Paving); box(0, 0.012, 1.05, 2.4, 0.013, 0.2, 0xd9d3c4, Style.Paving); add("cyl", 0, 0.014, 1.05, 0.62, 0.014, 0.62, 0xd9d3c4, { style: Style.Paving }); box(0, 0.02, 1.05, 0.2, 0.16, 0.2, 0x9a9184); add("cyl", 0, 0.18, 1.05, 0.07, 0.2, 0.07, 0x5b8f8a, small); add("dome", 0, 0.37, 1.05, 0.06, 0.08, 0.06, 0x5b8f8a, small);
      for (const s of [-1, 1]) { bench(pen, s * 0.6, 0.92); bench(pen, s * 0.95, 0.92); lampPost(pen, s * 0.24, 1.6); lampPost(pen, s * 1.2, 1.2); hedge(pen, s * 0.75, 1.85, 1.0, 0.07); flag(pen, s * 1.25, 0.55, s > 0 ? 0x3984ff : accent, 1.1); }
      tree(-0.8, 1.45, 0.7); tree(0.8, 1.45, 0.7); tree(-0.6, 0.62, 0.5); tree(0.6, 0.62, 0.5);
      break;
    }
    case "clinic": case "hospital": {
      const big = b.kind === "hospital", red = 0xe05252, glass = 0xcfe0ea;
      floor(pen, 0, 0, w, d); const cross = (x: number, y: number, z: number, s: number) => { box(x, y - s / 2, z, s * 0.32, s, 0.04, red, Style.Bare); box(x, y - s * 0.16, z, s, s * 0.32, 0.045, red, Style.Bare); };
      if (big) {
        shaft(pen, -0.6, 0, -0.65, 2.4, h, 1.2, WHITE, Style.Bands, { ledges: 0.32, ledge: 0xdfe6ea, corners: 0x6fa7c4, crown: 0xdfe6ea, plant: true }); shaft(pen, 1.2, 0, -0.35, 1.2, h * 0.65, 1.95, WHITE, Style.Bands, { ledges: 0.32, ledge: 0xdfe6ea, corners: 0x6fa7c4, crown: 0xdfe6ea }); shaft(pen, -0.6, 0, 0.4, 2, h * 0.3, 0.95, glass, Style.Glass, { fins: 0.33, fin: WHITE, crown: WHITE }); box(-0.6, h * 0.3 + 0.01, 0.4, 1.8, 0.02, 0.8, GRASS);
        const y = h * 0.65 + 0.05; add("cyl", 1.2, y, -0.35, 1.05, 0.05, 1.05, 0x46586b, { style: Style.Bare }); add("cyl", 1.2, y + 0.05, -0.35, 0.9, 0.004, 0.9, 0xe7b53c, { style: Style.Bare, detail: true }); add("cyl", 1.2, y + 0.054, -0.35, 0.84, 0.004, 0.84, 0x46586b, { style: Style.Bare, detail: true }); for (const x of [-0.13, 0.13]) box(1.2 + x, y + 0.058, -0.35, 0.08, 0.004, 0.44, WHITE, Style.Bare, true); box(1.2, y + 0.058, -0.35, 0.2, 0.004, 0.08, WHITE, Style.Bare, true);
        cross(-0.6, h * 0.8, -0.03, 0.55); lobby(pen, -1.0, 0.88, 0x6fa7c4, 0.55); box(0.05, 0, 0.92, 0.55, 0.38, 0.06, 0x2c3238, 0, true); box(0.05, 0.4, 1.12, 0.75, 0.04, 0.5, red); for (const x of [-0.28, 0.38]) add("cyl", x, 0, 1.34, 0.03, 0.4, 0.03, WHITE, small);
        box(0.05, 0, 1.24, 0.85, 0.02, 0.48, ASPHALT); box(1.2, 0, 1.08, 1.2, 0.02, 0.8, ASPHALT); marked(pen, b.kind, b.variant); hedge(pen, 1.2, 0.68, 1.1, 0.06);
      } else {
        shaft(pen, 0, 0, -0.25, 1.6, h, 1.1, WHITE, Style.Bands, { ledges: 0.32, ledge: 0xdfe6ea, corners: 0x5fb0a5, crown: 0x5fb0a5, plant: true }); box(0, 0, 0.42, 0.7, 0.42, 0.34, glass, Style.Glass); box(0, 0.42, 0.42, 0.78, 0.04, 0.42, 0x5fb0a5); lobby(pen, 0, 0.59, 0x5fb0a5, 0.4);
        cross(0.55, h * 0.62, 0.31, 0.32); bench(pen, -0.6, 0.6); planter(pen, 0.62, 0.45, 0.4, 0.13); box(-0.62, 0.012, 0.72, 0.6, 0.012, 0.4, GRASS); lampPost(pen, 0.85, 0.85); hedge(pen, 0.62, 0.9, 0.5, 0.06);
      }
      tree(-w / 2 + 0.25, d / 2 - 0.25, 0.42);
      break;
    }
    case "police": {
      const blue = 0x2f62c9; floor(pen, 0, 0, 2, 2); shaft(pen, 0, 0, -0.25, 1.6, h, 1.2, 0xd5dbe2, Style.Bands, { corners: blue, crown: 0xf0f1f0, base: 0x77808a, plant: true }); box(0, h * 0.42, -0.25, 1.66, 0.12, 1.26, blue); box(-0.36, 0, 0.36, 0.66, 0.46, 0.08, 0x4a5058, 0, true);
      box(-0.36, 0.02, 0.4, 0.54, 0.36, 0.03, 0xdfe3e6, Style.Roller, true); lobby(pen, 0.42, 0.35, blue, 0.42); box(0.42, 0.44, 0.37, 0.5, 0.1, 0.03, blue, Style.Bare); for (let i = 0; i < 5; i++) box(0.28 + i * 0.07, 0.465, 0.388, 0.045, 0.05, 0.006, WHITE, Style.Bare, 2);
      add("cyl", 0.5, h, -0.4, 0.05, 1, 0.05, 0xc7ced5); for (let i = 0; i < 4; i++) box(0.5, h + 0.45 + i * 0.13, -0.4, 0.3 - i * 0.05, 0.01, 0.01, 0xc7ced5, 0, true); for (const x of [-0.3, 0.3]) add("dome", x, h + 0.1, 0.3, 0.09, 0.08, 0.09, 0x3f7dff, { style: Style.Bare, detail: true });
      box(-0.2, 0, 0.78, 0.95, 0.02, 0.4, ASPHALT); for (let i = 0; i < 4; i++) box(-0.6 + i * 0.27, 0.018, 0.8, 0.014, 0.004, 0.36, WHITE, Style.Bare, true); flag(pen, 0.82, 0.82, blue, 0.8); tree(-0.85, 0.5, 0.34);
      break;
    }
    case "fire": {
      const red = 0xb8402f; floor(pen, 0, 0, 2, 2, 0x9a9b98, Style.Paving); shaft(pen, -0.2, 0, -0.1, 1.3, h * 0.8, 1.3, 0xc9553f, Style.Residential, { corners: 0xf0eee8, crown: 0xf0eee8, base: 0x8d8a84, plant: true });
      for (let i = 0; i < 2; i++) { const x = -0.52 + i * 0.62; box(x, 0, 0.56, 0.52, 0.46, 0.04, 0xf0eee8, 0, true); box(x, 0.01, 0.585, 0.42, 0.4, 0.02, red, Style.Roller, true); box(x, 0.26, 0.598, 0.36, 0.05, 0.008, 0x31404f, Style.Bare, 2); box(x, 0.49, 0.575, 0.2, 0.09, 0.02, 0x31404f, Style.Bare, 2); add("dome", x, 0.52, 0.6, 0.05, 0.05, 0.05, 0xff4a30, { style: Style.Bare, detail: 2 }); }
      shaft(pen, 0.7, 0, -0.35, 0.42, h * 1.9, 0.42, 0xb2482f, Style.Residential, { corners: 0xf0eee8, crown: 0xf0eee8 }); add("hip", 0.7, h * 1.9 + 0.02, -0.35, 0.46, 0.2, 0.46, 0x4a5058); box(0.7, h * 1.9 - 0.32, -0.13, 0.26, 0.24, 0.02, 0x22282f, Style.Roller, true); add("cyl", 0.7, h * 0.95, -0.125, 0.22, 0.015, 0.22, WHITE, { rx: Math.PI / 2, detail: true }); box(0.7, h * 0.95, -0.11, 0.012, 0.08, 0.008, 0x22282f, 0, 2); box(0.72, h * 0.95 - 0.004, -0.11, 0.06, 0.012, 0.008, 0x22282f, 0, 2);
      box(-0.2, 0.012, 0.8, 1.3, 0.01, 0.36, ASPHALT); for (let i = 0; i < 6; i++) box(-0.75 + i * 0.22, 0.02, 0.92, 0.09, 0.004, 0.03, 0xe7b53c, Style.Bare, true); entrance(pen, 0.7, -0.13, red); flag(pen, 0.85, 0.75, red, 0.85); add("cyl", 0.6, 0, 0.85, 0.045, 0.09, 0.045, red, small); add("dome", 0.6, 0.09, 0.85, 0.05, 0.04, 0.05, red, small);
      break;
    }
    case "transit": {
      const blue = 0x3984ff; floor(pen, 0, 0, 3, 2); box(0, 0, 0, 2.7, 0.08, 1.0, 0xa9b0b8); for (const s of [-1, 1]) { box(0, 0.08, s * 0.47, 2.7, 0.006, 0.03, 0xe7b53c, Style.Bare, true); box(0, 0.016, s * 0.72, 2.9, 0.012, 0.36, 0x6d675e); for (const k of [-0.07, 0.07]) box(0, 0.035, s * 0.72 + k, 2.9, 0.014, 0.012, 0x9aa3aa, Style.Bare, true); for (let i = 0; i < 18; i++) box(-1.4 + i * 0.165, 0.022, s * 0.72, 0.05, 0.012, 0.24, 0x54483c, 0, 2); }
      // A light roof on forked posts
      for (const s of [-1, 1]) add("box", 0, h * 0.72 + 0.02, s * 0.36, 2.6, 0.035, 0.76, blue, { rx: s * -0.14 }); box(0, h * 0.72 - 0.03, 0, 2.6, 0.03, 0.1, WHITE); for (let i = 0; i < 5; i++) { const x = -1.1 + i * 0.55; add("cyl", x, 0.08, 0, 0.05, h * 0.72 - 0.12, 0.05, WHITE); for (const s of [-1, 1]) add("cyl", x, h * 0.4, 0, 0.026, 0.52, 0.026, WHITE, { rx: s * 0.72, detail: true }); }
      box(-0.95, 0.08, 0, 0.5, 0.4, 0.4, 0x9fc7da, Style.Glass); box(-0.95, 0.48, 0, 0.56, 0.03, 0.46, WHITE); for (const x of [-0.35, 0.2, 0.75]) { bench(pen, x, 0.12); box(x, 0.08, 0.12, 0.16, 0.03, 0.04, 0x8d969e, 0, 2); } box(1.15, 0.08, 0, 0.16, 0.24, 0.1, blue, Style.Bare, true); box(1.15, 0.2, 0.053, 0.11, 0.06, 0.006, 0xdff1ff, Style.Bare, 2); box(0, h * 0.5, 0.06, 0.34, 0.09, 0.02, 0x1c2530, Style.Bare, true);
      // A waiting train with three cars
      for (let i = 0; i < 3; i++) { const x = -0.92 + i * 0.86; box(x, 0.06, -0.72, 0.82, 0.24, 0.24, 0xf0f1f0, Style.Bands); box(x, 0.06, -0.72, 0.825, 0.07, 0.245, 0xf0b429); box(x, 0.3, -0.72, 0.78, 0.025, 0.2, 0x8d969e); for (const q of [-0.2, 0.2]) box(x + q, 0.07, -0.597, 0.1, 0.19, 0.006, 0x33628f, Style.Bare, true); box(x, 0.325, -0.72, 0.2, 0.025, 0.12, 0x6d757c, 0, 2); }
      box(-1.355, 0.17, -0.72, 0.02, 0.1, 0.19, 0x1c2530, Style.Bare, true); tree(1.36, 0.88, 0.3); tree(-1.36, 0.88, 0.3);
      break;
    }
    case "park": parkParts(pen, b.variant); break;
    case "solar": {
      box(0, 0, 0, 3.9, 0.03, 3.9, 0x7d8a63);
      for (let i = 0; i < 6; i++) for (let j = 0; j < 3; j++) {
        const x = -1.2 + j * 1.2, z = -1.55 + i * 0.62; add("box", x, 0.18, z, 1.1, 0.03, 0.44, 0x1d3f6e, { rx: 0.5, style: Style.Bare }); add("box", x, 0.175, z, 1.13, 0.026, 0.47, 0xb9c0c5, { rx: 0.5, style: Style.Bare, detail: true });
        for (let k = 1; k < 6; k++) add("box", x - 0.55 + k * 0.183, 0.182, z, 0.008, 0.032, 0.44, 0x8fa3b8, { rx: 0.5, style: Style.Bare, detail: 2 }); add("box", x, 0.182, z, 1.1, 0.032, 0.008, 0x8fa3b8, { rx: 0.5, style: Style.Bare, detail: 2 }); for (const s of [-1, 1]) box(x + s * 0.4, 0.03, z, 0.03, 0.17, 0.03, 0x8d969e, 0, true);
      }
      box(1.65, 0.03, 1.68, 0.4, 0.28, 0.28, 0xd3d8dc, Style.Ribs); box(1.65, 0.31, 1.68, 0.44, 0.025, 0.32, 0x5e6974); railing(pen, 0, 0, 3.86, 3.86, 0x9aa3aa, 0.2, [0.9, 0.5]);
      break;
    }
    case "powerplant": {
      floor(pen, 0, 0, 5, 4, 0x8b8d8d, Style.Plain);
      for (const s of [0, 1]) { const x = -1.45 + s * 1.5, high = h * 1.35; add("cool", x, 0.05, -0.75, 1.35, high, 1.35, 0xd9d6cf, { smoke: "steam" }); add("cyl", x, 0, -0.75, 1.42, 0.05, 1.42, 0xa9a49a); for (let i = 0; i < 16; i++) { const a = (i / 16) * 6.283; box(x + Math.cos(a) * 0.68, 0.02, -0.75 + Math.sin(a) * 0.68, 0.03, 0.16, 0.03, 0x8a857b, 0, true, -a); } for (let k = 0; k < 3; k++) add("cyl", x, high * (0.93 + k * 0.03) + 0.04, -0.75, 0.93 + k * 0.012, high * 0.018, 0.93 + k * 0.012, k % 2 ? WHITE : 0xc05643, small); ladder(pen, x, 0.05, -0.05, high * 0.3); }
      const hall = h * 0.9; box(1.45, 0, 0.1, 1.6, hall, 2.2, 0x9fa9b2, Style.Industrial); box(1.45, 0, 0.1, 1.64, 0.2, 2.24, 0x7d868e); box(1.45, hall - 0.12, 0.1, 1.64, 0.12, 2.24, 0x33628f); plant(pen, 1.45, hall, 0.1, 1.4, 2); for (let i = 0; i <= 5; i++) for (const s of [-1, 1]) box(1.45 + s * 0.82, 0, -0.98 + i * 0.43, 0.05, hall, 0.06, 0x7d868e, 0, true); dock(pen, 1.15, 1.2, 1); dock(pen, 1.7, 1.2, 2);
      add("cyl", 1.9, 0, -1.35, 0.36, 0.4, 0.36, 0xa9a49a); add("cyl", 1.9, 0, -1.35, 0.26, h * 2.2, 0.26, 0xcfccc4, { smoke: "dark" }); for (const k of [2, 1.75, 1.5]) add("cyl", 1.9, h * k, -1.35, 0.29, 0.2, 0.29, 0xc05643); ladder(pen, 1.9, 0.4, -1.2, h * 1.6);
      shaft(pen, -0.9, 0, 1.2, 2.4, h * 0.4, 0.8, 0xb9c0c5, Style.Bands, { ledges: 0.32, crown: 0xe6e8e8, plant: true }); entrance(pen, -0.9, 1.6, 0x33628f); for (let i = 0; i < 3; i++) { add("cyl", -1.9 + i * 0.5, 0, 0.35, 0.36, 0.42, 0.36, 0xd4d8db); add("dome", -1.9 + i * 0.5, 0.42, 0.35, 0.36, 0.14, 0.36, 0xc3c9cd); ladder(pen, -1.9 + i * 0.5, 0, 0.54, 0.42); }
      // Pipes to the hall and a yard with transformers
      for (const z of [0.3, 0.4]) add("cyl", 0.62, 0.32, z, 0.06, 1.7, 0.06, z > 0.35 ? 0xc6863a : 0xb9c0c5, { ry: Math.PI / 2, rx: -Math.PI / 2, detail: true }); for (let i = 0; i < 3; i++) { box(0.55, 0, -0.35 + i * 0.3 - 0.9, 0.24, 0.2, 0.18, 0x6d7a72, Style.Roller, true); for (const k of [-0.07, 0, 0.07]) add("cyl", 0.55 + k, 0.2, -0.35 + i * 0.3 - 0.9, 0.02, 0.09, 0.02, 0xa8553f, { detail: 2 }); }
      railing(pen, 0, 0, 4.9, 3.9, 0x9aa3aa, 0.2, [0.7, 0.6]);
      break;
    }
    case "recycling": {
      floor(pen, 0, 0, 4, 3, 0x8b8d8d, Style.Plain);
      for (let i = 0; i < 3; i++) { const x = -1.3 + i * 1.05; add("cyl", x, 0, -0.7, 0.92, 0.3, 0.92, 0xbfc6cb); add("cyl", x, 0.3, -0.7, 0.96, 0.03, 0.96, 0xe6e8e8, small); add("cyl", x, 0.302, -0.7, 0.8, 0.032, 0.8, 0x4f93a8, { style: Style.Bare }); box(x, 0.36, -0.7, 0.92, 0.02, 0.06, 0x77808a, 0, true); for (const s of [-1, 1]) box(x, 0.42, -0.7 + s * 0.03, 0.92, 0.008, 0.008, 0xe7b53c, 0, 2); add("cyl", x, 0.33, -0.7, 0.1, 0.12, 0.1, 0x5f8a6f, small); ladder(pen, x, 0, -0.23, 0.36); }
      box(-0.5, 0, 0.55, 2.4, h * 0.8, 0.9, 0x9cb8a2, Style.Ribs); box(-0.5, 0, 0.55, 2.44, 0.14, 0.94, 0x9a9a96); box(-0.5, h * 0.8, 0.55, 2.46, 0.05, 0.96, 0x4f7f60); plant(pen, -0.5, h * 0.8 + 0.05, 0.55, 2.2, 0.7); for (let i = 0; i < 3; i++) dock(pen, -1.3 + i * 0.6, 1.0, i, 0.4, Math.min(0.42, h * 0.8 - 0.14));
      shaft(pen, 1.4, 0, 0.45, 0.9, h, 1.1, 0x7fa287, Style.Bands, { ledges: 0.32, crown: 0xe6e8e8, corners: 0x4f7f60, plant: true }); entrance(pen, 1.4, 1.0, 0x4f7f60);
      // Bales and coloured bins for sorting
      for (let i = 0; i < 5; i++) { box(0.55 + i * 0.16, 0.016, 1.3, 0.12, 0.13, 0.11, [0x33628f, 0xe0a13a, 0x3c8a4c, 0xc8453b, 0x6b7076][i], 0, true); box(0.55 + i * 0.16, 0.146, 1.3, 0.13, 0.015, 0.12, 0x3a4149, 0, true); } for (let i = 0; i < 6; i++) box(-1.7 + (i % 3) * 0.17, 0.016 + Math.floor(i / 3) * 0.11, 1.33, 0.15, 0.1, 0.12, pick([0xa57a48, 0x8fa0ae, 0xb9b2a4], i), Style.Roller, true);
      break;
    }
    case "government": {
      const stone = 0xece4d3, trim = 0xf6f1e6, y0 = 0.14, body = h * 0.7;
      floor(pen, 0, 0, 4, 3); for (let i = 0; i < 4; i++) box(0, 0, 0.02 + i * 0.03, 3.6 - i * 0.02, y0 - i * 0.035, 2.56 + i * 0.06, 0xcfc8ba);
      shaft(pen, 0, y0, -0.25, 3.1, body, 1.6, stone, Style.Residential, { ledges: 0.6, ledge: trim, corners: trim, base: 0xb9b1a0 }); crown(pen, 0, y0 + body, -0.25, 3.1, 1.6, trim, 0.12); for (let i = 0; i < 13; i++) for (const s of [-1, 1]) box(-1.5 + i * 0.25, y0 + body - 0.07, -0.25 + s * 0.83, 0.06, 0.04, 0.05, trim, 0, 2);
      for (const s of [-1, 1]) for (let i = 0; i < 3; i++) box(s * (1.15 + i * 0.17), y0, 0.565, 0.05, body, 0.03, trim, 0, true);
      for (let i = 0; i < 7; i++) { const x = -0.9 + i * 0.3; add("cyl", x, y0, 0.78, 0.11, h * 0.6, 0.11, WHITE); box(x, y0 + h * 0.6 - 0.04, 0.78, 0.15, 0.04, 0.15, trim, 0, true); box(x, y0, 0.78, 0.15, 0.035, 0.15, trim, 0, true); }
      box(0, y0 + h * 0.6, 0.72, 2.12, 0.09, 0.42, trim); add("prism", 0, y0 + h * 0.6 + 0.09, 0.72, 2.12, 0.36, 0.42, 0xe4dbc8); add("cyl", 0, y0 + h * 0.6 + 0.17, 0.935, 0.17, 0.012, 0.17, YELLOW, { rx: Math.PI / 2, detail: true }); for (const x of [-0.45, 0, 0.45]) { box(x, y0, 0.56, 0.24, 0.36, 0.03, 0x5b3a26, 0, true); box(x, y0 + 0.05, 0.578, 0.17, 0.26, 0.01, 0x8fb6c8, Style.Bare, 2); }
      const t = 0.1 + y0 + body; add("cyl", 0, t, -0.25, 1, 0.4, 1, stone); for (let i = 0; i < 12; i++) { const a = (i / 12) * 6.283; add("cyl", Math.cos(a) * 0.52, t, -0.25 + Math.sin(a) * 0.52, 0.05, 0.38, 0.05, WHITE, small); } add("cyl", 0, t + 0.38, -0.25, 1.14, 0.05, 1.14, trim); add("dome", 0, t + 0.42, -0.25, 1.05, 1, 1.05, 0x5b8f8a); add("cyl", 0, t + 0.88, -0.25, 0.2, 0.16, 0.2, trim); add("dome", 0, t + 1.04, -0.25, 0.21, 0.18, 0.21, 0x5b8f8a); flag(pen, 0, -0.25, 0x3984ff, 0.75, t + 1.1);
      box(0, 0.012, 1.3, 0.5, 0.014, 0.4, 0xd9d3c4, Style.Paving); for (const s of [-1, 1]) { box(s * 1.2, 0.012, 1.32, 1.3, 0.014, 0.26, LAWN); hedge(pen, s * 1.2, 1.22, 1.2, 0.05); for (let i = 0; i < 3; i++) flag(pen, s * (0.5 + i * 0.3), 1.4, [0x3984ff, 0xf0b429, accent][i], 1); lampPost(pen, s * 0.3, 1.35); }
      break;
    }
    case "oilwell": case "mine": case "quarry": case "farm": siteParts(pen, b.kind); break;
    case "road": break;
  }
  if (b.level > 1 && b.kind !== "park" && b.kind !== "solar") box(-w / 2 + 0.25, 0, d / 2 - 0.2, 0.1, 0.5 + 0.25 * b.level, 0.1, 0x49c6ff, 0, true);
  return out;
}
