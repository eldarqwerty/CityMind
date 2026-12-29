import { D, W, type Layout } from "@/sim/layout";
import { rng } from "@/sim/rng";

/** Street traffic without any drawing: crossings, lanes, traffic lights and cars that keep their distance. World units, centred. */
export interface Crossing { x: number; z: number; hx: number; hz: number; out: number[]; lights: boolean; offset: number }
export interface Link { from: number; to: number; dx: number; dz: number; x: number; z: number; length: number; lanes: number[]; back: number }
export interface Network { crossings: Crossing[]; links: Link[] }

const GAP = 0.05;
export function buildNetwork(layout: Layout): Network {
  const crossings: Crossing[] = [], links: Link[] = [], index = new Map<string, number>();
  const cols = layout.roads.filter((r) => r.axis === "z").toSorted((a, b) => a.pos - b.pos), rows = layout.roads.filter((r) => r.axis === "x").toSorted((a, b) => a.pos - b.pos);
  for (const v of cols) for (const h of rows) {
    index.set(v.pos + ":" + h.pos, crossings.length);
    crossings.push({ x: v.pos + v.width / 2 - W / 2, z: h.pos + h.width / 2 - D / 2, hx: v.width / 2, hz: h.width / 2, out: [], lights: false, offset: (v.pos * 1.7 + h.pos * 2.3) % CYCLE });
  }
  const add = (from: number, to: number, width: number) => {
    const a = crossings[from], b = crossings[to], dx = Math.sign(b.x - a.x), dz = Math.sign(b.z - a.z);
    const start = (dx ? a.hx : a.hz) + GAP, end = (dx ? b.hx : b.hz) + GAP;
    a.out.push(links.length);
    links.push({ from, to, dx, dz, x: a.x + dx * start, z: a.z + dz * start, length: Math.abs(b.x - a.x) + Math.abs(b.z - a.z) - start - end, lanes: width > 1 ? [0.32, 0.68] : [0.19], back: 0 });
  };
  const both = (a: string, b: string, width: number) => { const i = index.get(a)!, j = index.get(b)!, n = links.length; add(i, j, width); add(j, i, width); links[n].back = n + 1; links[n + 1].back = n; };
  for (const h of rows) for (let i = 1; i < cols.length; i++) both(cols[i - 1].pos + ":" + h.pos, cols[i].pos + ":" + h.pos, h.width);
  const mid = (layout.river(W / 2).top + layout.river(W / 2).bottom) / 2;
  for (const v of cols) for (let i = 1; i < rows.length; i++) {
    const bridge = rows[i - 1].pos < mid && rows[i].pos > mid;
    if (!bridge || v.width > 1) both(v.pos + ":" + rows[i - 1].pos, v.pos + ":" + rows[i].pos, v.width);
  }
  for (const c of crossings) c.lights = c.out.length > 2;
  return { crossings, links };
}

/** Number of the zebra that a car crosses when it enters a street. */
export const armOf = (crossing: number, dx: number, dz: number) => crossing * 4 + (dx > 0 ? 0 : dx < 0 ? 1 : dz > 0 ? 2 : 3);
export const CYCLE = 16;
/** 0 red, 1 yellow, 2 green. The streets along x and along z take turns, between them all lights are red. */
export function lightAt(c: Crossing, alongX: boolean, time: number): 0 | 1 | 2 {
  const t = (time + c.offset + (alongX ? 0 : CYCLE / 2)) % CYCLE;
  return t < 5.8 ? 2 : t < 6.8 ? 1 : 0;
}
/** People cross a street only at the start of the green phase of the other street, so they are over before it ends. */
export const mayCross = (c: Crossing, walkAlongX: boolean, time: number) => !c.lights || (time + c.offset + (walkAlongX ? 0 : CYCLE / 2)) % CYCLE < 1.6;

export interface Car {
  link: number; lane: number; next: number; nextLane: number;
  /** distance along the link; below zero the car is still turning in from the previous link */
  s: number; v: number; size: number; cruise: number; waited: number; brake: boolean;
  turn: { x: number; z: number; cx: number; cz: number; ex: number; ez: number; length: number; from: number } | null;
  route: number[] | null; step: number;
  /** number of the model, -1 for a bus */
  kind: number;
}

export class TrafficModel {
  readonly cars: Car[] = [];
  time = 0;
  /** zebras with people on them, filled by the walkers */
  readonly busy: Uint8Array;
  private random = rng(4711);
  private queues: Car[][];
  /** cars that are on each crossing now */
  private inside: Car[][];

