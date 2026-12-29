import { at, Cell, D, W, type Layout } from "@/sim/layout";
import { hash01 } from "@/sim/rng";
import type { Network } from "./network";

/** Metres of the Blender models to units of the scene. */
export const METRE = 0.088;

/**
 * Small businesses on vacant lots beside the streets. Like the traffic they are only a picture: the simulation does not know them,
 * and a lot is free for the player. Coordinates inside a lot are metres of assets/blender/shops.py: x along the street, the front looks along -y.
 */
export type PlaceKind = "wash" | "fuel" | "burger" | "shops";
/** Where the sign and the window lie on public/models/signs.webp, colour of the awning, name of the things in front of the shop. */
export const BRANDS = [
  { sign: 0, window: 0, tint: 0x6b3f25, set: "set_cafe" }, { sign: 1, window: 1, tint: 0xc9862f, set: null }, { sign: 2, window: 2, tint: 0x1c9150, set: "set_market" }, { sign: 3, window: 3, tint: 0x0fa968, set: null },
  { sign: 4, window: 4, tint: 0xd9487a, set: "set_flowers" }, { sign: 5, window: 5, tint: 0xa5362b, set: "set_barber" }, { sign: 9, window: 6, tint: 0x22465a, set: "set_books" }, { sign: 10, window: 7, tint: 0xf47fa6, set: "set_cafe" },
] as const;
export const SHOP_MODELS = ["shop_flat", "shop_gable", "shop_loft"] as const;
export interface Shop { x: number; brand: number; model: number }
export interface Way { x: Float32Array; z: Float32Array; d: Float32Array; length: number; off: number; pavement: number; hold: number; stops: { d: number; seconds: number }[]; slow: [number, number] | null }
export interface Gate { x: number; z: number; closed: boolean; busy: boolean }
/** On the pavement, behind the door and the height of the floor between them. */
export interface Door { x: number; z: number; ix: number; iz: number; y: number }
export interface Place {
  id: string; kind: PlaceKind; cells: number[]; district: number;
  /** centre in the scene and the direction the front looks */
  x: number; z: number; dx: number; dz: number;
  /** the street in front and the place on it where cars leave and join the lane */
  link: number; sIn: number; sOut: number; line: number; ways: Way[]; room: number;
  /** Two ways share their beginning (up to this distance) and their end (from this distance to the end). */
  split: number; merge: number;
  gates: [Gate, Gate] | null;
  shops: Shop[]; doors: Door[]; seed: number;
}

/** From metres of a lot to the scene. */
export const spotOf = (p: Pick<Place, "x" | "z" | "dx" | "dz">, x: number, y: number): [number, number] => [p.x + (x * p.dz - y * p.dx) * METRE, p.z + (-x * p.dx - y * p.dz) * METRE];
const DRIVE = 11.5, JOIN = 16, CURVE = 4, STREETS = { wash: 3, fuel: 3, burger: 2 } as const;

/** Way of a car through a lot, with round corners. The first and the last point lie on the lane. */
function way(place: Pick<Place, "x" | "z" | "dx" | "dz">, points: [number, number][], stops: [number, number, number][], slow: [[number, number], [number, number]] | null): Way {
  const xs: number[] = [], ys: number[] = [];
  const put = (x: number, y: number) => { xs.push(x); ys.push(y); };
  points.forEach(([x, y], i) => {
    if (!i || i === points.length - 1) return put(x, y);
    const [ax, ay] = points[i - 1], [bx, by] = points[i + 1], a = Math.hypot(ax - x, ay - y), b = Math.hypot(bx - x, by - y), r = Math.min(CURVE, a / 2.05, b / 2.05);
    const fx = x + ((ax - x) / a) * r, fy = y + ((ay - y) / a) * r, tx = x + ((bx - x) / b) * r, ty = y + ((by - y) / b) * r;
    for (let k = 0; k <= 10; k++) { const u = k / 10, w = 1 - u; put(w * w * fx + 2 * w * u * x + u * u * tx, w * w * fy + 2 * w * u * y + u * u * ty); }
  });
  const n = xs.length, out = { x: new Float32Array(n), z: new Float32Array(n), d: new Float32Array(n) };
  for (let i = 0; i < n; i++) {
    [out.x[i], out.z[i]] = spotOf(place, xs[i], ys[i]);
    if (i) out.d[i] = out.d[i - 1] + Math.hypot(xs[i] - xs[i - 1], ys[i] - ys[i - 1]) * METRE;
  }
  /** Distance along the way at the place nearest to a point. */
  const reach = (x: number, y: number) => {
    let best = 0, far = Infinity;
    for (let i = 1; i < n; i++) {
      const vx = xs[i] - xs[i - 1], vy = ys[i] - ys[i - 1], t = Math.max(0, Math.min(1, ((x - xs[i - 1]) * vx + (y - ys[i - 1]) * vy) / (vx * vx + vy * vy || 1)));
      const e = Math.hypot(xs[i - 1] + vx * t - x, ys[i - 1] + vy * t - y);
      if (e < far - 1e-6) { far = e; best = out.d[i - 1] + (out.d[i] - out.d[i - 1]) * t; }
    }
    return best;
  };
  const length = out.d[n - 1], lane = points[0][1];
  return {
    ...out, length, off: reach(DRIVE, lane + CURVE), pavement: reach(DRIVE, -16.6), hold: reach(-DRIVE, lane + CURVE),
    stops: stops.map(([x, y, seconds]) => ({ d: reach(x, y), seconds })), slow: slow && [reach(...slow[0]), reach(...slow[1])],
  };
}

