import { Style, type Pen } from "./parts";

/** Homes of residents. A storey is 0.3 high, the front looks along +z. Fine things are details that are only drawn near the camera. */
const WALLS = [0xefe7da, 0xd8c7ad, 0xcfd6d4, 0xe6cfb0, 0xb98d70, 0xdfe3e6, 0xa9b7a4, 0xd9b48a, 0x9fb0bd];
const ROOFS = [0xa9563f, 0x7c3f33, 0x4f5a68, 0x6f4e3f, 0x3e4650, 0x8f5a3c];
const DOORS = [0x2f4f6b, 0x7a2e2a, 0x2f5a44, 0x5b3a26, 0xd9a13b, 0x22282f];
const FRAME = 0xf4f3ee, STONE = 0x9a948a, PATH = 0xc3b8a4, LAWN = 0x6f9455, HEDGE = 0x3f6b3a, WOOD = 0x8a6a4c, TILE = 0x9aa0a4;

interface Home { x: number; z: number; w: number; d: number; h: number; wall: number; roof: number; door: number; style: "gable" | "side" | "hip"; at?: number; dormer?: boolean; porch?: boolean; chimney?: number }
function home({ add, box }: Pen, o: Home) {
  const { x, z, w, d, h, wall, roof } = o, rise = o.style === "hip" ? 0.26 : 0.36, over = 0.055, front = z + d / 2, at = x + (o.at ?? 0);
  box(x, 0, z, w + 0.05, 0.05, d + 0.05, STONE);
  box(x, 0.05, z, w, h, d, wall, Style.Residential);
  const top = h + 0.05;
  if (o.style === "hip") add("hip", x, top, z, w + 0.14, rise, d + 0.14, roof);
  else {
    // The gable has the colour of the wall, two slabs of tiles lie on it and stand out on all sides
    const side = o.style === "side", span = side ? d : w, long = (side ? w : d) + 2 * over, half = span / 2 + over, tilt = Math.atan2(rise, span / 2), slab = Math.hypot(half, (rise * half) / (span / 2)) + 0.02;
    add("prism", x, top, z, side ? d : w, rise, side ? w : d, wall, { ry: side ? Math.PI / 2 : 0 });
    for (const s of [-1, 1]) {
      const out = (s * half) / 2, y = top + rise - (rise * half) / span - 0.005;
      add("box", side ? x : x + out, y, side ? z + out : z, long, 0.035, slab, roof, { ry: side ? 0 : Math.PI / 2, rx: s * tilt });
    }
    box(x, top + rise + 0.008, z, side ? long : 0.05, 0.03, side ? 0.05 : long, 0x3b3f45, 0, true);
    if (o.dormer) {
      const dx = side ? x - w * 0.18 : x, dz = side ? front - d * 0.24 : z;
      if (side) { box(dx, top + 0.05, dz, 0.24, 0.2, 0.24, wall, Style.Residential, true); add("prism", dx, top + 0.25, dz, 0.3, 0.1, 0.3, roof, { detail: true }); box(dx, top + 0.1, dz + 0.122, 0.13, 0.11, 0.01, 0x31404f, 0, true); }
    }
  }
  if (o.chimney) { const cx = x + o.chimney * w * 0.3, cz = z - d * 0.2; box(cx, top, cz, 0.1, rise + 0.1, 0.1, 0x8a5a48); box(cx, top + rise + 0.1, cz, 0.13, 0.03, 0.13, 0x5c5f63, 0, true); }
  // Door with a frame, a step and a lamp
  box(at, 0.05, front + 0.004, 0.2, 0.27, 0.02, FRAME, 0, true);
  box(at, 0.05, front + 0.012, 0.145, 0.235, 0.02, o.door, 0, true);
  box(at, 0, front + 0.07, 0.26, 0.045, 0.14, STONE, 0, true);
  box(at + 0.14, 0.24, front + 0.02, 0.03, 0.045, 0.03, 0xffe2a8, 0, true);
  if (o.porch) {
    box(at, 0, front + 0.12, 0.5, 0.05, 0.24, 0xb79f80, 0, true);
    add("box", at, 0.36, front + 0.12, 0.56, 0.025, 0.3, roof, { rx: 0.18, detail: true });
    for (const s of [-1, 1]) box(at + s * 0.22, 0.05, front + 0.21, 0.03, 0.3, 0.03, FRAME, 0, true);
  } else add("box", at, 0.34, front + 0.07, 0.3, 0.02, 0.17, roof, { rx: 0.2, detail: true });
}
/** Low fence around a garden with a gate in the front. */
function fence({ box }: Pen, w: number, d: number, gate: number, color: number, h = 0.13) {
  const x = w / 2, z = d / 2, t = 0.022, green = color === HEDGE, hh = green ? 0.15 : 0.028, tt = green ? 0.09 : t, gap = 0.17;
  const rail = (cx: number, cz: number, sx: number, sz: number) => { if (green) box(cx, 0, cz, sx, hh, sz, color, 0, true); else for (const y of [0.045, h - 0.03]) box(cx, y, cz, sx, hh, sz, color, 0, true); };
  rail(0, -z, w, tt); rail(-x, 0, tt, d); rail(x, 0, tt, d);
  rail((-x + gate - gap) / 2, z, gate - gap + x, tt); rail((x + gate + gap) / 2, z, x - gate - gap, tt);
  if (green) return;
  const n = Math.round(w / 0.32);
  for (let i = 0; i <= n; i++) { const v = -x + (w * i) / n; box(v, 0, -z, 0.03, h, 0.03, color, 0, true); if (Math.abs(v - gate) > gap - 0.02) box(v, 0, z, 0.03, h, 0.03, color, 0, true); if (i && i < n) for (const s of [-1, 1]) box(s * x, 0, v * (d / w), 0.03, h, 0.03, color, 0, true); }
}

