import { at, Cell, D, inside, W, type Layout } from "@/sim/layout";
import { hash01, rng } from "@/sim/rng";
import { boatAt, BOATS } from "../nature/land";
import { METRE } from "./places";

/** Birds, fish and anglers. They are only a picture: where they are follows from the map and the time. */
export const WATER = -0.55;
const OX = W / 2, OZ = D / 2, TAU = Math.PI * 2;
const ease = (a: number, b: number, v: number) => { const t = Math.min(1, Math.max(0, (v - a) / (b - a))); return t * t * (3 - 2 * t); };
const mix = (a: number, b: number, t: number) => a + (b - a) * t;
export interface Point { x: number; y: number; z: number }
/** Place of a bird. flap: how hard it beats its wings. down: how far it bends to the ground. */
export interface Bird extends Point { air: boolean; flap: number; down: number }
export interface Stand { x: number; z: number; dx: number; dz: number }
interface Flock { x: number; z: number; id: number }
interface Crow { from: Point; to: Point; id: number }
interface Circle { x: number; z: number; rx: number; rz: number; y: number; id: number }
interface School { x: number; side: number; id: number }
export interface Habitat { flocks: Flock[]; anglers: Stand[]; quay: Stand[]; crows: Crow[]; circles: Circle[]; schools: School[] }

export const FLOCK = 12, SCHOOL = 11, ESCORT = 4;
/** z of both banks. */
export const banks = (layout: Layout, x: number) => { const { top, bottom } = layout.river(x + OX); return [top - OZ, bottom - OZ]; };
/** A place on the embankment that looks at the water. side: 0 north, 1 south. */
function onQuay(layout: Layout, x: number, side: number, back: number): Stand {
  const slope = (banks(layout, x + 0.4)[side] - banks(layout, x - 0.4)[side]) / 0.8, n = Math.hypot(slope, 1), dx = (side ? slope : -slope) / n, dz = (side ? -1 : 1) / n;
  return { x: x - dx * back, z: banks(layout, x)[side] - dz * back, dx, dz };
}

