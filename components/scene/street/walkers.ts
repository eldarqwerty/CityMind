import { at, Cell, D, inside, W, type Layout } from "@/sim/layout";
import { rng } from "@/sim/rng";
import { armOf, mayCross, type Network } from "./network";
import type { Door, Gate, Place } from "./places";

/** Pavement corner of a crossing. Pavements join corners of neighbouring crossings, zebras join corners of one crossing. */
interface Corner { x: number; z: number; crossing: number; next: { to: number; zebra: 0 | 1 | 2 }[] }
export interface Walker {
  x: number; z: number; fromX: number; fromZ: number; toX: number; toZ: number;
  corner: number; came: number; cell: number; zebra: 0 | 1 | 2; pending: number;
  speed: number; phase: number; moving: number; heading: number; shift: number; active: boolean; size: number;
  /** On the way into a shop: to its path, to the door, back to the pavement. inside: seconds left in the shop. */
  errand: { door: Door; phase: 0 | 1 | 2 } | null; inside: number;
}
export interface Focus { x: number; z: number; radius: number }
const EDGE = 0.065;
/** half width of a driveway on the pavement */
const WIDE = 0.2, PAIR = 10000;
const WALKABLE = new Set<number>([Cell.Park, Cell.Plaza, Cell.Promenade]);

/**
 * People live only around the point the camera looks at. Whoever gets out of that circle appears again at its rim,
 * so a few hundred figures are enough for busy streets everywhere. Crowded districts get more of them.
 */
export class WalkerModel {
  readonly walkers: Walker[];
  readonly corners: Corner[] = [];
  private cells: number[] = [];
  private free = new Uint8Array(W * D);
  private random = rng(9091);
  /** doors beside the pavement between two corners, driveways by cell */
  private doors = new Map<number, Door[]>();
  private gates = new Map<number, Gate[]>();

  constructor(private layout: Layout, private net: Network, count: number) {
    net.crossings.forEach((c, i) => { for (const sz of [-1, 1]) for (const sx of [-1, 1]) this.corners.push({ x: c.x + sx * (c.hx - EDGE), z: c.z + sz * (c.hz - EDGE), crossing: i, next: [] }); });
    const id = (crossing: number, sx: number, sz: number) => crossing * 4 + (sz > 0 ? 2 : 0) + (sx > 0 ? 1 : 0);
    net.crossings.forEach((_, i) => { for (const a of [-1, 1]) {
      this.join(id(i, -1, a), id(i, 1, a), 1);
      this.join(id(i, a, -1), id(i, a, 1), 2);
    } });
    for (const l of net.links) if (l.dx > 0 || l.dz > 0) for (const s of [-1, 1]) {
      if (l.dx) this.join(id(l.from, 1, s), id(l.to, -1, s), 0); else this.join(id(l.from, s, 1), id(l.to, s, -1), 0);
    }
    this.setBlocked(() => false);
    this.walkers = Array.from({ length: count }, () => ({ x: 0, z: 0, fromX: 0, fromZ: 0, toX: 0, toZ: 0, corner: -1, came: -1, cell: -1, zebra: 0, pending: -1, speed: 0.11 + this.random.next() * 0.07, phase: this.random.next() * 6, moving: 1, heading: 0, shift: 0.012 + this.random.next() * 0.022, active: false, size: 0.94 + this.random.next() * 0.12, errand: null, inside: 0 }));
  }
  private join(a: number, b: number, zebra: 0 | 1 | 2) { this.corners[a].next.push({ to: b, zebra }); this.corners[b].next.push({ to: a, zebra }); }

  /** Parks and squares without trees and without new buildings. */
  setBlocked(blocked: (x: number, z: number) => boolean) {
    const trees = new Set(this.layout.trees.map((t) => at(Math.floor(t.x), Math.floor(t.z))));
    this.cells = [];
    for (let z = 0; z < D; z++) for (let x = 0; x < W; x++) {
      const i = at(x, z), ok = WALKABLE.has(this.layout.cells[i]) && !trees.has(i) && !blocked(x, z);
      this.free[i] = ok ? 1 : 0;
      if (ok) this.cells.push(i);
    }
    for (const w of this.walkers ?? []) if (w.cell >= 0 && !this.free[w.cell]) w.active = false;
  }