export function houseParts(pen: Pen, h: number, variant: number) {
  const { add, box, r, pick, tree } = pen;
  const wall = (n: number) => pick(WALLS, n), roof = pick(ROOFS, 7), border = pick([HEDGE, FRAME, WOOD, HEDGE], 8);
  box(0, 0, 0, 1.92, 0.018, 1.92, LAWN);
  if (variant === 1) {
    // One larger house with a garage, a terrace and sometimes a pool
    const bh = h * 0.68, flip = r(3) < 0.5 ? 1 : -1;
    home(pen, { x: -0.22 * flip, z: -0.2, w: 1.02, d: 0.82, h: bh, wall: wall(0), roof, door: pick(DOORS, 1), style: r(4) < 0.45 ? "hip" : "side", at: 0.18 * flip, dormer: true, porch: true, chimney: -flip });
    box(0.58 * flip, 0, -0.08, 0.52, 0.34, 0.7, wall(0)); box(0.58 * flip, 0.34, -0.08, 0.58, 0.035, 0.76, roof);
    box(0.58 * flip, 0.03, 0.275, 0.38, 0.25, 0.02, FRAME, 0, true); for (let i = 1; i < 4; i++) box(0.58 * flip, 0.03 + i * 0.062, 0.288, 0.37, 0.006, 0.01, 0xb9bcc0, 0, true);
    box(0.58 * flip, 0.012, 0.62, 0.44, 0.014, 0.68, TILE);
    box(-0.04 * flip, 0.012, 0.58, 0.16, 0.014, 0.7, PATH, 0, true);
    if (r(5) < 0.5) { box(-0.55 * flip, 0.012, 0.58, 0.66, 0.02, 0.46, 0xe6ded0); box(-0.55 * flip, 0.03, 0.58, 0.54, 0.008, 0.34, 0x3fb0c9); for (const s of [-1, 1]) box(-0.55 * flip + s * 0.12, 0.034, 0.87, 0.09, 0.03, 0.18, FRAME, 0, true); }
    else { box(-0.55 * flip, 0.012, 0.55, 0.5, 0.02, 0.4, WOOD, 0, true); add("cyl", -0.55 * flip, 0.03, 0.55, 0.16, 0.07, 0.16, FRAME, { detail: true }); add("cyl", -0.55 * flip, 0.03, 0.55, 0.014, 0.24, 0.014, 0x777d84, { detail: true }); add("cone", -0.55 * flip, 0.25, 0.55, 0.4, 0.08, 0.4, pick([0xc65b45, 0x3f77a8, 0xe0b04a], 9), { detail: true }); }
    fence(pen, 1.9, 1.9, 0.02, border);
    tree(-0.78 * flip, -0.76, 0.62); tree(0.76 * flip, -0.74, 0.5); tree(-0.84 * flip, 0.2, 0.36);
    return;
  }
  if (variant === 3) {
    // Three town houses in a row, each with its own colour and front garden
    for (let i = 0; i < 3; i++) {
      const x = (i - 1) * 0.6, bh = h * (0.7 + 0.09 * r(i + 4)), tone = wall(i);
      home(pen, { x, z: -0.22, w: 0.585, d: 0.9, h: bh, wall: tone, roof: pick(ROOFS, 7 + (i % 2)), door: pick(DOORS, i), style: r(12) < 0.5 ? "gable" : "side", at: 0.12, dormer: true, chimney: i === 1 ? 0 : i - 1 });
      // Bay window
      box(x - 0.13, 0.05, 0.26, 0.22, 0.25, 0.08, 0xf0ece2, 0, true); box(x - 0.13, 0.11, 0.302, 0.17, 0.14, 0.01, 0x34475a, 0, true);
      box(x + 0.12, 0.012, 0.62, 0.13, 0.012, 0.66, PATH, 0, true);
      box(x - 0.14, 0, 0.6, 0.24, 0.05, 0.09, [0xc9566b, 0xe0b04a, 0x8f6fb8][i], 0, true);
      box(x - 0.3, 0, 0.6, 0.03, 0.1, 0.66, HEDGE, 0, true);
    }
    box(0.9, 0, 0.6, 0.03, 0.1, 0.66, HEDGE, 0, true); box(0, 0, 0.93, 1.84, 0.028, 0.03, STONE, 0, true);
    for (let i = 0; i < 3; i++) { box((i - 1) * 0.6, 0.012, -0.8, 0.4, 0.012, 0.18, i % 2 ? WOOD : TILE, 0, true); }
    tree(-0.8, -0.82, 0.42); tree(0.78, -0.8, 0.46);
    return;
  }
  // Two family houses with gardens
  const kind = variant === 0 ? "gable" : "side";
  for (let i = 0; i < 2; i++) {
    const s = i ? 1 : -1, x = s * 0.47, z = -0.14 + (r(i) - 0.5) * 0.3, bh = h * (0.6 + 0.12 * r(i + 4)), w = 0.7, d = 0.78;
    home(pen, { x, z, w, d, h: bh, wall: wall(i), roof: pick(ROOFS, 7 + i), door: pick(DOORS, i), style: r(i + 14) < 0.25 ? "hip" : kind, at: -s * 0.14, dormer: true, porch: r(i + 16) < 0.6, chimney: s });
    const front = z + d / 2, long = 0.92 - front;
    box(x - s * 0.14, 0.012, front + long / 2, 0.13, 0.012, long, PATH, 0, true);
    if (r(i + 18) < 0.55) box(x + s * 0.22, 0.012, front + long / 2, 0.24, 0.013, long, TILE, 0, true);
    else { box(x + s * 0.18, 0, front + 0.08, 0.3, 0.05, 0.08, [0xd8647a, 0xe8c25a][i], 0, true); tree(x + s * 0.28, 0.72, 0.36); }
    // A shed or a vegetable patch behind the house
    if (r(i + 20) < 0.5) { box(x + s * 0.2, 0, -0.78, 0.24, 0.16, 0.2, WOOD, 0, true); add("prism", x + s * 0.2, 0.16, -0.78, 0.28, 0.07, 0.24, 0x5a4a40, { detail: true }); }
    else for (let k = 0; k < 3; k++) box(x + s * 0.18, 0.012, -0.86 + k * 0.08, 0.32, 0.035, 0.04, k % 2 ? 0x5f8a3f : 0x6b4a34, 0, true);
  }
  box(0, 0, 0, 0.022, border === HEDGE ? 0.14 : 0.11, 1.84, border, 0, true);
  fence(pen, 1.9, 1.9, -0.33, border);
  tree(-0.8, -0.74, 0.5); tree(0.06, -0.8, 0.44);
}