export function habitat(layout: Layout, taken: (cell: number) => boolean, lamps: { x: number; z: number; dx: number; dz: number }[]): Habitat {
  const cell = (x: number, z: number) => { const cx = Math.floor(x + OX), cz = Math.floor(z + OZ); return inside(cx, cz) && !taken(at(cx, cz)) ? layout.cells[at(cx, cz)] : Cell.Road; };
  const trees = layout.trees.map((t) => ({ x: t.x - OX, z: t.z - OZ })), clear = (x: number, z: number) => trees.reduce((m, t) => Math.min(m, Math.hypot(t.x - x, t.z - z)), Infinity);
  const dry = (x: number, z: number) => { const [a, b] = banks(layout, x); return Math.max(a - z, z - b); };
  const bridge = (x: number) => layout.bridges.reduce((m, b) => Math.min(m, Math.abs(x + OX - b.x - b.w / 2)), Infinity);

  // Pigeons like open paved places without trees
  const places: Flock[] = [];
  layout.cells.forEach((c, id) => {
    const x = (id % W) + 0.5 - OX, z = Math.floor(id / W) + 0.5 - OZ;
    if ((c === Cell.Plaza || c === Cell.Promenade) && !taken(id) && dry(x, z) > 0.75 && clear(x, z) > 0.45 && [[1, 0], [-1, 0], [0, 1], [0, -1]].every(([a, b]) => [Cell.Plaza, Cell.Promenade, Cell.Park].includes(cell(x + a, z + b)) || dry(x + a, z + b) < 0.5)) places.push({ x, z, id });
  });
  const flocks: Flock[] = [];
  for (const p of places.toSorted((a, b) => hash01(layout.seed, a.id, 101) - hash01(layout.seed, b.id, 101))) if (flocks.length < 12 && flocks.every((f) => Math.hypot(f.x - p.x, f.z - p.z) > 7)) flocks.push(p);

  const free = (x: number, side: number, back: number) => { const s = onQuay(layout, x, side, back); return bridge(x) > 1.9 && cell(s.x - s.dx * 0.3, s.z - s.dz * 0.3) === Cell.Promenade; };
  const anglers: Stand[] = [], quay: Stand[] = [];
  for (let i = 0; i < 40 && anglers.length < 5; i++) {
    const x = (hash01(layout.seed, i, 102) - 0.5) * (W - 10), side = anglers.length % 2;
    if (free(x, side, 0.12) && anglers.every((a) => Math.abs(a.x - x) > 9)) anglers.push(onQuay(layout, x, side, 0.12));
  }
  for (let i = 0; i < 90 && quay.length < 26; i++) {
    // Gulls stand in small groups, some of them beside an angler
    const group = Math.floor(i / 3), a = anglers[group], x = (a ? a.x + 0.45 : (hash01(layout.seed, group, 103) - 0.5) * (W - 8)) + (i % 3) * 0.17 + 0.05 * hash01(i, 104), side = a ? Number(a.dz < 0) : Number(hash01(layout.seed, group, 105) < 0.5);
    if (free(x, side, 0.05) && anglers.every((p) => Math.hypot(p.x - x, p.z - banks(layout, x)[side]) > 0.25)) quay.push(onQuay(layout, x, side, 0.03 + 0.09 * hash01(i, 106)));
  }

  // Crows change between a lamp and the grass near it
  const crows: Crow[] = [];
  for (const [i, l] of lamps.entries()) {
    if (crows.length >= 14) break;
    if (hash01(layout.seed, i, 107) > 0.35) continue;
    const from = { x: l.x + l.dx * 1.75 * METRE, y: 6.71 * METRE, z: l.z + l.dz * 1.75 * METRE };
    if (crows.some((c) => Math.hypot(c.from.x - from.x, c.from.z - from.z) < 6)) continue;
    for (let k = 0; k < 10; k++) {
      const a = hash01(i, k, 108) * TAU, r = 1 + hash01(i, k, 109) * 1.8, x = from.x + Math.cos(a) * r, z = from.z + Math.sin(a) * r;
      if (cell(x, z) !== Cell.Park || ![0.25, 0.5, 0.75, 1].every((t) => clear(mix(from.x, x, t), mix(from.z, z, t)) > 0.32)) continue;
      crows.push({ from, to: { x, y: 0, z }, id: i });
      break;
    }
  }

  const circles: Circle[] = [];
  for (let i = 0; i < 60 && circles.length < 14; i++) {
    const x = (hash01(layout.seed, i, 110) - 0.5) * (W + 6), rx = 1.6 + 1.6 * hash01(i, 111), [a, b] = banks(layout, x);
    if (bridge(x) > rx + 1.3) circles.push({ x, z: (a + b) / 2, rx, rz: Math.min(rx, (b - a) / 2 + 0.3), y: 0.7 + 1.5 * hash01(i, 112), id: i });
  }
  const schools = Array.from({ length: 16 }, (_, i) => ({ x: ((i + 0.5) / 16 - 0.5) * (W + 4) + 2 * (hash01(layout.seed, i, 113) - 0.5), side: i % 2, id: i }));
  return { flocks, anglers, quay, crows, circles, schools };
}

