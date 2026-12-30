import { ASPHALT, flag, floor, hedge, lampPost, LAWN, planter, railing, shaft } from "./details";
import { bench } from "./houses";
import { Style, type Pen } from "./parts";

/** Schools, small parks and everything children play on. The front looks along +z. */
const RED = 0xd84a3a, BLUE = 0x2f78c4, SUN = 0xf2b52e, GREEN = 0x3f9a55, WHITE = 0xf4f4f0, STEEL = 0x9aa3aa, WOOD = 0xa9794a, RUBBER = 0xc06a4c, SAND = 0xd9bb85;

/** Tower with a roof, a ladder, a bridge and two slides. */
export function slides({ add, box }: Pen, x: number, z: number, paint = [RED, BLUE, SUN]) {
  const near = { detail: true } as const, tower = (tx: number, high: number, c: number) => {
    for (const a of [-1, 1]) for (const b of [-1, 1]) add("cyl", tx + a * 0.075, 0, z + b * 0.075, 0.018, high + 0.2, 0.018, WOOD, near);
    box(tx, high, z, 0.18, 0.014, 0.18, WOOD, 0, true); for (const b of [-1, 1]) box(tx, high + 0.03, z + b * 0.078, 0.14, 0.055, 0.008, c, 0, true); add("hip", tx, high + 0.19, z, 0.22, 0.1, 0.22, c, near);
  };
  tower(x - 0.2, 0.2, paint[0]); tower(x + 0.2, 0.27, paint[1]);
  add("box", x, 0.215, z, 0.26, 0.012, 0.11, WOOD, { ry: 0, detail: true }); for (const s of [-1, 1]) box(x, 0.29, z + s * 0.055, 0.24, 0.008, 0.008, STEEL, 0, 2); for (let i = 0; i < 6; i++) box(x - 0.1 + i * 0.04, 0.226, z, 0.006, 0.004, 0.11, 0x7a5634, 0, 2);
  // Straight slide to the front, a tube to the side
  const slide = (sx: number, sz: number, high: number, long: number, turn: number, c: number) => {
    const tilt = Math.atan2(high, long), l = Math.hypot(high, long), dx = Math.sin(turn), dz = Math.cos(turn), mx = sx + dx * long * 0.5, mz = sz + dz * long * 0.5;
    add("box", mx, high * 0.5, mz, 0.085, 0.01, l, c, { ry: turn, rx: tilt, detail: true });
    for (const s of [-1, 1]) add("box", mx + s * Math.cos(turn) * 0.045, high * 0.5 + 0.004, mz - s * Math.sin(turn) * 0.045, 0.01, 0.034, l, c, { ry: turn, rx: tilt, detail: true });
    add("box", sx + dx * (long + 0.05), 0.012, sz + dz * (long + 0.05), 0.09, 0.012, 0.11, c, { ry: turn, detail: true });
  };
  slide(x - 0.2, z + 0.09, 0.2, 0.34, 0, paint[2]); slide(x + 0.29, z, 0.27, 0.42, Math.PI / 2, paint[0]);
  for (let i = 0; i < 4; i++) { const t = 0.14 - i * 0.05; if (t > 0) add("cyl", x + 0.42 + i * 0.0, 0, z, 0.016, 0.12, 0.016, STEEL, { detail: 2 }); }
  for (let i = 1; i < 5; i++) box(x - 0.31 + i * 0.006, i * 0.042, z, 0.012, 0.008, 0.13, STEEL, 0, 2); for (const s of [-1, 1]) add("box", x - 0.3, 0, z + s * 0.065, 0.012, 0.28, 0.012, paint[1], near);
}
export function swings({ add, box }: Pen, x: number, z: number, color = BLUE) {
  for (const s of [-1, 1]) for (const k of [-1, 1]) add("box", x + s * 0.26, 0, z + k * 0.09, 0.018, 0.3, 0.018, color, { rx: -k * 0.3, detail: true });
  add("cyl", x - 0.28, 0.285, z, 0.02, 0.56, 0.02, color, { ry: Math.PI / 2, rx: Math.PI / 2, detail: true });
  for (const [i, a] of [[-1, 0.22], [1, -0.1]] as const) { for (const s of [-1, 1]) add("box", x + i * 0.11 + s * 0.03, 0.285 - 0.2 * Math.cos(a), z - 0.2 * Math.sin(a), 0.005, 0.2, 0.005, 0x4a5058, { rx: a, detail: 2 }); box(x + i * 0.11, 0.08, z - 0.2 * Math.sin(a), 0.075, 0.01, 0.035, SUN, 0, true); }
}
export function sandpit({ add, box }: Pen, x: number, z: number, s = 0.4) {
  box(x, 0, z, s, 0.03, s, SAND, 0, true); for (const k of [-1, 1]) { box(x, 0, z + (k * s) / 2, s + 0.03, 0.045, 0.03, WOOD, 0, true); box(x + (k * s) / 2, 0, z, 0.03, 0.045, s, WOOD, 0, true); }
  add("cone", x - 0.08, 0.03, z + 0.05, 0.09, 0.05, 0.09, SAND, { detail: 2 }); add("cyl", x + 0.09, 0.03, z - 0.06, 0.035, 0.035, 0.035, RED, { detail: 2 }); add("cyl", x + 0.03, 0.03, z + 0.1, 0.03, 0.03, 0.03, BLUE, { detail: 2 });
}
export function seesaw({ add, box }: Pen, x: number, z: number) { box(x, 0, z, 0.05, 0.07, 0.05, STEEL, 0, true); add("box", x, 0.066, z, 0.045, 0.014, 0.5, GREEN, { rx: 0.18, detail: true }); for (const s of [-1, 1]) { box(x, 0.075 - s * 0.04, z + s * 0.2, 0.05, 0.014, 0.05, SUN, 0, 2); box(x, 0.085 - s * 0.037, z + s * 0.165, 0.06, 0.03, 0.008, 0x4a5058, 0, 2); } }
export function dome({ add }: Pen, x: number, z: number, r = 0.2) {
  // Climbing frame of bars
  for (let i = 0; i < 8; i++) { const a = (i / 8) * 6.283; for (let k = 0; k < 3; k++) { const t = 0.2 + k * 0.5; add("box", x + Math.cos(a) * r * Math.cos(t), r * Math.sin(t) - 0.03, z + Math.sin(a) * r * Math.cos(t), 0.009, 0.11, 0.009, [RED, BLUE, SUN][k], { ry: -a + Math.PI / 2, rx: -t, detail: true }); } }
  for (const [y, k] of [[0.1, 0.87], [0.17, 0.5]]) for (let i = 0; i < 8; i++) { const a = ((i + 0.5) / 8) * 6.283, d = r * k * 0.93; add("box", x + Math.cos(a) * d, y, z + Math.sin(a) * d, r * k * 0.77, 0.008, 0.008, STEEL, { ry: -a + Math.PI / 2, detail: 2 }); }
}
/** Small round house that sells ice cream: a striped roof, a counter, a price list and a cone on top. */
export function iceCream({ add, box }: Pen, x: number, z: number) {
  add("cyl", x, 0.012, z, 0.42, 0.02, 0.42, 0xcfc7b7); add("cyl", x, 0.03, z, 0.32, 0.14, 0.32, 0xf7a6c1); add("cyl", x, 0.17, z, 0.36, 0.014, 0.36, WHITE); add("cyl", x, 0.18, z, 0.27, 0.13, 0.27, 0x8fc4d8, { style: Style.Bare });
  for (let i = 0; i < 8; i++) { const a = (i / 8) * 6.283; add("cyl", x + Math.cos(a) * 0.15, 0.17, z + Math.sin(a) * 0.15, 0.014, 0.16, 0.014, WHITE, { detail: true }); }
  add("cone", x, 0.32, z, 0.48, 0.13, 0.48, 0xf7a6c1); for (let i = 0; i < 8; i++) { const a = (i / 8) * 6.283; add("box", x + Math.sin(a) * 0.12, 0.377, z + Math.cos(a) * 0.12, 0.05, 0.008, 0.26, WHITE, { ry: a, rx: 0.5, detail: true }); }
  add("cone", x, 0.43, z, 0.09, -0.12, 0.09, 0xd99a4e, { detail: true }); add("cyl", x, 0.4, z, 0.03, 0.05, 0.03, 0xd99a4e, { detail: true }); for (const [i, c] of [0xfff0d2, 0xf47fa6, 0x8a5136].entries()) add("dome", x + [0, 0.028, -0.028][i], 0.45 + (i ? 0 : 0.045), z, 0.075, 0.08, 0.075, c, { detail: true });
  box(x + 0.27, 0.012, z + 0.18, 0.09, 0.13, 0.012, 0x2c343d, Style.Bare, true); for (let i = 0; i < 4; i++) box(x + 0.27, 0.04 + i * 0.022, z + 0.188, 0.06, 0.008, 0.004, WHITE, Style.Bare, 2);
  for (const [a, b] of [[-0.42, 0.22], [-0.36, -0.28], [0.46, -0.1]]) { add("cyl", x + a, 0.012, z + b, 0.012, 0.2, 0.012, STEEL, { detail: true }); add("cyl", x + a, 0.075, z + b, 0.12, 0.01, 0.12, WHITE, { detail: true }); add("cone", x + a, 0.19, z + b, 0.27, 0.06, 0.27, [0xf7a6c1, 0xfff0d2, 0x8fd0c4][Math.round((a + b) * 10 + 9) % 3], { detail: true }); for (const s of [-1, 1]) box(x + a + s * 0.09, 0.012, z + b, 0.045, 0.04, 0.045, 0xf47fa6, 0, true); }
}
function hoop({ add, box }: Pen, x: number, z: number, s: 1 | -1) { add("cyl", x, 0, z, 0.018, 0.27, 0.018, STEEL, { detail: true }); box(x, 0.24, z + s * 0.05, 0.15, 0.095, 0.01, WHITE, Style.Bare, true); box(x, 0.262, z + s * 0.057, 0.05, 0.04, 0.004, RED, Style.Bare, 2); add("cyl", x, 0.255, z + s * 0.082, 0.045, 0.006, 0.045, 0xe2622e, { detail: true }); }

