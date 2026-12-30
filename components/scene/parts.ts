import { CATALOG, type Kind } from "@/sim/catalog";
import { hash01 } from "@/sim/rng";
import { bench, entrance, houseParts, playground, rooftop } from "./houses";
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
/** Facade patterns drawn by the shader. */
export const enum Style { Plain, Residential, Glass, Bands, Industrial, Scaffold }
export interface Part {
  geo: Geo; x: number; y: number; z: number; sx: number; sy: number; sz: number;
  ry: number; rx: number; color: number; style: Style; detail: boolean;
  /** what comes out of the top of a chimney */
  smoke?: "dark" | "steam" | "flame";
  /** drawn by Outskirts.tsx because it moves */
  move?: "beam"; phase?: number;
}
interface Extra { style?: Style; detail?: boolean; ry?: number; rx?: number; smoke?: Part["smoke"]; move?: "beam"; phase?: number }
/** Tools for composing a building out of simple shapes. The middle of the footprint is 0, the ground is 0. */
export interface Pen {
  add: (geo: Geo, x: number, y: number, z: number, sx: number, sy: number, sz: number, color: number, o?: Extra) => void;
  box: (x: number, y: number, z: number, sx: number, sy: number, sz: number, color: number, style?: Style, detail?: boolean, ry?: number) => void;
  tree: (x: number, z: number, s?: number) => void;
  /** the same number for the same object and n */
  r: (n: number) => number;
  pick: <T>(list: T[], n?: number) => T;
}

const WALLS = [0xe9e2d6, 0xd9cfc1, 0xcfd6dc, 0xe3d3bd, 0xc9b8a6, 0xdfe3e6], ACCENTS = [0xc06a4a, 0x3f7f8c, 0xd9a441, 0x5a7f5f, 0x7a5f8f];
const ROOFS = [0xa9563f, 0x8d4a3a, 0x5a6472, 0x6f4e3f];
const GLASS = [0x7f9fbf, 0x6d8aa8, 0x8fb0c4, 0x5f7f9c, 0x93a7b8];
const CONCRETE = 0xb9bec5, DARK = 0x77808a, WHITE = 0xf2f4f6, GRASS = 0x5f8f55, YELLOW = 0xe7b53c;