  /** Shops people go into and driveways they share with cars. */
  setPlaces(places: Place[]) {
    this.doors.clear(); this.gates.clear();
    for (const p of places) {
      for (const g of p.gates ?? []) for (const key of new Set([-WIDE, WIDE].map((o) => at(Math.floor(g.x + o * Math.abs(p.dz) + W / 2), Math.floor(g.z + o * Math.abs(p.dx) + D / 2))))) this.gates.set(key, [...(this.gates.get(key) ?? []), g]);
      for (const d of p.doors) this.corners.forEach((a, i) => { for (const { to, zebra } of a.next) {
        const b = this.corners[to], long = Math.hypot(b.x - a.x, b.z - a.z), t = ((d.x - a.x) * (b.x - a.x) + (d.z - a.z) * (b.z - a.z)) / (long * long);
        if (!zebra && t > 0.02 && t < 0.98 && Math.hypot(a.x + (b.x - a.x) * t - d.x, a.z + (b.z - a.z) * t - d.z) < 0.03) this.doors.set(i * PAIR + to, [...(this.doors.get(i * PAIR + to) ?? []), d]);
      } });
    }
    for (const w of this.walkers) if (w.errand) w.active = false;
  }
  leaveGates() { for (const list of this.gates.values()) for (const g of list) g.busy = false; }
  /** Goes to one of the shops ahead, now and then. */
  private call(w: Walker) {
    const list = this.doors.get(w.came * PAIR + w.corner);
    if (!list || this.random.next() > 0.45) return;
    const dx = Math.sign(Math.round((w.toX - w.x) * 10)), dz = Math.sign(Math.round((w.toZ - w.z) * 10)), ahead = list.filter((d) => (d.x - w.x) * dx + (d.z - w.z) * dz > 0.1);
    if (!ahead.length) return;
    const door = ahead[Math.floor(this.random.next() * ahead.length)];
    w.errand = { door, phase: 0 };
    w.toX = door.x - dz * w.shift; w.toZ = door.z + dx * w.shift;
  }
  private shop(w: Walker) {
    const { door, phase } = w.errand!, long = Math.hypot(door.ix - door.x, door.iz - door.z), dx = (door.ix - door.x) / long, dz = (door.iz - door.z) / long;
    if (phase === 0) { w.errand!.phase = 1; w.toX = door.ix - dz * w.shift; w.toZ = door.iz + dx * w.shift; }
    else if (phase === 1) { w.errand!.phase = 2; w.inside = 4 + this.random.next() * 14; w.x = door.ix + dz * w.shift; w.z = door.iz - dx * w.shift; w.toX = door.x + dz * w.shift; w.toZ = door.z - dx * w.shift; w.heading = Math.atan2(-dx, -dz); }
    else { w.errand = null; this.aim(w); }
  }

