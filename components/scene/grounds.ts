import { at, Cell, D, inside, W, type Layout, type Rect } from "@/sim/layout";
import { hash01 } from "@/sim/rng";
import { ASPHALT, hedge, KERB, lampPost, parkingRow, planter, SPACE } from "./details";
import { fairParts, squareParts } from "./fun/park";
import { composed, Style, type Part, type SceneBuilding } from "./parts";
import { parkParts } from "./play";
import { buildNetwork } from "./street/network";
import { parkingLots, placesOf, type Lot } from "./street/places";

/** What the picture adds to parks and free land: parking, playgrounds, a fun fair and a square with a tree. The simulation does not know these things. */
export interface Decor extends SceneBuilding { parts: Part[]; cells: number[] }
export interface Grounds {
  /** whole blocks of green: the fun fair and the main square of the city */
  fair: Rect | null; square: Rect | null; playgrounds: (Rect & { variant: number })[]; lots: Lot[];
  /** cells between courtyards with parked cars and the street */
  drives: Set<number>;
}
const cache = new WeakMap<Layout, Grounds>();
export function groundsOf(layout: Layout): Grounds {
  const known = cache.get(layout);
  if (known) return known;
  const net = buildNetwork(layout), places = placesOf(layout, net), lots = parkingLots(layout, net), { cells } = layout;

  // Blocks that are parks or squares as a whole. Those near the centre come first.
  const seen = new Set<number>(), blocks: (Rect & { plaza: boolean; far: number })[] = [];
  cells.forEach((type, start) => {
    if (seen.has(start) || (type !== Cell.Park && type !== Cell.Plaza)) return;
    const open = [start], all: number[] = [];
    seen.add(start);
    while (open.length) {
      const c = open.pop()!, x = c % W, z = Math.floor(c / W);
      all.push(c);
      for (const [a, b] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) { const n = at(x + a, z + b); if (inside(x + a, z + b) && !seen.has(n) && cells[n] === type) { seen.add(n); open.push(n); } }
    }
    const xs = all.map((c) => c % W), zs = all.map((c) => Math.floor(c / W)), x = Math.min(...xs), z = Math.min(...zs), w = Math.max(...xs) - x + 1, d = Math.max(...zs) - z + 1;
    if (w * d === all.length && Math.min(w, d) >= 6 && Math.max(w, d) <= 11) blocks.push({ x, z, w, d, plaza: type === Cell.Plaza, far: Math.hypot(x + w / 2 - W / 2, z + d / 2 - D / 2) });
  });
  blocks.sort((a, b) => a.far - b.far);
  const square = blocks.find((b) => b.plaza) ?? blocks[1] ?? blocks[0] ?? null, green = blocks.filter((b) => b !== square), fair = green.find((b) => !b.plaza) ?? null, playgrounds: Grounds["playgrounds"] = [];
  // The other parks get two playgrounds each
  for (const b of green) if (b !== fair && !b.plaza) for (const k of [0, 1]) {
    const along = b.w >= b.d, x = along ? b.x + Math.floor(b.w / 4) - 1 + k * Math.ceil(b.w / 2) : b.x + Math.floor((b.w - 3) / 2), z = along ? b.z + Math.floor((b.d - 3) / 2) : b.z + Math.floor(b.d / 4) - 1 + k * Math.ceil(b.d / 2);
    playgrounds.push({ x, z, w: 3, d: 3, variant: (playgrounds.length * 2 + k) % 4 });
  }
  // Some more on the green along the river
  const green3 = (x: number, z: number) => [0, 1, 2].every((i) => [0, 1, 2].every((j) => inside(x + i, z + j) && cells[at(x + i, z + j)] === Cell.Park));
  const candidates: { x: number; z: number; order: number }[] = [];
  for (let z = 0; z < D - 2; z++) for (let x = 0; x < W - 2; x++) if (green3(x, z)) candidates.push({ x, z, order: hash01(layout.seed, x, z, 201) });
  const used = [square, fair, ...blocks].filter((r) => r !== null), clear = (c: { x: number; z: number }, gap: number) => [...used, ...playgrounds].every((r) => c.x + 3 + gap <= r.x || r.x + r.w + gap <= c.x || c.z + 3 + gap <= r.z || r.z + r.d + gap <= c.z);
  for (const c of candidates.toSorted((a, b) => a.order - b.order)) { if (playgrounds.length >= 13) break; if (clear(c, 6)) playgrounds.push({ x: c.x, z: c.z, w: 3, d: 3, variant: [1, 0, 2, 3][playgrounds.length % 4] }); }

  // The shortest way from every courtyard with cars to a street
  const taken = new Set([...places, ...lots].flatMap((p) => p.cells)), drives = new Set<number>(), done = new Set<number>();
  for (const b of layout.buildings) for (let z = b.z; z < b.z + b.d; z++) for (let x = b.x; x < b.x + b.w; x++) taken.add(at(x, z));
  const beside = (c: number, f: (n: number) => boolean) => [[1, 0], [-1, 0], [0, 1], [0, -1]].some(([a, b]) => inside((c % W) + a, Math.floor(c / W) + b) && f(at((c % W) + a, Math.floor(c / W) + b)));
  cells.forEach((type, start) => {
    if (type !== Cell.Parking || done.has(start)) return;
    const from = new Map<number, number>([[start, -1]]), open = [start];
    let end = -1;
    for (let i = 0; i < open.length && i < 400; i++) {
      const c = open[i];
      if (cells[c] === Cell.Parking || drives.has(c)) done.add(c);
      if (beside(c, (n) => cells[n] === Cell.Road)) { end = c; break; }
      const next: number[] = [];
      beside(c, (n) => { if (!from.has(n) && !taken.has(n) && [Cell.Parking, Cell.Yard, Cell.Land].includes(cells[n])) next.push(n); return false; });
      // Asphalt that is there already comes first
      for (const n of next) { from.set(n, c); if (cells[n] === Cell.Parking || drives.has(n)) open.splice(i + 1, 0, n); else open.push(n); }
    }
    for (let c = end; c >= 0; c = from.get(c)!) if (cells[c] !== Cell.Parking) drives.add(c);
  });
  const out = { fair, square, playgrounds, lots, drives };
  cache.set(layout, out);
  return out;
}

