import type { Rect } from "@/sim/layout";
import { ASPHALT, hedge, KERB, lampPost, LAWN, planter, railing } from "../details";
import { bench } from "../houses";
import { Style, type Pen } from "../parts";
import { iceCream, slides, swings } from "../play";
import { fairPlan, squarePlan } from "./plan";

const STONE = 0xd8cdb8, WARM = 0xc9b699;
/** Paths, fences, beds and kiosks between the rides, see Fun.ts for everything that comes from Blender. */
export function fairParts(pen: Pen, r: Rect) {
  const { add, box, tree } = pen, p = fairPlan(r), { hw, hd, coaster: c } = p, disc = (x: number, z: number, s: number, y = 0.013, color = STONE) => add("cyl", x, y, z, s, 0.012, s, color, { style: Style.Paving });
  box(0, 0, 0, r.w - 0.06, 0.012, r.d - 0.06, LAWN);
  // One broad way from the gate, round squares under the rides
  box(0, 0.012, (hd + p.carousel.z) / 2, 1.0, 0.012, hd - p.carousel.z, STONE, Style.Paving); disc(p.carousel.x, p.carousel.z, 2.0, 0.0135); disc(p.chairs.x, p.chairs.z, 1.95, 0.013, WARM);
  box((p.wheel.x + 0.4) / 1, 0.012, p.wheel.z + 0.35, 2.3, 0.0125, 1.7, WARM, Style.Paving); box(p.ship.x + 0.12, 0.012, p.ship.z, 1.7, 0.0125, 1.2, WARM, Style.Paving); box((p.wheel.x + p.carousel.x) / 2 + 0.15, 0.012, (p.wheel.z + p.carousel.z) / 2 + 0.5, 2.2, 0.0115, 0.8, STONE, Style.Paving);
  box(-hw + 1.2, 0.012, hd - 1.35, 2.2, 0.0118, 1.9, STONE, Style.Paving); box((p.chairs.x + 0.3) / 2, 0.012, p.chairs.z + 0.3, p.chairs.x, 0.0118, 0.6, STONE, Style.Paving);
  // Fence around the block with an opening at the gate
  railing(pen, 0, 0, r.w - 0.2, r.d - 0.2, 0xf4f4f0, 0.15, [0, 1.3]); for (const s of [-1, 1]) { hedge(pen, s * (hw / 2 + 0.4), hd - 0.17, hw - 1.0, 0.07, 0.11); hedge(pen, s * (hw - 0.17), 0, 0.07, r.d - 0.6, 0.11); } hedge(pen, 0, -hd + 0.17, r.w - 0.6, 0.07, 0.11);
  // Station of the roller coaster: platform, roof on posts, steps and a queue
  const sx = c.x0 + (c.x1 - c.x0) * 0.42, sz = c.z1 + 0.2; box(sx, 0, sz, 1.3, 0.15, 0.24, 0x9a8d7a); box(sx, 0.15, sz, 1.3, 0.012, 0.24, 0x8a5f3c); box(sx, 0.155, sz - 0.115, 1.3, 0.008, 0.02, 0xf2b52e, Style.Bare, true);
  for (let i = -2; i <= 2; i++) { box(sx + i * 0.3, 0.15, sz + 0.1, 0.025, 0.36, 0.025, 0xf4f4f0, 0, true); box(sx + i * 0.3, 0, c.z1 - 0.16, 0.025, 0.51, 0.025, 0xf4f4f0, 0, true); } add("prism", sx, 0.51, c.z1 + 0.02, 1.46, 0.15, 0.52, 0x2f78c4); box(sx, 0.47, sz + 0.13, 0.66, 0.13, 0.02, 0xd84a3a, Style.Bare); for (let i = 0; i < 7; i++) box(sx - 0.24 + i * 0.08, 0.5, sz + 0.144, 0.05, 0.07, 0.006, 0xf9e9b8, Style.Bare, true);
  for (let i = 0; i < 3; i++) box(sx + 0.72 + i * 0.05, 0, sz, 0.05, 0.12 - i * 0.04, 0.22, 0xb9b2a4, 0, true); for (let i = 0; i < 3; i++) box(sx + 0.35 - i * 0.02, 0.08, sz + 0.2 + i * 0.07, 0.9, 0.008, 0.008, 0xc9ced2, 0, true);
  iceCream(pen, p.kiosk.x, p.kiosk.z); if (r.w > 6) { slides(pen, -hw + 1.0, hd - 2.25); } if (r.d > 7) swings(pen, p.chairs.x, 0.08);
  for (const [x, z] of [[0.42, hd - 1.2], [-0.42, hd - 1.8], [-0.98, p.carousel.z - 0.4], [0.95, p.carousel.z + 0.4]]) { bench(pen, x, z, Math.abs(x) < 0.5 ? "z" : "x"); }
  for (const [x, z] of [[-0.56, hd - 0.75], [0.56, hd - 0.75], [-0.56, hd - 2.0], [0.56, hd - 2.0], [-hw + 1.9, -0.25], [-hw + 0.3, -0.35], [hw - 0.3, 0.2], [-hw + 2.4, hd - 0.4]]) lampPost(pen, x, z);
  for (const [x, z] of [[-1.2, p.carousel.z + 0.6], [1.2, p.carousel.z - 0.5], [-0.62, hd - 1.45], [0.62, hd - 1.5]]) { add("cyl", x, 0.012, z, 0.34, 0.03, 0.34, 0xb9b2a4); for (let i = 0; i < 9; i++) { const a = i * 2.4, q = 0.03 + 0.012 * i; add("dome", x + Math.cos(a) * q, 0.04, z + Math.sin(a) * q, 0.07, 0.07, 0.07, [0xd8647a, 0xe8c25a, 0x8f6fb8, 0xf4f4f0][i % 4], { detail: true }); } }
  for (const [x, z, s] of [[hw - 0.35, hd - 0.4, 0.7], [-hw + 0.36, hd - 0.36, 0.6], [hw - 1.9, hd - 0.42, 0.6], [-hw + 0.35, -hd + 0.36, 0.7], [-hw + 2.75, -hd + 0.3, 0.6], [hw - 0.34, hd - 3.2, 0.6]]) tree(x, z, s);
  // Trees on the lawns between the rides, away from paths and rails
  for (const [x, z, s] of [[-1.65, p.carousel.z + 0.2, 0.6], [-1.75, p.carousel.z - 0.75, 0.5], [hw - 1.0, 0.3, 0.55], [hw - 1.75, 0.55, 0.5], [1.45, hd - 1.15, 0.5], [-hw + 0.35, -0.75, 0.55], [-0.35, -hd + 1.0, 0.6], [-0.3, -hd + 2.0, 0.5], [0.9, hd - 3.05, 0.45]]) tree(x, z, s);
  for (const [x, z] of [[-1.45, p.carousel.z + 0.75], [1.3, hd - 1.55], [hw - 1.35, 0.42]]) hedge(pen, x, z, 0.5, 0.09, 0.09);
  box(0, 0.0, hd - 0.04, 1.0, 0.014, 0.1, ASPHALT, 0, 2);
}