/** Gate in the fence and door of the building: the way of the pupils. */
export const SCHOOL = { gate: [-0.45, 1.5], door: [-0.45, -0.12], floor: 0.045, yard: { x: -0.98, z: 0.72, r: 0.3 } } as const;
export function schoolParts(pen: Pen, h: number, accent: number) {
  const { add, box, tree } = pen, wall = 0xf0dfae, trim = 0xfbf7ea, roof = 0xb5583a, y0 = 0.045;
  floor(pen, 0, 0, 3, 3, LAWN, Style.Plain);
  shaft(pen, 0, 0, -0.95, 2.76, h, 0.86, wall, Style.Residential, { ledges: 0.45, ledge: trim, corners: trim, base: 0x9a5a44, crown: roof, plant: true });
  // Entrance: a wide porch with columns, steps, three glazed doors, a sign and a clock in the gable
  const [dx] = SCHOOL.gate, top = h + 0.06, front = -0.36;
  box(dx, 0, -0.44, 0.92, top, 0.3, wall, Style.Plain); for (const s of [-1, 1]) box(dx + s * 0.43, 0, -0.42, 0.08, top, 0.3, trim); add("prism", dx, top, -0.45, 1.0, 0.24, 0.36, roof); add("prism", dx, top + 0.015, -0.262, 0.84, 0.18, 0.012, trim);
  add("cyl", dx, top + 0.075, -0.248, 0.15, 0.012, 0.15, WHITE, { rx: Math.PI / 2, style: Style.Bare, detail: true }); box(dx, top + 0.075, -0.232, 0.008, 0.05, 0.004, 0x22282f, Style.Bare, 2); box(dx + 0.018, top + 0.073, -0.232, 0.04, 0.008, 0.004, 0x22282f, Style.Bare, 2);
  for (let i = 0; i < 3; i++) box(dx, 0, front + 0.3 + i * 0.045, 0.94, y0 - i * 0.015, 0.45, 0xb9b2a4, 0, i > 0);
  for (const x of [-0.24, 0, 0.24]) { box(dx + x, y0, -0.285, 0.21, 0.34, 0.03, trim, 0, true); box(dx + x, y0, -0.268, 0.17, 0.29, 0.012, 0x7fb2c8, Style.Bare, true); box(dx + x, y0, -0.258, 0.012, 0.29, 0.008, accent, 0, true); box(dx + x, y0 + 0.1, -0.256, 0.17, 0.03, 0.006, accent, 0, 2); for (const k of [-0.025, 0.025]) box(dx + x + k, y0 + 0.13, -0.254, 0.007, 0.07, 0.008, STEEL, 0, 2); }
  box(dx, y0 + 0.4, -0.13, 1.02, 0.045, 0.4, accent); box(dx, y0 + 0.4, 0.075, 1.03, 0.055, 0.012, trim, 0, true); for (const x of [-0.42, -0.16, 0.16, 0.42]) add("cyl", dx + x, 0.03, 0.02, 0.04, 0.42, 0.04, trim, { detail: true });
  if (h > 0.85) { box(dx, y0 + 0.52, -0.28, 0.7, 0.14, 0.02, BLUE, Style.Bare); for (let i = 0; i < 6; i++) box(dx - 0.225 + i * 0.09, y0 + 0.55, -0.266, 0.058, 0.08, 0.006, WHITE, Style.Bare, true); }
  // Path from the gate, a fence, benches and flower beds
  box(dx, 0.012, 0.72, 0.34, 0.012, 1.52, 0xd2c9b6, Style.Paving); box(dx, 0.012, 0.12, 1.3, 0.011, 0.3, 0xd2c9b6, Style.Paving); railing(pen, 0, 0.55, 2.88, 1.8, 0x4a6a8a, 0.17, [dx, 0.4]);
  for (const s of [-1, 1]) { add("cyl", dx + s * 0.2, 0, 1.45, 0.05, 0.3, 0.05, 0x9a5a44, { detail: true }); bench(pen, dx + s * 0.27, 0.62, "z"); planter(pen, dx + s * 0.62, 0.16, 0.24, 0.12); } add("box", dx, 0.3, 1.45, 0.46, 0.05, 0.03, BLUE, { style: Style.Bare, detail: true }); for (let i = 0; i < 6; i++) box(dx - 0.15 + i * 0.06, 0.312, 1.467, 0.036, 0.026, 0.004, WHITE, Style.Bare, 2);
  // Sports ground with a track, lines and hoops
  box(0.75, 0.014, 0.62, 1.2, 0.012, 1.42, RUBBER, Style.Bare); box(0.75, 0.02, 0.62, 0.86, 0.012, 1.1, 0x3f7fa8, Style.Bare); const line = (x: number, z: number, a: number, b: number) => box(x, 0.032, z, a, 0.003, b, WHITE, Style.Bare, true);
  line(0.75, 0.62, 0.8, 0.012); for (const s of [-1, 1]) { line(0.75 + s * 0.4, 0.62, 0.012, 1.04); line(0.75, 0.62 + s * 0.52, 0.8, 0.012); line(0.75, 0.62 + s * 0.33, 0.3, 0.01); line(0.75 + s * 0.15, 0.62 + s * 0.42, 0.01, 0.2); line(0.75 - s * 0.15, 0.62 + s * 0.42, 0.01, 0.2); for (const k of [0.5, 0.55]) line(0.75 + s * k, 0.62, 0.008, 1.36); hoop(pen, 0.75, 0.62 + s * 0.53, s > 0 ? -1 : 1); }
  add("cyl", 0.75, 0.0315, 0.62, 0.24, 0.0025, 0.24, WHITE, { style: Style.Bare, detail: true }); add("cyl", 0.75, 0.0325, 0.62, 0.215, 0.0025, 0.215, 0x3f7fa8, { style: Style.Bare, detail: true });
  // Playground
  box(-1.06, 0.014, 0.72, 0.68, 0.01, 0.86, 0xd8b27a, Style.Plain, true); slides(pen, -1.02, 0.46); seesaw(pen, -1.28, 0.85); dome(pen, -0.95, 0.98, 0.13);
  for (let i = 0; i < 4; i++) add("cyl", 0.3 + i * 0.06, 0, 0.0, 0.006, 0.07, 0.07, STEEL, { detail: 2 }); flag(pen, 0.35, -0.2, BLUE, 1.15); flag(pen, 0.62, -0.2, SUN, 1.15); lampPost(pen, dx + 0.3, 1.25); hedge(pen, 0.75, 1.4, 1.2, 0.05, 0.08);
  tree(1.38, -0.32, 0.45); tree(-1.35, 0.1, 0.45); tree(-1.3, 1.35, 0.38);
}