export function partsFor(b: SceneBuilding): Part[] {
  const out: Part[] = [];
  const [w, d] = CATALOG[b.kind].size;
  const r = (n: number) => hash01(b.seed, n);
  const pick = <T,>(list: T[], n = 0) => list[Math.floor(r(90 + n) * list.length)];
  const add: Pen["add"] = (geo, x, y, z, sx, sy, sz, color, o = {}) =>
    out.push({ geo, x, y, z, sx, sy, sz, color, style: o.style ?? Style.Plain, detail: o.detail ?? false, ry: o.ry ?? 0, rx: o.rx ?? 0, ...(o.smoke ? { smoke: o.smoke } : {}), ...(o.move ? { move: o.move, phase: o.phase } : {}) });
  const box = (x: number, y: number, z: number, sx: number, sy: number, sz: number, color: number, style = Style.Plain, detail = false, ry = 0) =>
    add("box", x, y, z, sx, sy, sz, color, { style, detail, ry });
  const small = { detail: true };
  const tree = (x: number, z: number, s = 0.8) => add("tree", x, 0.04, z, s, s, s, 0xffffff, small);
  const pen: Pen = { add, box, tree, r, pick };
  const vents = (x: number, y: number, z: number, sx: number, sz: number, n: number) => {
    for (let i = 0; i < n; i++)
      box(x + (r(20 + i) - 0.5) * sx * 0.7, y, z + (r(30 + i) - 0.5) * sz * 0.7, 0.16 + 0.2 * r(40 + i), 0.1 + 0.1 * r(50 + i), 0.16 + 0.14 * r(60 + i), 0x8d96a1, 0, true);
  };
  const accent = pick(ACCENTS, 5), rail = r(77) < 0.4 ? 0x9fb7c4 : r(78) < 0.5 ? accent : 0xb9c0c6;
  const balconies = (x: number, z: number, sx: number, h: number, side: 1 | -1) => {
    const floors = Math.min(9, Math.floor(h / 0.3));
    const cols = Math.max(1, Math.floor(sx / 0.75));
    for (let f = 1; f < floors; f++)
      for (let c = 0; c < cols; c++)
        { const bx = x + (c - (cols - 1) / 2) * (sx / cols), y = f * 0.3 + 0.01; box(bx, y, z + side * 0.07, 0.36, 0.022, 0.15, 0xe8e6e0, 0, true); box(bx, y + 0.02, z + side * 0.14, 0.36, 0.085, 0.012, rail, 0, true); }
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
      const c = pick(WALLS), c2 = pick(WALLS, 3), s = Style.Residential;
      const slab = (x: number, z: number, sx: number, sz: number, sh: number, col = c) => {
        box(x, 0, z, sx, sh, sz, col, s);
        box(x, sh, z, sx + 0.06, 0.06, sz + 0.06, DARK);
        box(x, 0, z, sx + 0.03, 0.07, sz + 0.03, 0x8d8a84);
        rooftop(pen, x, sh + 0.06, z, sx, sz, Math.round(x * 7 + z * 3) & 7);
        vents(x, sh + 0.06, z, sx, sz, 2);
      };
      /** Coloured strip with the windows of the staircase over a door. */
      const stairs = (x: number, z: number, sh: number) => { box(x, 0, z, 0.36, sh + 0.12, 0.05, accent, Style.Bands); entrance(pen, x, z + 0.025, accent); };
      if (b.variant === 0) { slab(0, -0.85, 2.6, 0.85, h); slab(-0.88, 0.45, 0.85, 1.7, h * 0.72, c2); balconies(0.42, -0.42, 1.5, h, 1); stairs(-0.2, -0.41, h); playground(pen, 0.75, 0.75); bench(pen, 0.2, 0.25); box(0.35, 0.01, 0.05, 1.7, 0.012, 0.16, 0xc3b8a4, 0, true); }
      else if (b.variant === 1) { slab(0, -0.9, 2.6, 0.75, h); slab(-0.95, 0.35, 0.7, 1.75, h * 0.8); slab(0.95, 0.35, 0.7, 1.75, h * 0.8); balconies(-0.3, -0.52, 0.6, h, 1); stairs(0.25, -0.51, h); playground(pen, 0, 0.95); bench(pen, 0, 0.35); }
      else if (b.variant === 2) { slab(-0.75, 0, 0.85, 2.5, h, c2); slab(0.75, 0, 0.85, 2.5, h * 0.86); entrance(pen, -0.75, 1.25, accent); entrance(pen, 0.75, 1.25, accent); for (const x of [-0.75, 0.75]) box(x, 0.4, 1.25, 0.18, h * (x < 0 ? 1 : 0.86) - 0.4, 0.03, accent, Style.Bands); for (let i = 0; i < 3; i++) bench(pen, 0, -0.7 + i * 0.6, "z"); box(0, 0.01, 0.1, 0.24, 0.012, 2.4, 0xc3b8a4, 0, true); }
      else { slab(-0.7, -0.6, 1.2, 1.2, h * 1.15); slab(0.65, -0.6, 1.3, 1.2, h * 0.85, c2); slab(-0.1, 0.75, 2.4, 0.9, h * 0.55); balconies(0.85, 0.0, 0.7, h * 0.85, 1); entrance(pen, 0.3, 0, accent); entrance(pen, -0.6, 1.2, accent); entrance(pen, 0.4, 1.2, accent); box(-0.7, h * 1.15 - 0.22, -0.6, 1.23, 0.14, 1.23, accent); }
      tree(b.variant === 3 ? 1.25 : 0.2, 0.7, 0.65); tree(b.variant === 3 ? -1.3 : 0.35, 1.15, 0.55);
      break;
    }
    case "tower": {
      const c = pick(WALLS), g = pick(GLASS);
      box(0, 0, 0, 2.5, 0.5, 2.5, 0x9aa3ad, Style.Bands);
      if (b.variant === 0) { box(0, 0.5, 0, 1.5, h - 0.5, 1.5, c, Style.Residential); box(0, h, 0, 1.0, 0.5, 1.0, g, Style.Glass); balconies(0, 0.75, 1.5, h, 1); for (const s of [-1, 1]) box(s * 0.77, 0.5, 0, 0.05, h - 0.4, 0.4, accent, Style.Bands); }
      else if (b.variant === 1) { box(-0.6, 0.5, -0.4, 1, h - 0.5, 1, c, Style.Residential); box(0.6, 0.5, 0.4, 1, h * 0.8 - 0.5, 1, c, Style.Residential); box(-0.6, h, -0.4, 0.7, 0.3, 0.7, DARK); balconies(0.6, 0.9, 1, h * 0.7, 1); for (let i = 1; i < 4; i++) { box(-0.6, 0.5 + ((h - 0.5) * i) / 4, -0.4, 1.05, 0.06, 1.05, accent); } }
      else if (b.variant === 2) { box(0, 0.5, 0, 2.2, h * 0.75, 0.95, c, Style.Residential); box(-0.35, h * 0.75 + 0.5, 0, 1.3, h * 0.2, 0.95, c, Style.Residential); balconies(0, 0.48, 2.1, h * 0.75, 1); rooftop(pen, 0.75, h * 0.75 + 0.5, 0, 0.6, 0.9); box(1.1, 0.5, 0, 0.05, h * 0.75, 0.3, accent, Style.Bands); }
      else { box(0, 0.5, 0, 1.45, h - 0.5, 1.45, g, Style.Glass, false, Math.PI / 4); box(0, h, 0, 1.55, 0.08, 1.55, WHITE, 0, false, Math.PI / 4); }
      entrance(pen, 0, 1.25, accent); for (const s of [-1, 1]) { box(s * 0.8, 0.5, 0.95, 0.7, 0.07, 0.4, 0x5f8f55, 0, true); bench(pen, s * 0.7, 1.4); }
      vents(0, h + 0.05, 0, 0.9, 0.9, 3); tree(1.3, 1.3, 0.5); tree(-1.3, 1.3, 0.5);
      break;
    }
    case "office": {
      const g = pick(GLASS), s = b.variant % 2 ? Style.Bands : Style.Glass;
      if (b.variant < 2) { box(-0.2, 0, -0.2, 2.1, h, 1.9, g, s); box(0.75, 0, 0.75, 1.2, h * 0.45, 1.1, CONCRETE, Style.Bands); box(-0.2, h, -0.2, 2.16, 0.07, 1.96, DARK); vents(-0.2, h + 0.07, -0.2, 1.8, 1.6, 4); }
      else { box(-0.65, 0, 0, 1.1, h, 2.4, g, s); box(0.7, 0, 0, 1.1, h * 0.7, 2.4, g, s); box(0.05, 0, 0, 0.5, h * 0.55, 1, 0xa9c6d8, Style.Glass); vents(-0.65, h, 0, 0.9, 2, 3); vents(0.7, h * 0.7, 0, 0.9, 2, 3); }
      tree(1.3, -1.2, 0.55); tree(-1.3, 1.3, 0.5);
      break;
    }
    case "skyscraper": {
      const g = pick(GLASS), s = Style.Glass;
      box(0, 0, 0, 2.7, 0.55, 2.7, 0x9aa3ad, Style.Bands);
      if (b.variant === 0) {
        box(0, 0.55, 0, 2, h * 0.5, 2, g, s); box(0, h * 0.5 + 0.55, 0, 1.5, h * 0.3, 1.5, g, s); box(0, h * 0.8 + 0.55, 0, 1, h * 0.2, 1, g, s);
        add("cyl", 0, h + 0.55, 0, 0.09, 1.6, 0.09, 0xd7dde3);
      } else if (b.variant === 1) {
        const n = 7;
        for (let i = 0; i < n; i++) box(0, 0.55 + (i * h) / n, 0, 1.75 - i * 0.07, h / n, 1.75 - i * 0.07, g, s, false, i * 0.14);
      } else if (b.variant === 2) {
        box(-0.62, 0.55, 0, 0.95, h, 1.7, g, s); box(0.62, 0.55, 0, 0.95, h * 0.82, 1.7, g, s);
        box(0, h * 0.55, 0, 0.6, 0.35, 0.7, WHITE, Style.Bands); box(-0.62, h + 0.55, 0, 0.6, 0.3, 1.1, DARK); vents(0.62, h * 0.82 + 0.55, 0, 0.8, 1.3, 3);
      } else {
        box(0, 0.55, 0, 1.9, h * 0.9, 1.25, g, Style.Bands); box(0.25, 0.55, 0, 1.2, h, 1.45, pick(GLASS, 2), s);
        add("prism", 0.25, h + 0.55, 0, 1.2, 0.8, 1.45, 0x9fb4c6);
      }
      for (let i = 0; i < 4; i++) tree(i % 2 ? 1.38 : -1.38, i < 2 ? 1.38 : -1.38, 0.45);
      break;
    }
    case "techpark": {
      const g = pick(GLASS);
      box(-0.95, 0, -0.9, 1.7, h, 1.7, g, Style.Glass); box(-0.95, h, -0.9, 1.6, 0.08, 1.6, GRASS);
      box(1, 0, -0.9, 1.5, h * 0.7, 1.7, WHITE, Style.Bands); box(-0.9, 0, 1.05, 1.8, h * 0.6, 1.3, WHITE, Style.Bands);
      add("dome", 1, 0, 1.05, 1.5, 1.3, 1.5, 0x9cc7dc);
      for (let i = 0; i < 3; i++) add("box", 0.55 + i * 0.45, h * 0.7 + 0.1, -0.9, 0.34, 0.04, 1.3, 0x27435f, { rx: 0, detail: true });
      vents(-0.9, h * 0.6, 1.05, 1.5, 1, 3); tree(0.1, 0.2, 0.7); tree(0, 1.75, 0.6); tree(1.8, 0.05, 0.6);
      break;
    }
    case "factory": {
      const c = pick([0xb0a28c, 0x9da4a8, 0xa9927d]);
      box(-0.3, 0, -0.15, 3, h, 2.1, c, Style.Industrial);
      for (let i = 0; i < 4; i++) add("prism", -1.42 + i * 0.75, h, -0.15, 0.74, 0.36, 2.1, 0x68727c);
      for (let i = 0; i < 2; i++) {
        const ch = h * 2.1 + r(i) * 0.8;
        add("cyl", 1.55, 0, -0.9 + i * 0.6, 0.24, ch, 0.24, 0xc9c5bd, { smoke: "dark" }); add("cyl", 1.55, ch - 0.35, -0.9 + i * 0.6, 0.27, 0.16, 0.27, 0xc05643, small);
      }
      add("cyl", 1.5, 0, 0.75, 0.7, 0.75, 0.7, 0xd4d8db); box(-0.7, 0, 1.13, 1.4, 0.55, 0.5, 0x7f8a95, Style.Bands);
      vents(-0.3, h, 0.6, 2.4, 0.5, 2);
      break;
    }
    case "warehouse": {
      const c = pick([0x8fa0ae, 0xb7b0a3, 0x7d8b86]);
      for (let i = 0; i < 2; i++) { box(-0.98 + i * 1.95, 0, -0.35, 1.8, h * 0.8, 1.9, c, Style.Industrial); add("prism", -0.98 + i * 1.95, h * 0.8, -0.35, 1.9, 0.26, 1.96, 0x5e6974, { ry: 0 }); }
      for (let i = 0; i < 8; i++) box(-1.6 + (i % 5) * 0.72, i < 5 ? 0 : 0.2, 1.1, 0.6, 0.2, 0.24, pick([0xc25b3f, 0x3f77a8, 0xd9a13b, 0x4f8a68], i), 0, i > 4);
      break;
    }
    case "mall": {
      box(0, 0, -0.45, 3.6, h, 2.6, 0xd8d3ca, Style.Bands); box(0, 0, 0.95, 1.3, h * 1.25, 0.5, 0x8fc0d8, Style.Glass);
      add("cyl", 0, h, -0.45, 1.5, 0.28, 1.5, 0x9fd0e2); vents(-1.2, h, -0.5, 0.9, 1.8, 3); vents(1.2, h, -0.5, 0.9, 1.8, 3);
      break;
    }
    // Shown while a site is chosen and as the outline of a selection. The finished building is drawn by street/shops.ts
    case "shops": for (let i = -1; i <= 1; i++) { box(i, 0, -0.15, 0.94, h, 1.1, WALLS[i + 1], Style.Bands); box(i, h * 0.55, 0.48, 0.9, 0.06, 0.24, ROOFS[i + 1]); } break;
    case "diner": box(0.2, 0, -0.1, 1.5, h, 1.1, WALLS[0], Style.Bands); box(0.2, h, -0.1, 1.6, 0.08, 1.2, 0xdd3520); break;
    case "fuel": box(0, h * 1.05, 0.15, 2.2, 0.1, 1.3, 0x0c2948); for (const s of [-0.7, 0.7]) box(s, 0, 0.15, 0.1, h * 1.05, 0.1, CONCRETE); box(0, 0, -0.95, 1.6, h * 0.8, 0.6, WHITE, Style.Bands); break;
    case "carwash": box(0, 0, -0.45, 1.8, h, 0.7, 0x0d69cb, Style.Bands); box(0, h, -0.45, 1.9, 0.07, 0.8, WHITE); break;
    case "school": {
      box(0, 0, -0.9, 2.7, h, 0.8, 0xe8d9ae, Style.Residential); box(-1, 0, 0.1, 0.7, h * 0.8, 1.3, 0xe8d9ae, Style.Residential);
      box(0, h, -0.9, 2.76, 0.07, 0.86, 0xb5683e); box(0.4, 0.03, 0.55, 1.6, 0.03, 1.35, 0x4d8a5b); box(0.4, 0.05, 0.55, 0.03, 0.03, 1.3, WHITE, 0, true);
      box(0.4, 0.06, 0.55, 1.2, 0.02, 0.03, WHITE, 0, true); add("cyl", -0.2, h, -0.9, 0.05, 0.9, 0.05, 0xd0d4d8, small); box(-0.03, h + 0.65, -0.9, 0.32, 0.2, 0.02, 0x3984ff, 0, true);
      tree(1.32, -0.25, 0.5);
      break;
    }
    case "university": {
      const c = 0xdcc9a8;
      box(0, 0, -0.9, 2, h, 1.4, c, Style.Residential); add("dome", 0, h, -0.9, 1.3, 1.1, 1.3, 0x6f9c93); add("cyl", 0, h, -0.9, 1.34, 0.16, 1.34, 0xe9dfca);
      for (const s of [-1, 1]) { box(s * 1.65, 0, -0.7, 1.25, h * 0.72, 1.9, c, Style.Residential); add("prism", s * 1.65, h * 0.72, -0.7, 1.35, 0.32, 2, 0x7a5444); box(s * 1.9, 0, 1.15, 0.9, h * 0.6, 1.1, 0xc7d5de, Style.Bands); }
      for (let i = 0; i < 6; i++) add("cyl", -0.8 + i * 0.32, 0, -0.1, 0.1, h * 0.72, 0.1, WHITE, small);
      add("prism", 0, h * 0.72, -0.12, 2, 0.34, 0.3, 0xe9dfca, { ry: 0 }); box(0, 0.03, 1.05, 2.4, 0.03, 1.2, GRASS); box(0, 0.06, 1.05, 0.28, 0.015, 1.3, 0xd9d3c4, 0, true);
      tree(-0.8, 1.2, 0.75); tree(0.8, 1.2, 0.75); tree(-0.8, 0.7, 0.6); tree(0.8, 0.7, 0.6);
      break;
    }
    case "clinic": case "hospital": {
      const big = b.kind === "hospital", red = 0xe05252;
      if (big) {
        box(-0.6, 0, -0.5, 2.4, h, 1.2, WHITE, Style.Bands); box(1.15, 0, 0.1, 1.2, h * 0.65, 2.3, WHITE, Style.Bands); box(-0.6, 0, 0.7, 2, h * 0.3, 1.1, 0xcfe0ea, Style.Glass);
        add("cyl", 1.15, h * 0.65, 0.2, 0.95, 0.05, 0.95, 0x46586b); box(1.15, h * 0.65 + 0.06, 0.2, 0.1, 0.01, 0.5, WHITE, 0, true); box(1.15, h * 0.65 + 0.06, 0.2, 0.35, 0.01, 0.1, WHITE, 0, true);
        box(-0.6, h * 0.7, 0.12, 0.16, 0.55, 0.05, red); box(-0.6, h * 0.7 + 0.195, 0.12, 0.55, 0.16, 0.05, red); vents(-0.6, h, -0.5, 2, 1, 3);
      } else {
        box(0, 0, -0.2, 1.6, h, 1.1, WHITE, Style.Bands); box(0, h, -0.2, 1.66, 0.06, 1.16, 0x5fb0a5); box(0, 0, 0.5, 0.7, 0.4, 0.4, 0xcfe0ea, Style.Glass);
        box(0.5, h * 0.45, 0.36, 0.1, 0.36, 0.04, red); box(0.5, h * 0.45 + 0.13, 0.36, 0.36, 0.1, 0.04, red);
      }
      tree(-w / 2 + 0.3, d / 2 - 0.3, 0.5);
      break;
    }
    case "police": {
      box(0, 0, -0.1, 1.6, h, 1.3, 0xd5dbe2, Style.Bands); box(0, h * 0.42, -0.1, 1.64, 0.14, 1.34, 0x2f62c9); box(0, h, -0.1, 1.64, 0.06, 1.34, DARK);
      add("cyl", 0.5, h, -0.4, 0.05, 1, 0.05, 0xc7ced5);
      break;
    }
    case "fire": {
      box(-0.2, 0, 0, 1.3, h * 0.8, 1.4, 0xc9553f, Style.Plain); for (let i = 0; i < 2; i++) box(-0.52 + i * 0.6, 0, 0.71, 0.45, 0.45, 0.04, WHITE, 0, true);
      box(0.68, 0, -0.35, 0.42, h * 1.9, 0.42, 0xb2482f); box(-0.2, h * 0.8, 0, 1.36, 0.06, 1.46, DARK);
      break;
    }
    case "transit": {
      box(0, 0, 0, 2.7, 0.08, 1.6, 0xa9b0b8); box(0, h * 0.72, 0, 2.6, 0.08, 1.5, 0x3984ff); box(0, h * 0.72 + 0.08, 0, 2.3, 0.05, 1.1, 0xdfe7ee);
      for (let i = 0; i < 4; i++) add("cyl", -1.05 + i * 0.7, 0.08, 0, 0.08, h * 0.66, 0.08, WHITE);
      box(-0.95, 0.08, 0, 0.5, 0.42, 0.5, 0x9fc7da, Style.Glass); for (let i = 0; i < 2; i++) box(0.2 + i * 0.5, 0.1, i ? 0.45 : -0.45, 0.8, 0.24, 0.24, 0xf0b429, Style.Bands);
      break;
    }
    case "park": {
      box(0, 0, 0, 2.9, 0.05, 2.9, 0x5c9350); add("cyl", 0.55, 0.05, 0.4, 1.1, 0.02, 0.9, 0x4f9fc4); box(-0.2, 0.055, 0, 0.22, 0.01, 2.8, 0xd8cdb4); box(0, 0.055, -0.55, 2.8, 0.01, 0.22, 0xd8cdb4);
      add("cyl", -0.85, 0.05, -0.95, 0.5, 0.35, 0.5, 0xeee7d8, small); add("dome", -0.85, 0.4, -0.95, 0.62, 0.4, 0.62, 0x8a5a44, small);
      for (let i = 0; i < 11; i++) { const a = i * 2.4, q = 0.75 + 0.55 * r(i); const x = Math.cos(a) * q, z = Math.sin(a) * q; if (Math.hypot(x - 0.55, z - 0.4) > 0.6) add("tree", x, 0.04, z, 0.7, 0.75, 0.7, 0xffffff); }
      break;
    }
    case "solar": {
      box(0, 0, 0, 3.8, 0.03, 3.8, 0x7d8a63);
      for (let i = 0; i < 6; i++) for (let j = 0; j < 3; j++) add("box", -1.2 + j * 1.2, 0.18, -1.55 + i * 0.62, 1.1, 0.03, 0.44, 0x1d3f6e, { rx: 0.5 });
      box(1.65, 0, 1.6, 0.4, 0.3, 0.3, 0xd3d8dc, 0, true);
      break;
    }
    case "powerplant": {
      for (const s of [0, 1]) add("cool", -1.45 + s * 1.5, 0, -0.75, 1.35, h * 1.35, 1.35, 0xd9d6cf, { smoke: "steam" });
      box(1.45, 0, 0.1, 1.6, h * 0.9, 2.2, 0x9fa9b2, Style.Industrial); add("cyl", 1.9, 0, -1.35, 0.26, h * 2.2, 0.26, 0xcfccc4, { smoke: "dark" }); add("cyl", 1.9, h * 2, -1.35, 0.29, 0.2, 0.29, 0xc05643);
      box(-0.9, 0, 1.1, 2.4, h * 0.4, 0.9, 0x7f8a95, Style.Bands); for (let i = 0; i < 3; i++) add("cyl", -1.9 + i * 0.5, 0, 0.35, 0.36, 0.42, 0.36, 0xd4d8db, small);
      break;
    }
    case "recycling": {
      for (let i = 0; i < 3; i++) { add("cyl", -1.3 + i * 1.05, 0, -0.7, 0.92, 0.3, 0.92, 0xbfc6cb); add("cyl", -1.3 + i * 1.05, 0.3, -0.7, 0.8, 0.02, 0.8, 0x4f93a8); }
      box(-0.5, 0, 0.7, 2.4, h * 0.8, 1, 0x7fa287, Style.Industrial); box(1.4, 0, 0.6, 0.9, h, 1.2, 0x5f8a6f, Style.Bands); vents(-0.5, h * 0.8, 0.7, 2, 0.8, 3);
      break;
    }
    case "government": {
      box(0, 0, 0, 3.6, 0.14, 2.6, 0xcfc8ba); box(0, 0.14, -0.25, 3.1, h * 0.7, 1.6, 0xece4d3, Style.Residential); box(0, 0.14 + h * 0.7, -0.25, 3.2, 0.1, 1.7, 0xd8cfbd);
      for (let i = 0; i < 7; i++) add("cyl", -0.9 + i * 0.3, 0.14, 0.75, 0.11, h * 0.6, 0.11, WHITE); add("prism", 0, 0.14 + h * 0.6, 0.72, 2.1, 0.36, 0.4, 0xe4dbc8);
      add("cyl", 0, 0.24 + h * 0.7, -0.25, 1, 0.4, 1, 0xece4d3); add("dome", 0, 0.64 + h * 0.7, -0.25, 1.05, 1, 1.05, 0x5b8f8a); add("cyl", 0, 1.1 + h * 0.7, -0.25, 0.04, 0.9, 0.04, YELLOW, small);
      break;
    }
    case "oilwell": case "mine": case "quarry": case "farm": siteParts(pen, b.kind); break;
    case "road": break;
  }
  if (b.level > 1 && b.kind !== "park" && b.kind !== "solar") box(-w / 2 + 0.25, 0, d / 2 - 0.2, 0.1, 0.5 + 0.25 * b.level, 0.1, 0x49c6ff, 0, true);
  return out;
}