  constructor(readonly net: Network, cars: { size: number; kind?: number }[], buses: { size: number; route: number[]; at: number }[]) {
    this.queues = net.links.map(() => []);
    this.inside = net.crossings.map(() => []);
    this.busy = new Uint8Array(net.crossings.length * 4);
    // Free places are spread over all lanes first, so nobody starts inside another car
    const places: [number, number, number][] = [];
    net.links.forEach((l, i) => l.lanes.forEach((_, k) => { for (let s = 0.9; s < l.length - 0.5; s += 1.25) places.push([i, k, s]); }));
    this.random.shuffle(places);
    for (const b of buses) {
      const i = places.findIndex(([l, k]) => l === b.route[b.at % b.route.length] && k === net.links[l].lanes.length - 1);
      if (i < 0) continue;
      const [link, lane, s] = places.splice(i, 1)[0];
      // A bus is long and takes the neighbouring places too
      for (let j = places.length - 1; j >= 0; j--) if (places[j][0] === link && places[j][1] === lane && Math.abs(places[j][2] - s) < 1.6) places.splice(j, 1);
      this.push(link, lane, s, b.size, 1.25, b.route, b.at % b.route.length, -1);
    }
    for (const c of cars) { const p = places.pop(); if (!p) break; this.push(p[0], p[1], p[2], c.size, 1.35 + this.random.next() * 0.9, null, 0, c.kind ?? 0); }
  }
  private push(link: number, lane: number, s: number, size: number, cruise: number, route: number[] | null, step: number, kind: number) {
    const car: Car = { link, lane, next: 0, nextLane: 0, s, v: 0, size, cruise, waited: 0, brake: false, turn: null, route, step, kind };
    this.plan(car);
    this.cars.push(car);
  }
  /** Chooses the street after the next crossing. */
  private plan(car: Car) {
    const { links, crossings } = this.net, l = links[car.link];
    if (car.route) car.next = car.route[(car.step + 1) % car.route.length];
    else {
      const options = crossings[l.to].out.filter((i) => i !== l.back);
      const straight = options.find((i) => links[i].dx === l.dx && links[i].dz === l.dz);
      car.next = !options.length ? l.back : straight !== undefined && this.random.next() < 0.62 ? straight : options[Math.floor(this.random.next() * options.length)];
    }
    const n = links[car.next], right = -l.dz * n.dx + l.dx * n.dz;
    car.nextLane = car.route || right > 0 ? n.lanes.length - 1 : right < 0 ? 0 : Math.min(car.lane, n.lanes.length - 1);
  }