/** What makes a block of flats look inhabited: doors with roofs, a lift house, antennas, a playground and benches. */
export function entrance({ add, box }: Pen, x: number, z: number, accent: number) {
  box(x, 0, z + 0.01, 0.34, 0.3, 0.03, 0xf0eee8, 0, true); box(x, 0, z + 0.025, 0.25, 0.25, 0.02, 0x2b3a4a, 0, true); box(x, 0, z + 0.035, 0.012, 0.25, 0.02, 0xd8dcde, 0, true);
  box(x, 0, z + 0.14, 0.42, 0.035, 0.26, 0xa9a49a, 0, true); box(x, 0.33, z + 0.13, 0.48, 0.03, 0.28, accent, 0, true);
  for (const s of [-1, 1]) add("cyl", x + s * 0.2, 0.03, z + 0.24, 0.022, 0.3, 0.022, 0xd8dcde, { detail: true });
}
export function rooftop({ add, box, r }: Pen, x: number, y: number, z: number, sx: number, sz: number, n = 0) {
  // A parapet around the roof, the house of the lift and an aerial
  for (const s of [-1, 1]) { box(x, y, z + s * (sz / 2), sx + 0.06, 0.07, 0.035, 0xd3d6d8, 0, true); box(x + s * (sx / 2), y, z, 0.035, 0.07, sz + 0.06, 0xd3d6d8, 0, true); }
  box(x + sx * (r(70 + n) - 0.5) * 0.5, y, z - sz * 0.1, 0.34, 0.2, 0.3, 0xb9bec5);
  add("cyl", x + sx * 0.3, y, z + sz * 0.25, 0.012, 0.42, 0.012, 0x5a6472, { detail: true });
  for (let i = 0; i < 3; i++) box(x + sx * 0.3, y + 0.26 + i * 0.05, z + sz * 0.25, 0.16 - i * 0.03, 0.008, 0.008, 0x5a6472, 0, true);
}
export function playground({ add, box }: Pen, x: number, z: number) {
  box(x, 0.004, z, 0.62, 0.016, 0.5, 0xd8b27a, 0, true);
  for (const s of [-1, 1]) box(x - 0.16 + s * 0.09, 0.02, z - 0.08, 0.016, 0.17, 0.016, 0x3f77a8, 0, true);
  box(x - 0.16, 0.18, z - 0.08, 0.22, 0.016, 0.016, 0x3f77a8, 0, true); box(x - 0.16, 0.06, z - 0.08, 0.07, 0.01, 0.04, 0xc65b45, 0, true);
  box(x + 0.16, 0.02, z - 0.12, 0.09, 0.13, 0.09, 0xe0b04a, 0, true); add("box", x + 0.16, 0.05, z + 0.03, 0.07, 0.012, 0.26, 0xc65b45, { rx: 0.55, detail: true });
  add("cone", x + 0.16, 0.2, z - 0.12, 0.15, 0.08, 0.15, 0xc65b45, { detail: true });
}
export function bench({ box }: Pen, x: number, z: number, along: "x" | "z" = "x") {
  const a = along === "x"; box(x, 0.035, z, a ? 0.17 : 0.05, 0.012, a ? 0.05 : 0.17, WOOD, 0, true); box(a ? x : x - 0.025, 0.05, a ? z - 0.025 : z, a ? 0.17 : 0.01, 0.04, a ? 0.01 : 0.17, WOOD, 0, true);
}