const STEP = 2.6, ALOFT = 12;
/** Where a pigeon stands. Every pause it goes a few steps and pecks. */
function ground(f: Flock, i: number, t: number): Point & { walks: number } {
  const id = f.id * FLOCK + i, clock = t / STEP + hash01(id, 120), k = Math.floor(clock), u = ease(0, 0.42, clock - k), a = hash01(id, 121) * TAU, r = 0.13 + 0.4 * Math.sqrt(hash01(id, 122));
  const px = (n: number) => 0.13 * (hash01(id, n, 123) - 0.5), pz = (n: number) => 0.13 * (hash01(id, n, 124) - 0.5);
  return { x: f.x + Math.cos(a) * r + mix(px(k), px(k + 1), u), y: 0, z: f.z + Math.sin(a) * r + mix(pz(k), pz(k + 1), u), walks: clock - k };
}
/** A flock walks around for a while, flies one and a half circles together and comes back. */
export function pigeonAt(f: Flock, i: number, time: number): Bird {
  const rest = 26 + 22 * hash01(f.id, 125), id = f.id * FLOCK + i, t = (time + f.id * 17.3) % (rest + ALOFT) - rest - 0.6 * hash01(id, 126), s = ground(f, i, time), u = t / (ALOFT - 0.7);
  if (u <= 0 || u >= 1) return { ...s, air: false, flap: 0, down: s.walks > 0.45 && hash01(id, Math.floor(time * 1.6), 127) < 0.55 ? 0.95 * Math.sin(((time * 1.6) % 1) * Math.PI) : 0 };
  const w = ease(0, 0.3, u) * (1 - ease(0.72, 1, u)), a = hash01(f.id, 128) * TAU + u * Math.PI * 3 + 0.35 * hash01(id, 129), r = 1.5 + 0.45 * hash01(id, 130);
  return { x: mix(s.x, f.x + Math.cos(a) * r, w), y: w * (1.05 + 0.4 * hash01(id, 131)) + 0.05 * Math.sin(u * 40 + i) * w, z: mix(s.z, f.z + Math.sin(a) * r, w), air: true, flap: u < 0.35 || u > 0.7 || Math.sin(time * 1.3 + i * 0.4) > -0.2 ? 1 : 0.12, down: 0 };
}
export function crowAt(c: Crow, time: number): Bird {
  const up = 13 + 10 * hash01(c.id, 132), low = 12 + 9 * hash01(c.id, 133), fly = 2.6, t = (time + c.id * 11.7) % (up + low + 2 * fly);
  const way = (u: number, a: Point, b: Point): Bird => ({ x: mix(a.x, b.x, u), y: mix(a.y, b.y, ease(0, 1, u)) + 0.42 * Math.sin(u * Math.PI), z: mix(a.z, b.z, u), air: true, flap: u > 0.6 && a.y > b.y ? 0.25 : 1, down: 0 });
  if (t < up) return { ...c.from, air: false, flap: 0, down: 0 };
  if (t < up + fly) return way((t - up) / fly, c.from, c.to);
  if (t < up + fly + low) return { ...c.to, air: false, flap: 0, down: hash01(c.id, Math.floor(t), 134) < 0.5 ? 0.85 * Math.sin((t % 1) * Math.PI) : 0 };
  return way((t - up - fly - low) / fly, c.to, c.from);
}
/** Gulls sail in ovals over the river. Now and then one comes down to the water. */
export function gullAt(c: Circle, time: number): Bird {
  const turn = hash01(c.id, 135) < 0.5 ? 1 : -1, a = turn * ((time * 0.8) / c.rx) + c.id, round = ((time * 0.8) / c.rx + c.id * 0.7) / TAU, dive = hash01(c.id, Math.floor(round), 136) < 0.35 ? Math.sin(Math.min(1, (round % 1) * 2) * Math.PI) ** 2 : 0;
  return { x: c.x + Math.cos(a) * c.rx, y: mix(c.y + 0.16 * Math.sin(time * 0.5 + c.id), WATER + 0.16, dive), z: c.z + Math.sin(a) * c.rz, air: true, flap: Math.sin(time * 0.7 + c.id * 2.1) > 0.35 || dive > 0.4 ? 0.8 : 0.07, down: 0 };
}
/** Some follow the ferry. */
export function escortAt(layout: Layout, i: number, time: number): Bird {
  const b = boatAt(layout, 1, time), side = i % 2 ? 1 : -1;
  return { x: b.x - b.dir * (1.3 + 0.42 * i + 0.3 * Math.sin(time * 0.31 + i * 2)), y: 0.12 + 0.13 * i + 0.1 * Math.sin(time * 0.6 + i * 1.7), z: b.z + side * (0.22 + 0.13 * i) + 0.24 * Math.sin(time * 0.43 + i * 2.6), air: b.grow > 0.99, flap: Math.sin(time * 0.9 + i * 1.9) > -0.1 ? 0.8 : 0.08, down: 0 };
}
/** Fish of a school swim to and fro along their bank. deep: 0 just under the surface, 1 hardly seen. */
export function swimmerAt(layout: Layout, s: School, i: number, time: number) {
  const id = s.id * SCHOOL + i, a = hash01(id, 140), b = hash01(id, 141), t = time * 0.075 + s.id * 1.9 - 0.03 * a;
  const x = s.x + 2.3 * Math.sin(t) + 0.55 * (a - 0.5) + 0.06 * Math.sin(time * 0.6 + id), [top, bottom] = banks(layout, x), off = 0.75 + 0.55 * (0.5 + 0.5 * Math.sin(t * 1.7 + s.id)) + 0.5 * (b - 0.5) + 0.05 * Math.sin(time * 0.45 + id * 2);
  return { x, z: s.side ? bottom - off : top + off, deep: hash01(id, 142) };
}