  step(dt: number, pace: number, count = this.cars.length) {
    this.time += dt;
    const { links, crossings } = this.net;
    for (const q of this.queues) q.length = 0;
    for (const q of this.inside) q.length = 0;
    for (let i = 0; i < count; i++) {
      const car = this.cars[i];
      this.queues[car.link].push(car);
      // Until the rear has left the crossing
      if (car.turn) this.inside[links[car.link].from].push(car);
    }
    for (const q of this.queues) q.sort((a, b) => b.s - a.s);
    for (let i = 0; i < count; i++) {
      const car = this.cars[i], l = links[car.link], queue = this.queues[car.link];
      let room = Infinity;
      for (let k = queue.indexOf(car) - 1; k >= 0; k--) if (queue[k].lane === car.lane) { room = queue[k].s - queue[k].size / 2 - car.s - car.size / 2 - 0.09; break; }
      if (room === Infinity) {
        const c = crossings[l.to], line = l.length - car.size / 2 - car.s;
        const light = c.lights ? lightAt(c, l.dx !== 0, this.time) : 2;
        // On yellow only cars that can still stop do so
        const stop = light === 0 || (light === 1 && (car.v * car.v) / 7 < line) || (line < 1.5 && car.waited < 25 && (!this.free(car) || this.busy[armOf(l.to, links[car.next].dx, links[car.next].dz)] > 0));
        const wait = stop || (line < 0.35 && this.blocked(car));
        if (wait && line > -0.12) room = Math.max(0, line);
      }
      const wish = Math.min(car.cruise * pace * (car.turn && car.s < 0 ? 0.6 : 1), Math.sqrt(Math.max(0, 7 * room)));
      const before = car.v;
      car.v = wish > car.v ? Math.min(wish, car.v + 1.5 * dt) : Math.max(wish, car.v - 7 * dt);
      car.brake = car.v < before - 0.2 * dt || (car.v < 0.05 && room < 0.4);
      car.waited = car.v < 0.05 ? car.waited + dt : 0;
      car.s += Math.min(car.v * dt, Math.max(0, room));
      if (car.s >= l.length - car.size / 2 && this.passes(car, room)) this.enter(car);
      if (car.s >= car.size / 2) car.turn = null;
    }
  }
  private passes(car: Car, room: number) { return room > 0.001 && car.s > 0; }
  /** Is there a place behind the last car of the next street? Keeps crossings clear. */
  private free(car: Car) {
    let last = Infinity;
    for (const other of this.queues[car.next]) if (other.lane === car.nextLane) last = Math.min(last, other.s - other.size / 2);
    return last > car.size + 0.12;
  }
  /** Curve over the crossing: from the present place to the lane of the next street. */
  private curve(car: Car) {
    const from = this.pose(car), l = this.net.links[car.link], n = this.net.links[car.next], side = n.lanes[car.nextLane];
    const ex = n.x - n.dz * side, ez = n.z + n.dx * side;
    // Control point: where both lanes meet. On a straight way it is the middle.
    const same = n.dx === l.dx && n.dz === l.dz, back = n.dx === -l.dx && n.dz === -l.dz;
    const cx = same ? (from.x + ex) / 2 : back ? from.x + l.dx * 0.6 : l.dx ? ex : from.x, cz = same ? (from.z + ez) / 2 : back ? from.z + l.dz * 0.6 : l.dx ? from.z : ez;
    const direct = Math.hypot(ex - from.x, ez - from.z), length = Math.max(0.05, (direct + Math.hypot(cx - from.x, cz - from.z) + Math.hypot(ex - cx, ez - cz)) / 2);
    return { x: from.x, z: from.z, cx, cz, ex, ez, length, from: car.link };
  }
  /** Does the way over the crossing meet the rest of the way of a car that is already there? Whoever is inside never waits, so nobody blocks for ever. */
  private blocked(car: Car) {
    const others = this.inside[this.net.links[car.link].to];
    if (!others.length) return false;
    const mine = this.curve(car), at = (c: { x: number; z: number; cx: number; cz: number; ex: number; ez: number }, u: number) => { const w = 1 - u; return [w * w * c.x + 2 * w * u * c.cx + u * u * c.ex, w * w * c.z + 2 * w * u * c.cz + u * u * c.ez]; };
    for (const o of others) {
      if (!o.turn) continue; // has just left
      const p = this.pose(o);
      if (Math.hypot(p.x - mine.x, p.z - mine.z) < (o.size + car.size) / 2 + 0.06) return true;
      // Cars from the same street drive one after another or side by side
      if (o.turn.from === car.link) continue;
      const rest = Math.max(0, 1 + (o.s - o.size / 2) / o.turn.length), end = o.size / 2;
      const n = this.net.links[o.link];
      for (let i = 0; i <= 8; i++) {
        const [mx, mz] = at(mine, i / 8);
        for (let k = 0; k <= 8; k++) {
          const u = rest + (1.12 - rest) * (k / 8), [ox, oz] = u <= 1 ? at(o.turn, u) : [o.turn.ex + n.dx * end, o.turn.ez + n.dz * end];
          if (Math.abs(mx - ox) < 0.3 && Math.abs(mz - oz) < 0.3 && Math.hypot(mx - ox, mz - oz) < 0.27) return true;
        }
      }
    }
    return false;
  }
  private enter(car: Car) {
    const turn = this.curve(car);
    car.turn = turn;
    car.link = car.next; car.lane = car.nextLane; car.s = -turn.length;
    this.inside[this.net.links[car.link].from].push(car);
    if (car.route) car.step = (car.step + 1) % car.route.length;
    this.plan(car);
  }
  /** Position and direction of travel. */
  pose(car: Car) {
    const l = this.net.links[car.link], side = l.lanes[car.lane];
    if (car.s < 0 && car.turn) {
      const { x, z, cx, cz, length } = car.turn, u = 1 + car.s / length, w = 1 - u, ex = l.x - l.dz * side, ez = l.z + l.dx * side;
      let dx = 2 * w * (cx - x) + 2 * u * (ex - cx), dz = 2 * w * (cz - z) + 2 * u * (ez - cz);
      const n = Math.hypot(dx, dz);
      if (n > 1e-4) { dx /= n; dz /= n; } else { dx = l.dx; dz = l.dz; }
      return { x: w * w * x + 2 * w * u * cx + u * u * ex, z: w * w * z + 2 * w * u * cz + u * u * ez, dx, dz };
    }
    return { x: l.x + l.dx * car.s - l.dz * side, z: l.z + l.dz * car.s + l.dx * side, dx: l.dx, dz: l.dz };
  }
}

/** Turns the corner points of a bus line into the streets it runs along. */
export function routeLinks(net: Network, points: [number, number][]): number[] {
  const nearest = ([x, z]: [number, number]) => { let best = 0, d = Infinity; net.crossings.forEach((c, i) => { const e = Math.hypot(c.x - (x - W / 2), c.z - (z - D / 2)); if (e < d) { d = e; best = i; } }); return best; };
  const stops = points.map(nearest), out: number[] = [];
  stops.forEach((from, k) => {
    const goal = stops[(k + 1) % stops.length];
    for (let at = from, guard = 0; at !== goal && guard < 40; guard++) {
      const a = net.crossings[at], g = net.crossings[goal];
      const best = a.out.filter((i) => { const c = net.crossings[net.links[i].to]; return Math.hypot(c.x - g.x, c.z - g.z) < Math.hypot(a.x - g.x, a.z - g.z) - 0.01; })
        .toSorted((i, j) => { const e = (n: number) => { const l = net.links[n]; return Math.abs((g.x - a.x) * l.dz - (g.z - a.z) * l.dx); }; return e(i) - e(j); })[0];
      if (best === undefined) return;
      out.push(best); at = net.links[best].to;
    }
  });
  // Only a closed loop can be driven for ever
  return out.length > 2 && out.every((l, i) => net.links[l].to === net.links[out[(i + 1) % out.length]].from) ? out : [];
}