/** Position and direction at a distance along a way. */
export function along(w: Way, d: number) {
  let i = 1;
  while (i < w.d.length - 1 && w.d[i] < d) i++;
  const span = w.d[i] - w.d[i - 1] || 1, t = (d - w.d[i - 1]) / span, dx = (w.x[i] - w.x[i - 1]) / span, dz = (w.z[i] - w.z[i - 1]) / span;
  // Between two short pieces the direction turns smoothly
  const j = Math.min(w.d.length - 1, i + 1), next = w.d[j] - w.d[j - 1] || 1, nx = j > i ? (w.x[j] - w.x[j - 1]) / next : dx, nz = j > i ? (w.z[j] - w.z[j - 1]) / next : dz;
  const soft = span < 0.12 ? Math.max(0, Math.min(1, t)) : 0, ax = dx + (nx - dx) * soft, az = dz + (nz - dz) * soft, n = Math.hypot(ax, az) || 1;
  return { x: w.x[i - 1] + (w.x[i] - w.x[i - 1]) * t, z: w.z[i - 1] + (w.z[i] - w.z[i - 1]) * t, dx: ax / n, dz: az / n };
}

const cache = new WeakMap<Layout, Place[]>();
/** The same city always has the same businesses. */
export function placesOf(layout: Layout, net: Network): Place[] {
  const known = cache.get(layout);
  if (known) return known;
  const busy = new Set<number>();
  for (const b of layout.buildings) for (let z = b.z; z < b.z + b.d; z++) for (let x = b.x; x < b.x + b.w; x++) busy.add(at(x, z));
  // Lots inside the city come first, the outer side of the ring road is only a reserve
  const cols = layout.roads.filter((r) => r.axis === "z").map((r) => r.pos), rows = layout.roads.filter((r) => r.axis === "x").map((r) => r.pos);
  const inner = (x: number, z: number) => x + W / 2 > Math.min(...cols) && x + W / 2 < Math.max(...cols) && z + D / 2 > Math.min(...rows) && z + D / 2 < Math.max(...rows);
  /** Every free rectangle of three cells along a street, on the right side of the traffic. */
  const lots = (deep: number) => net.links.flatMap((l, link) => {
    const c = net.crossings[l.from], half = l.dx ? c.hz : c.hx, rx = -l.dz, rz = l.dx, out: (Pick<Place, "x" | "z" | "dx" | "dz" | "cells" | "link" | "district"> & { s: number; order: number })[] = [];
    for (let o = 0; o + 3 <= l.length + 0.2; o++) {
      if (deep > 2 && (o < 1 || o + 3 > l.length - 0.9)) continue;
      const s = o + 1.45, x = l.x + l.dx * s + rx * (half + deep / 2), z = l.z + l.dz * s + rz * (half + deep / 2), cells: number[] = [];
      for (let i = -1; i <= 1; i++) for (let j = 0; j < deep; j++) cells.push(at(Math.floor(x + l.dx * i + rx * (j + 0.5 - deep / 2) + W / 2), Math.floor(z + l.dz * i + rz * (j + 0.5 - deep / 2) + D / 2)));
      if (cells.every((q) => layout.cells[q] === Cell.Land && !busy.has(q))) out.push({ x, z, dx: -rx, dz: -rz, cells, link, s, district: layout.districtOf[cells[0]], order: hash01(layout.seed, cells[0], deep, link) + (inner(x, z) ? 0 : 1) });
    }
    return out;
  }).toSorted((a, b) => a.order - b.order);

  const out: Place[] = [], far = (l: { x: number; z: number }, d: number, only?: PlaceKind) => out.every((p) => (only && p.kind !== only) || Math.hypot(p.x - l.x, p.z - l.z) >= d);
  const take = (l: ReturnType<typeof lots>[number], kind: PlaceKind): Place => {
    l.cells.forEach((q) => busy.add(q));
    const place: Place = { id: kind + l.cells[0] + "-" + l.link, kind, cells: l.cells, district: l.district, x: l.x, z: l.z, dx: l.dx, dz: l.dz, link: l.link, sIn: l.s - JOIN * METRE, sOut: l.s + JOIN * METRE, line: l.s + 9.4 * METRE, ways: [], room: 0, split: 0, merge: 0, gates: null, shops: [], doors: [], seed: l.cells[0] };
    out.push(place);
    return place;
  };
  const drives = lots(3);
  for (const kind of ["fuel", "wash", "burger"] as const) for (let k = 0; k < STREETS[kind]; k++) {
    const fits = (q: (typeof drives)[number], apart: number) => q.cells.every((c) => !busy.has(c)) && far(q, 9) && far(q, apart, kind);
    const l = drives.find((q) => q.order < 1 && fits(q, 24) && out.every((p) => p.district !== q.district)) ?? drives.find((q) => q.order < 1 && fits(q, 16)) ?? drives.find((q) => fits(q, 24));
    if (!l) continue;
    const p = take(l, kind), link = net.links[p.link], side = link.lanes.at(-1)!, c = net.crossings[link.from], lane = -1.5 / METRE - ((link.dx ? c.hz : c.hx) - side) / METRE;
    const around = (middle: [number, number][]): [number, number][] => [[JOIN, lane], [DRIVE, lane], ...middle, [-DRIVE, lane], [-JOIN, lane]];
    if (kind === "wash") p.ways = [way(p, around([[DRIVE, 5], [-DRIVE, 5]]), [[DRIVE, 0.4, 2.5]], [[8, 5], [-6.5, 5]])];
    else if (kind === "fuel") p.ways = [-5, 2.5].map((y) => way(p, around([[DRIVE, y], [-DRIVE, y]]), [[-3, y, 7], [3, y, 7]], null));
    else p.ways = [way(p, around([[DRIVE, 11.5], [-9.6, 11.5], [-9.6, -4], [-DRIVE, -10]]), [[DRIVE, -2.6, 2.5], [-9.6, 3.4, 3.5]], null)];
    p.room = kind === "fuel" ? 2 : 3;
    if (kind === "fuel") { const [w] = p.ways, bend = 4.5 * METRE; p.split = w.stops[1].d - bend; p.merge = w.length - w.stops[0].d - bend; }
    const gate = (x: number): Gate => { const [gx, gz] = spotOf(p, x, -1.5 / METRE - 0.74); return { x: gx, z: gz, closed: false, busy: false }; };
    p.gates = [gate(DRIVE), gate(-DRIVE)];
    if (kind === "burger") p.doors = [door(p, 1.4, -2.7, 1.5)];
  }
  for (const q of lots(2)) {
    if (out.filter((p) => p.kind === "shops").length >= 9) break;
    if (q.cells.some((c) => busy.has(c)) || !far(q, 7) || out.filter((p) => p.district === q.district).length > 2) continue;
    const p = take(q, "shops"), n = out.length, first = Math.floor(hash01(p.seed, 3) * BRANDS.length);
    p.shops = [-11.36, 0, 11.36].map((x, i) => ({ x, brand: (first + i * 3 + n) % BRANDS.length, model: Math.floor((hash01(p.seed, 4) * 3 + i) % 3) }));
    p.doors = p.shops.map((s) => door(p, s.x + 3.45, -3, 1));
  }
  cache.set(layout, out);
  return out;
}
function door(p: Pick<Place, "x" | "z" | "dx" | "dz">, x: number, y: number, half: number): Door {
  const [kx, kz] = spotOf(p, x, -half / METRE - 0.74), [ix, iz] = spotOf(p, x, y);
  return { x: kx, z: kz, ix, iz, y: half > 1 ? 0.018 : 0.0076 };
}

/** Whatever the player builds takes the lot. */
export const openPlaces = (places: Place[], taken: (cell: number) => boolean) => places.filter((p) => !p.cells.some(taken));