/** An angler pulls a fish out from time to time: 0 at the water, 1 in the bucket. */
export function catchAt(i: number, time: number) {
  const every = 31 + i * 7, t = (time + i * 13) % every;
  return t < every - 5 ? null : (t - every + 5) / 5;
}

export interface Leap { x: number; z: number; dx: number; dz: number; long: number; high: number; seconds: number; age: number; kind: number; size: number; again: boolean }
export interface Splash { x: number; z: number; age: number; power: number; id: number }
/** Fish that jump out of the water near the place the camera looks at. */
export class Leaps {
  readonly list: Leap[] = [];
  readonly splashes: Splash[] = [];
  private r;
  private wait = 1;
  private made = 0;
  constructor(private layout: Layout) { this.r = rng(layout.seed + 77); }
  splash(x: number, z: number, power: number) { if (this.splashes.length < 24) this.splashes.push({ x, z, age: 0, power, id: this.made++ }); }
  private start(x: number, z: number, angle: number, kind: number, size: number) {
    const { r } = this, high = (0.12 + 0.13 * r.next()) * size;
    const leap: Leap = { x, z, dx: Math.cos(angle), dz: Math.sin(angle), high, long: high * (1.7 + 0.9 * r.next()), seconds: 0.62 + 1.6 * high, age: 0, kind, size, again: r.next() < 0.3 };
    if (!this.free(x, z) || !this.free(x + leap.dx * leap.long, z + leap.dz * leap.long)) return;
    this.list.push(leap); this.splash(x, z, 0.6 * size);
  }
  free(x: number, z: number) { const [a, b] = banks(this.layout, x); return z > a + 0.5 && z < b - 0.5 && this.layout.bridges.every((p) => Math.abs(x + OX - p.x - p.w / 2) > 1.3); }
  step(dt: number, time: number, focus: { x: number; z: number; radius: number }) {
    for (const s of this.splashes) s.age += dt;
    for (let i = this.splashes.length - 1; i >= 0; i--) if (this.splashes[i].age > 2.4) this.splashes.splice(i, 1);
    for (let i = this.list.length - 1; i >= 0; i--) {
      const l = this.list[i];
      l.age += dt;
      if (l.age < l.seconds) continue;
      this.list.splice(i, 1);
      const x = l.x + l.dx * l.long, z = l.z + l.dz * l.long;
      this.splash(x, z, l.size);
      if (l.again) this.start(x + l.dx * 0.12, z + l.dz * 0.12, Math.atan2(l.dz, l.dx), l.kind, l.size * 0.85);
    }
    this.wait -= dt;
    if (this.wait > 0 || dt === 0) return;
    const { r } = this, wide = Math.min(9, focus.radius * 0.6);
    this.wait = 0.9 + 2.6 * r.next();
    const x = focus.x + (r.next() * 2 - 1) * wide, [a, b] = banks(this.layout, x), z = mix(a, b, 0.08 + 0.84 * r.next());
    if (Math.abs(z - focus.z) > focus.radius + 3) return;
    for (let i = 0; i < BOATS; i++) { const boat = boatAt(this.layout, i, time); if (Math.hypot(boat.x - x, boat.z - z) < 1.7) return; }
    this.start(x, z, r.next() * TAU, r.next() < 0.5 ? 0 : 1, 0.8 + 0.45 * r.next());
  }
}
/** Height and slope of a fish in the air. */
export function leapAt(l: Leap) {
  const u = Math.min(1, l.age / l.seconds);
  return { x: l.x + l.dx * l.long * u, y: WATER - 0.02 + 4 * l.high * u * (1 - u), z: l.z + l.dz * l.long * u, pitch: Math.atan2(4 * l.high * (1 - 2 * u), l.long) };
}