/** Cars on a public parking: x along the street, z to the street, direction. */
export const lotBays = (): [number, number, number][] => [
  ...Array.from({ length: 11 }, (_, i): [number, number, number] => [(i - 5) * SPACE, -0.68, Math.PI]),
  ...[-1, 1].flatMap((s) => Array.from({ length: 4 }, (_, i): [number, number, number] => [s * (0.5 + i * SPACE), 0.66, 0])),
];
function lotParts(seed: number) {
  return composed(seed, (pen) => {
    const { add, box, tree } = pen, blue = 0x2f62c9;
    box(0, 0, 0, 3, 0.02, 2, ASPHALT); parkingRow(pen, 0, -0.68, 11); for (const s of [-1, 1]) parkingRow(pen, s * (0.5 + 1.5 * SPACE), 0.66, 4);
    box(0, 0.02, -0.96, 3, 0.03, 0.06, KERB); for (const s of [-1, 1]) { box(s * 1.47, 0.02, 0, 0.06, 0.03, 2, KERB); box(s * 0.92, 0.02, 0.95, 1.1, 0.03, 0.08, KERB); hedge(pen, s * 0.92, 0.96, 1.05, 0.05, 0.1); box(s * 0.32, 0.0205, 0.62, 0.05, 0.004, 0.24, 0xe9e9e4, Style.Bare, true); lampPost(pen, s * 1.42, -0.2); }
    // Arrows of the entry, a sign, a pay machine and a barrier
    for (const [x, s] of [[-0.13, -1], [0.13, 1]] as const) { box(x, 0.0205, 0.6, 0.02, 0.003, 0.2, 0xe9e9e4, Style.Bare, true); add("box", x - 0.025, 0.0205, 0.6 + s * 0.09, 0.016, 0.003, 0.08, 0xe9e9e4, { ry: s * 0.6, style: Style.Bare, detail: 2 }); add("box", x + 0.025, 0.0205, 0.6 + s * 0.09, 0.016, 0.003, 0.08, 0xe9e9e4, { ry: -s * 0.6, style: Style.Bare, detail: 2 }); }
    add("cyl", 0.34, 0, 0.95, 0.025, 0.42, 0.025, 0x8d969e, { detail: true }); box(0.34, 0.4, 0.95, 0.2, 0.2, 0.02, blue, Style.Bare); box(0.31, 0.43, 0.963, 0.03, 0.14, 0.006, 0xffffff, Style.Bare, true); box(0.35, 0.54, 0.963, 0.07, 0.025, 0.006, 0xffffff, Style.Bare, true); box(0.35, 0.485, 0.963, 0.07, 0.025, 0.006, 0xffffff, Style.Bare, true); box(0.38, 0.485, 0.963, 0.025, 0.08, 0.006, 0xffffff, Style.Bare, true);
    box(-0.32, 0.02, 0.86, 0.06, 0.16, 0.05, blue, 0, true); box(-0.32, 0.12, 0.887, 0.04, 0.04, 0.004, 0xdff1ff, Style.Bare, 2); box(0.27, 0.02, 0.88, 0.05, 0.12, 0.05, 0xe7b53c, 0, true); box(0.02, 0.12, 0.88, 0.5, 0.014, 0.014, 0xf4f4f0, Style.Bare, true); for (let i = 0; i < 4; i++) box(-0.16 + i * 0.11, 0.1195, 0.88, 0.05, 0.015, 0.015, 0xd84a3a, Style.Bare, 2);
    planter(pen, -1.36, 0.9, 0.16, 0.12); planter(pen, 1.36, 0.9, 0.16, 0.12); tree(-1.4, -0.94, 0.3); tree(1.4, -0.94, 0.3); tree(0, -0.97, 0.3);
  });
}
const composedOnce = new WeakMap<Layout, (Decor[] | undefined)[]>();
/** Everything that stands still. What the player has built on disappears. */
export function decorOf(layout: Layout, winter: boolean, taken: (cell: number) => boolean): Decor[] {
  let both = composedOnce.get(layout);
  if (!both) composedOnce.set(layout, (both = []));
  return (both[Number(winter)] ??= allDecor(layout, winter)).filter((d) => !d.cells.some(taken));
}
function allDecor(layout: Layout, winter: boolean): Decor[] {
  const g = groundsOf(layout), out: Decor[] = [];
  const put = (id: string, r: Rect, rot: number, parts: Part[]) => {
    const list: number[] = [];
    for (let z = Math.floor(r.z); z < r.z + r.d; z++) for (let x = Math.floor(r.x); x < r.x + r.w; x++) list.push(at(x, z));
    out.push({ id, kind: "park", ...r, rot, district: layout.districtOf[list[0]], height: 0.3, variant: 0, seed: list[0], level: 1, progress: 1, disabled: false, parts, cells: list });
  };
  for (const l of g.lots) { const w = l.dx ? 2 : 3, d = l.dx ? 3 : 2, rot = Math.round(Math.atan2(l.dx, l.dz) / (Math.PI / 2) + 4) % 4; put(l.id, { x: Math.round(l.x + W / 2 - w / 2), z: Math.round(l.z + D / 2 - d / 2), w, d }, rot, lotParts(l.cells[0])); }
  g.playgrounds.forEach((p, i) => put("play" + i, { x: p.x, z: p.z, w: 3, d: 3 }, 0, composed(at(p.x, p.z), (pen) => parkParts(pen, p.variant))));
  if (g.fair) put("fair", g.fair, 0, composed(3, (pen) => fairParts(pen, g.fair!)));
  if (g.square) put(winter ? "square-winter" : "square", g.square, 0, composed(5, (pen) => squareParts(pen, g.square!, winter)));
  return out;
}