/** The main square. In winter a rink lies in front of the tree, in summer a fountain. */
export function squareParts(pen: Pen, r: Rect, winter: boolean) {
  const { add, box, tree } = pen, p = squarePlan(r), { hw, hd, rink: k } = p, t = p.tree;
  box(0, 0, 0, r.w - 0.04, 0.016, r.d - 0.04, STONE, Style.Paving); add("cyl", t.x, 0.012, t.z, 2.35, 0.012, 2.35, 0xb98f76, { style: Style.Paving }); add("cyl", t.x, 0.0125, t.z, 2.0, 0.012, 2.0, 0xcfc4b0, { style: Style.Paving });
  const rounded = (sx: number, sz: number, y: number, h: number, c: number, style: Style, detail = false) => { const q = Math.min(sx, sz) * 0.5; box(k.x, y, k.z, sx * 2 - q * 2, h, sz * 2, c, style, detail); box(k.x, y, k.z, sx * 2, h, sz * 2 - q * 2, c, style, detail); for (const a of [-1, 1]) for (const b of [-1, 1]) add("cyl", k.x + a * (sx - q), y, k.z + b * (sz - q), q * 2, h, q * 2, c, { style, detail }); };
  if (winter) {
    rounded(k.rx + 0.05, k.rz + 0.05, 0.014, 0.012, 0x6f94ad, Style.Bare); rounded(k.rx, k.rz, 0.018, 0.012, 0xcfe4ef, Style.Bare);
    // Boards along the rim with an entrance at the front
    const q = Math.min(k.rx, k.rz) * 0.5, n = 7, board = (x: number, z: number, l: number, a: number, i: number) => { box(k.x + x, 0.014, k.z + z, l, 0.085, 0.022, i % 2 ? 0xf4f6f8 : 0xd84a3a, Style.Bare, true, a); box(k.x + x, 0.099, k.z + z, l, 0.012, 0.034, 0x2f62c9, Style.Bare, true, a); };
    for (const s of [-1, 1]) { const long = (k.rx - q) * 2; for (let i = 0; i < 8; i++) { const x = -long / 2 + (i + 0.5) * (long / 8); if (s < 0 || Math.abs(x) > 0.17) board(x, s * (k.rz + 0.02), long / 8, 0, i); } const side = (k.rz - q) * 2; if (side > 0.05) for (let i = 0; i < 4; i++) board(s * (k.rx + 0.02), -side / 2 + (i + 0.5) * (side / 4), side / 4, Math.PI / 2, i); }
    for (const a of [-1, 1]) for (const b of [-1, 1]) for (let i = 0; i < n; i++) { const g = ((i + 0.5) / n) * (Math.PI / 2), x = a * (k.rx - q + Math.cos(g) * (q + 0.02)), z = b * (k.rz - q + Math.sin(g) * (q + 0.02)); board(x, z, ((q + 0.02) * Math.PI) / 2 / n + 0.006, Math.atan2(-Math.cos(g) * b, -Math.sin(g) * a), i); }
    box(k.x, 0.031, k.z, 0.018, 0.001, k.rz * 1.96, 0xd84a3a, Style.Bare, true); add("cyl", k.x, 0.0305, k.z, 0.42, 0.001, 0.42, 0x5d8fc4, { style: Style.Bare, detail: true }); add("cyl", k.x, 0.031, k.z, 0.39, 0.001, 0.39, 0xcfe4ef, { style: Style.Bare, detail: true });
  } else {
    // Fountain
    add("cyl", k.x, 0.014, k.z, 1.5, 0.09, 1.5, 0xb9b2a4); add("cyl", k.x, 0.09, k.z, 1.36, 0.018, 1.36, 0x5fa9c9, { style: Style.Bare }); add("cyl", k.x, 0.1, k.z, 0.14, 0.26, 0.14, 0xb9b2a4); add("cyl", k.x, 0.34, k.z, 0.6, 0.04, 0.6, 0xc9c2b4); add("cyl", k.x, 0.365, k.z, 0.52, 0.018, 0.52, 0x7fc0da, { style: Style.Bare }); add("cyl", k.x, 0.38, k.z, 0.07, 0.16, 0.07, 0xb9b2a4, { detail: true }); add("cone", k.x, 0.5, k.z, 0.3, 0.22, 0.3, 0xd6eef6, { style: Style.Bare, detail: true });
    for (let i = 0; i < 12; i++) { const a = (i / 12) * 6.283; add("box", k.x + Math.cos(a) * 0.46, 0.1, k.z + Math.sin(a) * 0.46, 0.012, 0.17, 0.012, 0xd6eef6, { ry: -a, style: Style.Bare, detail: true }); }
    add("cyl", t.x, 0.012, t.z, 1.7, 0.05, 1.7, 0xb9b2a4); add("cyl", t.x, 0.05, t.z, 1.6, 0.03, 1.6, LAWN); add("tree", t.x, 0.06, t.z, 1.9, 1.9, 1.9, 0xffffff, { detail: true });
    for (let i = 0; i < 20; i++) { const a = (i / 20) * 6.283; add("dome", t.x + Math.cos(a) * 0.68, 0.07, t.z + Math.sin(a) * 0.68, 0.13, 0.1, 0.13, [0xd8647a, 0xe8c25a, 0x8f6fb8, 0xf4f4f0][i % 4], { detail: true }); }
    for (const s of [-1, 1]) iceCream(pen, s * (hw - 1.0), hd - 0.8);
    // Rings and rays in the paving, benches around the fountain, two green islands with trees
    add("cyl", k.x, 0.0128, k.z, 2.7, 0.012, 2.7, 0xb98f76, { style: Style.Paving }); add("cyl", k.x, 0.0133, k.z, 2.45, 0.012, 2.45, 0xcfc4b0, { style: Style.Paving }); box(0, 0.0122, (t.z + k.z) / 2, 0.5, 0.012, k.z - t.z, 0xb98f76, Style.Paving); box(0, 0.0122, (k.z + hd) / 2, 0.5, 0.012, hd - k.z, 0xb98f76, Style.Paving);
    for (let i = 0; i < 8; i++) { const a = ((i + 0.5) / 8) * 6.283; bench(pen, k.x + Math.cos(a) * 1.08, k.z + Math.sin(a) * 1.08, Math.abs(Math.cos(a)) > 0.7 ? "z" : "x"); }
    for (const s of [-1, 1]) { const x = s * (hw / 2 + 0.05), z = (t.z + k.z) / 2 - 0.1, long = Math.min(2.6, r.d * 0.34); box(x, 0.012, z, 0.96, 0.045, long, 0xb9b2a4); box(x, 0.05, z, 0.88, 0.012, long - 0.08, LAWN); for (const [i, q] of [-0.34, 0, 0.34].entries()) tree(x + (i % 2 ? 0.16 : -0.12), z + q * long, 0.75); for (let i = 0; i < 14; i++) add("dome", x + 0.32 * (i % 2 ? 1 : -1), 0.055, z + ((i + 0.5) / 14 - 0.5) * (long - 0.2), 0.11, 0.09, 0.11, [0xd8647a, 0xe8c25a, 0x8f6fb8, 0xf4f4f0][i % 4], { detail: true }); }
  }
  for (const s of [-1, 1]) { for (let i = 0, n = Math.floor(r.d / 1.1); i < n; i++) { const z = -hd + 0.6 + (i + 0.5) * ((r.d - 1.2) / n); lampPost(pen, s * (hw - 0.12), z); if (!winter) { planter(pen, s * (hw - 0.4), z, 0.16, 0.4); bench(pen, s * (hw - 0.65), z, "z"); } } }
  for (const x of [-0.62, 0.62]) for (const s of [-1, 1]) if (x * s > 0) bench(pen, x + s * 0.35, hd - 0.62);
  for (const s of [-1, 1]) for (const q of [-1, 1]) if (q < 0 || !winter) tree(s * (hw - 0.45), q * (hd - 0.35), 0.75);
  for (const s of [-1, 1]) box(s * (hw / 2 + 0.3), 0, hd - 0.06, hw - 0.7, 0.05, 0.08, KERB);
}