/** A park that the player builds. Every variant has its own attraction. */
export function parkParts(pen: Pen, variant: number) {
  const { add, box, r } = pen;
  floor(pen, 0, 0, 2.94, 2.94, 0x5c9350, Style.Plain); box(-0.2, 0.012, 0, 0.24, 0.012, 2.9, 0xd8cdb4, Style.Paving); box(0, 0.012, -0.55, 2.9, 0.011, 0.24, 0xd8cdb4, Style.Paving);
  // Pavilion
  add("cyl", -0.85, 0.012, -1.0, 0.56, 0.05, 0.56, 0xcfc7b7); for (let i = 0; i < 6; i++) { const a = (i / 6) * 6.283; add("cyl", -0.85 + Math.cos(a) * 0.23, 0.06, -1.0 + Math.sin(a) * 0.23, 0.03, 0.3, 0.03, WHITE, { detail: true }); box(-0.85 + Math.cos(a + 0.5) * 0.21, 0.13, -1.0 + Math.sin(a + 0.5) * 0.21, 0.2, 0.01, 0.01, WHITE, 0, 2, -a - 0.5 + Math.PI / 2); } add("cone", -0.85, 0.36, -1.0, 0.7, 0.24, 0.7, 0x8a5a44);
  if (variant === 0) { box(0.68, 0.012, 0.42, 1.3, 0.01, 1.3, 0xd8b27a); slides(pen, 0.55, 0.12); swings(pen, 0.65, 0.62); sandpit(pen, 0.3, 0.9, 0.3); seesaw(pen, 1.1, 0.75); dome(pen, 0.85, 0.95, 0.15); }
  else if (variant === 1) { add("cyl", 0.68, 0.012, 0.45, 1.2, 0.02, 1.0, 0x4f9fc4, { style: Style.Bare }); add("cyl", 0.68, 0.01, 0.45, 1.3, 0.016, 1.1, 0xcfc7b7); for (let i = 0; i < 14; i++) { const a = (i / 14) * 6.283; add("dome", 0.68 + Math.cos(a) * 0.63, 0.01, 0.45 + Math.sin(a) * 0.53, 0.1, 0.05, 0.08, 0x9a948a, { detail: true }); } iceCream(pen, -0.9, 0.4); slides(pen, 0.75, -1.05); }
  else if (variant === 2) { iceCream(pen, 0.62, 0.5); swings(pen, 0.7, -1.05); swings(pen, -0.95, 0.35, RED); sandpit(pen, -0.95, 0.85, 0.36); dome(pen, 0.95, 1.12, 0.16); }
  else {
    // Skate park
    box(0.65, 0.012, 0.42, 1.36, 0.014, 1.4, 0xa9adb0, Style.Plain); for (const s of [-1, 1]) { add("box", 0.65 + s * 0.5, 0.0, 0.2, 0.7, 0.012, 0.4, 0xc4c8ca, { ry: Math.PI / 2, rx: s * 0.45, detail: true }); box(0.65 + s * 0.64, 0.012, 0.2, 0.1, 0.18, 0.7, 0x8f9599, 0, true); box(0.65 + s * 0.59, 0.19, 0.2, 0.012, 0.012, 0.7, SUN, 0, 2); }
    box(0.65, 0.026, 0.72, 0.46, 0.05, 0.16, RED, 0, true); box(0.65, 0.026, 0.98, 0.5, 0.075, 0.012, STEEL, 0, true); slides(pen, -0.95, 0.35); swings(pen, -0.95, 1.05);
  }
  for (const [x, z] of [[0, -0.2], [0, 0.9], [-0.42, -1.25]]) bench(pen, x, z, "z"); for (const [x, z] of [[-0.38, 0.15], [-0.02, -0.72], [-0.38, 1.3]]) lampPost(pen, x, z); hedge(pen, 0.75, 1.42, 1.3, 0.06, 0.09); hedge(pen, -0.95, 1.42, 1.0, 0.06, 0.09); box(-0.2, 0.0, 1.44, 0.3, 0.014, 0.06, ASPHALT, 0, 2); plantBed(pen, 0.12, -1.0); plantBed(pen, -1.3, -0.3);
  for (const [i, [x, z]] of ([[1.3, -1.3], [0.25, -1.32], [-1.32, -1.3], [-1.32, 0.72], [1.34, 1.24], [-1.3, 1.25], [1.36, -0.2]] as const).entries()) add("tree", x, 0.02, z, 0.55 + 0.2 * r(i), 0.65, 0.55, 0xffffff);
}
function plantBed({ add }: Pen, x: number, z: number) { add("cyl", x, 0.012, z, 0.3, 0.02, 0.3, 0x6b4a34, { detail: true }); for (let i = 0; i < 7; i++) { const a = i * 2.4, q = 0.03 + 0.014 * i; add("dome", x + Math.cos(a) * q, 0.025, z + Math.sin(a) * q, 0.05, 0.05, 0.05, [0xd8647a, 0xe8c25a, 0x8f6fb8, WHITE][i % 4], { detail: 2 }); } }