  step(dt: number, time: number, focus: Focus, crowd: number[], count: number, busy?: Uint8Array) {
    busy?.fill(0);
    this.leaveGates();
    for (let i = 0; i < this.walkers.length; i++) {
      const w = this.walkers[i];
      if (i >= count) { w.active = false; continue; }
      const away = Math.hypot(w.x - focus.x, w.z - focus.z);
      // After a jump of the camera the whole circle is filled again
      if (!w.active || away > focus.radius * 1.04) { this.place(w, focus, crowd, w.active && away < focus.radius * 1.4); if (!w.active) continue; }
      if (w.inside > 0) { w.inside -= dt; w.moving = 0; continue; }
      if (w.pending >= 0) {
        // Waits at the kerb for the light
        const c = this.corners[w.corner];
        w.moving = Math.max(0, w.moving - dt * 6);
        if (mayCross(this.net.crossings[c.crossing], w.zebra === 1, time)) { const to = w.pending; w.pending = -1; this.head(w, to); }
        continue;
      }
      const dx = w.toX - w.x, dz = w.toZ - w.z, left = Math.hypot(dx, dz), pace = w.zebra ? 0.3 : w.speed, run = pace * dt;
      if (w.cell < 0 && !w.zebra && this.gates.size) {
        // A car in the driveway goes first, but nobody stops in its way
        let wait = false;
        for (const g of this.gates.get(at(Math.floor(w.x + W / 2), Math.floor(w.z + D / 2))) ?? []) {
          const off = Math.max(Math.abs(g.x - w.x), Math.abs(g.z - w.z));
          const towards = (g.x - w.x) * dx + (g.z - w.z) * dz > 0;
          // The last step before the driveway counts already, otherwise a car could start in the same moment
          if (off < WIDE || (!g.closed && towards && off < WIDE + 0.02)) g.busy = true;
          else if (g.closed && towards && off < WIDE + 0.06) wait = true;
        }
        if (wait) { w.moving = Math.max(0, w.moving - dt * 6); continue; }
      }
      w.moving = Math.min(1, w.moving + dt * 5);
      if (w.zebra && busy) {
        const from = this.corners[w.came], c = this.net.crossings[from.crossing];
        busy[w.zebra === 1 ? armOf(from.crossing, 0, from.z - c.z) : armOf(from.crossing, from.x - c.x, 0)] = 1;
      }
      const want = Math.atan2(dx, dz);
      if (left > 0.01) w.heading += Math.atan2(Math.sin(want - w.heading), Math.cos(want - w.heading)) * Math.min(1, dt * 7);
      w.phase += Math.min(run, left) * 44;
      if (left > run) { w.x += (dx / left) * run; w.z += (dz / left) * run; continue; }
      w.x = w.toX; w.z = w.toZ;
      if (w.cell >= 0) this.stroll(w); else if (w.errand) this.shop(w); else this.turn(w);
    }
  }
  private head(w: Walker, to: number) {
    w.came = w.corner; w.corner = to;
    this.aim(w);
    if (!w.zebra && this.doors.size) this.call(w);
  }
  private aim(w: Walker) {
    const c = this.corners[w.corner];
    // Everybody keeps to the right half of the pavement, so people who meet do not walk through each other
    const from = this.corners[w.came], dx = Math.sign(Math.round((c.x - from.x) * 10)), dz = Math.sign(Math.round((c.z - from.z) * 10));
    w.toX = c.x - dz * w.shift; w.toZ = c.z + dx * w.shift;
  }
  private turn(w: Walker) {
    const c = this.corners[w.corner], options = c.next.filter((n) => n.to !== w.came);
    const plain = options.filter((n) => !n.zebra), zebra = options.filter((n) => n.zebra);
    const list = (plain.length && this.random.next() < (w.zebra ? 0.9 : 0.6)) || !zebra.length ? plain : zebra;
    const n = (list.length ? list : c.next)[Math.floor(this.random.next() * (list.length || c.next.length))];
    w.zebra = n.zebra;
    if (n.zebra) w.pending = n.to; else this.head(w, n.to);
  }
  private stroll(w: Walker) {
    const x = w.cell % W, z = Math.floor(w.cell / W), start = Math.floor(this.random.next() * 4);
    for (let k = 0; k < 4; k++) {
      const [ax, az] = ([[1, 0], [0, 1], [-1, 0], [0, -1]] as const)[(start + k) % 4], nx = x + ax, nz = z + az;
      if (!inside(nx, nz) || !this.free[at(nx, nz)] || (k < 3 && at(nx, nz) === w.came)) continue;
      w.came = w.cell; w.cell = at(nx, nz);
      w.toX = nx + 0.5 - W / 2 + (this.random.next() - 0.5) * 0.7; w.toZ = nz + 0.5 - D / 2 + (this.random.next() - 0.5) * 0.7;
      return;
    }
  }
  /** At the start people fill the circle, later they come in from its rim. */
  private place(w: Walker, focus: Focus, crowd: number[], rim: boolean) {
    w.active = false;
    for (let i = 0; i < 24; i++) {
      const park = this.random.next() < 0.3 && this.cells.length > 0;
      let x: number, z: number, corner = -1, to = -1, cell = -1;
      if (park) { cell = this.cells[Math.floor(this.random.next() * this.cells.length)]; x = (cell % W) + 0.5 - W / 2; z = Math.floor(cell / W) + 0.5 - D / 2; }
      else {
        corner = Math.floor(this.random.next() * this.corners.length);
        const c = this.corners[corner], ways = c.next.filter((n) => !n.zebra);
        if (!ways.length) continue;
        to = ways[Math.floor(this.random.next() * ways.length)].to;
        const t = this.random.next(), e = this.corners[to];
        x = c.x + (e.x - c.x) * t; z = c.z + (e.z - c.z) * t;
      }
      const d = Math.hypot(x - focus.x, z - focus.z);
      if (d > focus.radius || (rim && i < 16 && d < focus.radius * 0.8)) continue;
      const cx = Math.floor(x + W / 2), cz = Math.floor(z + D / 2);
      if (!inside(cx, cz) || this.random.next() > (crowd[this.layout.districtOf[at(cx, cz)]] ?? 0.5)) continue;
      if (this.walkers.some((o) => o.active && Math.abs(o.x - x) < 0.07 && Math.abs(o.z - z) < 0.07)) continue;
      Object.assign(w, { x, z, toX: x, toZ: z, corner, came: -1, cell, zebra: 0, pending: -1, active: true, errand: null, inside: 0 });
      if (cell < 0) { this.head(w, to); if (Math.abs(w.toX - x) < 0.1 && Math.abs(w.toX - x) < Math.abs(w.toZ - z)) w.x = w.toX; else if (Math.abs(w.toZ - z) < 0.1) w.z = w.toZ; }
      w.heading = Math.atan2(w.toX - x, w.toZ - z);
      return;
    }
  }
}
