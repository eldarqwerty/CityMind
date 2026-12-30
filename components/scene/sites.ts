import type { Resource } from "@/sim/catalog";
import { Style, type Pen } from "./parts";

/** Extraction of raw materials on the land around the city. The front with the gate looks along +z. */
const STEEL = 0x5d6872, PALE = 0xdfe3e4, RUST = 0x9a5638, YELLOW = 0xe3a92b, GRAVEL = 0x83796a, RED = 0xb8402f, DARK = 0x2c3238;
export const BEAM = { long: 0.98, high: 0.86 };

export function siteParts(pen: Pen, kind: Resource) {
  const { add, box, r, tree } = pen, near = { detail: true };
  const bar = (x: number, y: number, z: number, long: number, thick: number, color: number, turn: 0 | 1, detail = false) => add("cyl", turn ? x - long / 2 : x, y, turn ? z : z - long / 2, thick, long, thick, color, { rx: Math.PI / 2, ry: turn ? Math.PI / 2 : 0, detail });
  const hut = (x: number, z: number, color: number, turn = 0) => { box(x, 0.03, z, 0.62, 0.26, 0.3, color, Style.Plain, false, turn); box(x, 0.29, z, 0.66, 0.025, 0.34, 0xeef0f1, 0, false, turn); if (!turn) { box(x - 0.15, 0.13, z + 0.153, 0.16, 0.09, 0.01, 0x31404f, 0, true); box(x + 0.17, 0.03, z + 0.153, 0.1, 0.2, 0.01, 0xf0f0ec, 0, true); } };
  const tank = (x: number, z: number, wide: number, high: number, color = PALE) => { add("cyl", x, 0.02, z, wide, high, wide, color); add("cone", x, high + 0.02, z, wide * 1.02, 0.07, wide * 1.02, 0xc4cacd); add("cyl", x, high * 0.62, z, wide * 1.012, 0.05, wide * 1.012, RED, near); box(x + wide / 2, 0.02, z, 0.02, high + 0.06, 0.07, STEEL, 0, true); };
  const fence = (w: number, d: number) => {
    const n = Math.round(w / 0.5), m = Math.round(d / 0.5);
    for (let i = 0; i <= n; i++) { const x = -w / 2 + (w * i) / n; box(x, 0, -d / 2, 0.025, 0.24, 0.025, 0x9aa3aa, 0, true); if (Math.abs(x) > 0.55) box(x, 0, d / 2, 0.025, 0.24, 0.025, 0x9aa3aa, 0, true); }
    for (let i = 1; i < m; i++) for (const s of [-1, 1]) box((s * w) / 2, 0, -d / 2 + (d * i) / m, 0.025, 0.24, 0.025, 0x9aa3aa, 0, true);
    for (const y of [0.1, 0.21]) { box(0, y, -d / 2, w, 0.008, 0.008, 0xb4bcc2, 0, true); for (const s of [-1, 1]) { box((s * w) / 2, y, 0, 0.008, 0.008, d, 0xb4bcc2, 0, true); box(s * (w / 4 + 0.27), y, d / 2, w / 2 - 0.55, 0.008, 0.008, 0xb4bcc2, 0, true); } }
  };
  /** Tower of bars that gets thinner upwards. */
  const lattice = (x: number, z: number, wide: number, high: number, levels: number, color: number, top = 0.35) => {
    for (let i = 0; i < levels; i++) {
      const a = wide * (1 - ((1 - top) * i) / levels), b = wide * (1 - ((1 - top) * (i + 1)) / levels), y = (high * i) / levels, step = high / levels, lean = Math.atan2((a - b) / Math.SQRT2, step);
      for (const sx of [-1, 1]) for (const sz of [-1, 1]) add("box", x + (sx * a) / 2, y, z + (sz * a) / 2, 0.035, step / Math.cos(lean) + 0.02, 0.035, color, { ry: Math.atan2(-sx, -sz), rx: lean });
      for (const s of [-1, 1]) { box(x, y + step, z + (s * b) / 2, b, 0.022, 0.022, color); box(x + (s * b) / 2, y + step, z, 0.022, 0.022, b, color);
        add("box", x + (s * a) / 2, y, z - a / 2, 0.016, Math.hypot(step, a), 0.016, color, { rx: Math.atan2(a, step), detail: true }); }
    }
  };
  if (kind === "oilwell") {
    box(0, 0, 0, 3.9, 0.02, 3.9, GRAVEL);
    // Two pumps. Their beams move, see Outskirts.tsx
    for (const [i, x] of [-1.15, -0.1].entries()) {
      const z = 0.75;
      box(x, 0.02, z, 0.34, 0.06, 1.5, 0x9b968c); add("box", x, 0.08, z - 0.16, 0.05, 0.85, 0.05, YELLOW, { rx: 0.2 }); add("box", x, 0.08, z + 0.18, 0.05, 0.85, 0.05, YELLOW, { rx: -0.2 }); box(x, 0.08, z - 0.52, 0.22, 0.24, 0.32, RED); box(x, 0.32, z - 0.5, 0.3, 0.06, 0.18, STEEL, 0, true);
      add("box", x, BEAM.high, z, 0.075, 0.09, BEAM.long, YELLOW, { move: "beam", phase: i * 1.7 + r(1) * 6 });
      add("cyl", x, 0.04, z + 0.52, 0.09, 0.2, 0.09, DARK); box(x, 0.24, z + 0.52, 0.012, 0.5, 0.012, 0xd3d7da, 0, true);
      bar(x, 0.09, z - 1.05, 1.0, 0.045, 0x8f989f, 0);
    }
    bar(0.1, 0.09, -0.32, 2.6, 0.05, 0x8f989f, 1);
    lattice(-1.15, -1.1, 0.86, 2.9, 6, 0xc9ced2); box(-1.15, 0.5, -1.1, 0.95, 0.05, 0.95, STEEL); box(-1.15, 0.02, -1.1, 0.7, 0.3, 0.7, RUST); box(-1.15, 2.92, -1.1, 0.3, 0.12, 0.3, RED); box(-1.15, 0.55, -1.1, 0.04, 2.3, 0.04, DARK, 0, true);
    for (let i = 0; i < 4; i++) tank(0.95 + (i % 2) * 0.62, -1.35 + Math.floor(i / 2) * 0.64, 0.54, 0.62);
    box(1.27, 0.02, -1.02, 1.42, 0.05, 1.44, 0xa8a297, 0, true);
    add("cyl", 1.72, 0, 0.35, 0.05, 1.7, 0.05, 0xb9bfc3, { smoke: "flame" }); add("cyl", 1.72, 1.62, 0.35, 0.09, 0.08, 0.09, DARK, near);
    hut(1.15, 1.2, 0x3f77a8); hut(1.15, 0.8, 0xd8d2c4);
    for (let i = 0; i < 6; i++) add("cyl", 0.42 + (i % 3) * 0.13, 0.02, 1.55 - Math.floor(i / 3) * 0.13, 0.1, 0.14, 0.1, i % 2 ? 0x2f6f8f : RED, near);
    fence(3.9, 3.9);
  } else if (kind === "mine") {
    box(0, 0, 0, 4.9, 0.02, 3.9, 0x7d6a5a);
    // Winding tower with two wheels, the hall below it and a belt that carries ore to the bunker
    lattice(-1.2, -0.75, 1.0, 2.5, 5, 0x8c3f31, 0.45); add("box", -1.2, 0.1, 0.12, 0.09, 2.45, 0.09, 0x8c3f31, { rx: -0.27 }); add("box", -0.9, 0.1, 0.12, 0.05, 2.45, 0.05, 0x8c3f31, { rx: -0.27 }); add("box", -1.5, 0.1, 0.12, 0.05, 2.45, 0.05, 0x8c3f31, { rx: -0.27 });
    for (const s of [-1, 1]) add("cyl", -1.2 + s * 0.12 - 0.02, 2.62, -0.75, 0.62, 0.04, 0.62, DARK, { rx: Math.PI / 2, ry: Math.PI / 2 });
    box(-1.2, 2.46, -0.75, 0.56, 0.06, 0.56, STEEL);
    box(-1.2, 0.02, -0.75, 1.5, 0.62, 1.2, 0xa7765a, Style.Industrial); add("prism", -1.2, 0.64, -0.75, 1.6, 0.24, 1.26, 0x5e6974); box(-1.2, 0.02, 0.95, 1.1, 0.46, 0.75, 0x9aa3a9, Style.Industrial); add("prism", -1.2, 0.48, 0.95, 1.18, 0.18, 0.82, 0x5e6974);
    add("cyl", -2.15, 0, -1.55, 0.16, 1.5, 0.16, 0xb7b3aa, { smoke: "dark" });
    add("box", 0.35, 0.36, -0.75, 0.2, 0.06, 2.1, STEEL, { ry: Math.PI / 2, rx: -0.42 }); box(-0.05, 0.02, -0.75, 0.05, 0.4, 0.16, STEEL, 0, true); box(0.7, 0.02, -0.75, 0.05, 0.85, 0.16, STEEL, 0, true);
    box(1.45, 0.3, -0.75, 0.62, 0.8, 0.62, 0x8f989f, Style.Bands); for (const sx of [-1, 1]) for (const sz of [-1, 1]) box(1.45 + sx * 0.26, 0.02, -0.75 + sz * 0.26, 0.05, 0.3, 0.05, STEEL); add("prism", 1.45, 1.1, -0.75, 0.68, 0.16, 0.68, 0x5e6974);
    for (const [x, z, s, c] of [[0.35, 0.75, 1.15, 0x8a4a34], [1.15, 1.05, 0.95, 0x9b5a3c], [0.3, 1.45, 0.6, 0x7a4030], [2.0, 0.35, 0.7, 0x6f655c]]) add("cone", x, 0.01, z, s, s * 0.46, s, c);
    for (const s of [-1, 1]) box(1.1, 0.03, -1.62 + s * 0.06, 2.4, 0.02, 0.02, 0x6b737a, 0, true);
    for (let i = 0; i < 4; i++) { box(0.35 + i * 0.36, 0.05, -1.62, 0.28, 0.13, 0.2, STEEL, 0, true); add("dome", 0.35 + i * 0.36, 0.16, -1.62, 0.24, 0.12, 0.17, 0x8a4a34, near); }
    hut(2.0, 1.55, 0xd8d2c4); fence(4.9, 3.9);
  } else if (kind === "quarry") {
    box(0, 0, 0, 4.9, 0.02, 3.9, 0xaaa190);
    // Benches cut into a hill around an open floor: every step is made of uneven blocks
    const rock = [0x9d9484, 0x8f8677, 0xb1a793, 0xa3967f, 0x877f72];
    const bench = (z: number, high: number, deep: number, wide: number, salt: number) => { const n = 11; for (let i = 0; i < n; i++) { const w = wide / n; box(-wide / 2 + w * (i + 0.5), 0, z + 0.07 * (r(salt + i) - 0.5), w * 1.02, high * (0.88 + 0.22 * r(salt + 20 + i)), deep, rock[Math.floor(r(salt + 40 + i) * 5)], 0, false, 0.3 * (r(salt + 60 + i) - 0.5)); } };
    bench(-1.62, 1.35, 0.6, 4.7, 100); bench(-1.14, 0.9, 0.44, 4.5, 200); bench(-0.76, 0.46, 0.36, 4.3, 300);
    for (const s of [-1, 1]) for (let i = 0; i < 4; i++) for (const [k, high] of [[0, 0.95], [1, 0.45]]) box(s * (2.2 - k * 0.36), 0, -0.4 + i * 0.4, 0.38, high * (1 - i * 0.2) * (0.85 + 0.3 * r(400 + i * 4 + k + s)), 0.42, rock[Math.floor(r(420 + i * 4 + k + s) * 5)], 0, false, 0.4 * (r(440 + i * 4 + k + s) - 0.5));
    // Excavator
    for (const s of [-1, 1]) box(-0.75 + s * 0.13, 0.02, -0.12, 0.08, 0.09, 0.42, DARK); box(-0.75, 0.11, -0.12, 0.32, 0.17, 0.34, YELLOW, 0, false, 0.4); box(-0.68, 0.24, -0.02, 0.13, 0.13, 0.15, 0x31404f, 0, false, 0.4);
    add("box", -0.62, 0.22, -0.34, 0.06, 0.5, 0.07, YELLOW, { ry: 2.7, rx: 0.85 }); add("box", -0.5, 0.5, -0.62, 0.05, 0.42, 0.05, YELLOW, { ry: 2.7, rx: 2.5 }); box(-0.44, 0.13, -0.78, 0.16, 0.11, 0.12, STEEL);
    // Crusher with belts and heaps of gravel
    box(1.15, 0.02, 0.25, 0.5, 0.62, 0.5, 0x6d8a9a, Style.Industrial); box(1.15, 0.64, 0.25, 0.64, 0.08, 0.64, STEEL); add("box", 1.15, 0.3, 0.82, 0.13, 0.04, 1.0, STEEL, { rx: 0.32 }); add("box", 0.62, 0.36, 0.25, 0.13, 0.04, 0.95, STEEL, { ry: Math.PI / 2, rx: 0.32 });
    for (const [x, z, s, c] of [[1.15, 1.42, 0.85, 0xb9b2a2], [0.12, 0.3, 0.75, 0xa8a090], [1.9, 1.35, 0.6, 0xcabfa8]]) add("cone", x, 0.01, z, s, s * 0.48, s, c);
    for (let i = 0; i < 9; i++) box(-1.9 + r(500 + i) * 2.8, 0.01, 0.35 + r(510 + i) * 1.1, 0.08 + 0.1 * r(520 + i), 0.05 + 0.07 * r(530 + i), 0.09 + 0.08 * r(540 + i), rock[i % 5], 0, true, r(550 + i) * 3);
    hut(-1.8, 1.5, 0xd8d2c4);
  } else {
    box(0, 0, 0, 4.9, 0.018, 3.9, 0x6e5a40);
    // Greenhouses, rows of plants, a barn with silos
    for (let i = 0; i < 3; i++) {
      const x = -1.95 + i * 0.78;
      box(x, 0.02, -0.75, 0.66, 0.24, 2.1, 0xbfe0d6, Style.Glass); add("prism", x, 0.26, -0.75, 0.7, 0.18, 2.14, 0xd6efe8); box(x, 0.43, -0.75, 0.03, 0.02, 2.14, 0xf4f6f6, 0, true);
      for (let k = 0; k < 6; k++) add("box", x, 0.26, -1.75 + k * 0.4, 0.71, 0.012, 0.02, 0xf4f6f6, near);
    }
    for (let i = 0; i < 9; i++) box(-1.15, 0.018, 0.52 + i * 0.15, 2.3, i % 3 === 2 ? 0.05 : 0.08, 0.085, [0x5f9440, 0x7fae4a, 0xc9b24a][Math.floor(i / 3)]);
    for (let i = 0; i < 7; i++) box(0.72 + i * 0.13, 0.018, -1.2, 0.07, 0.07, 1.3, i % 2 ? 0x4f8a3f : 0x6fa24a);
    box(1.45, 0.02, 0.75, 0.95, 0.5, 0.75, 0xa63f30); box(1.45, 0.02, 1.13, 0.36, 0.36, 0.02, 0xf2efe6, 0, true); add("prism", 1.45, 0.52, 0.75, 1.05, 0.34, 0.82, 0x5a6168); box(1.45, 0.6, 1.125, 0.16, 0.14, 0.02, 0xf2efe6, 0, true);
    for (const [x, z, k] of [[2.12, 0.55, 1.15], [2.12, 0.98, 0.95]]) { add("cyl", x, 0, z, 0.36, k, 0.36, 0xcfd6d9); add("dome", x, k, z, 0.37, 0.3, 0.37, 0xa9b4ba); add("cyl", x, k * 0.5, z, 0.37, 0.02, 0.37, 0x8d989f, near); }
    // Tractor
    box(0.55, 0.09, 1.45, 0.15, 0.11, 0.3, 0x2f7a3f); box(0.55, 0.2, 1.38, 0.13, 0.11, 0.13, 0x31404f); for (const s of [-1, 1]) add("cyl", 0.55 + s * 0.09 - 0.02, 0.1, 1.37, 0.19, 0.04, 0.19, DARK, { rx: Math.PI / 2, ry: Math.PI / 2, detail: true });
    for (let i = 0; i < 4; i++) add("cyl", 1.75 + (i % 2) * 0.17, 0.02, 1.55 - Math.floor(i / 2) * 0.17, 0.15, 0.1, 0.15, 0xd8b75a, near);
    tree(2.2, -1.65, 0.7); tree(1.95, -0.5, 0.6); tree(-2.3, 0.6, 0.45);
  }
}
