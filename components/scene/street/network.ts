import { D, W, type Layout } from "@/sim/layout";
import { rng } from "@/sim/rng";
import { along, type Place, type Way } from "./places";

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
  /** a business in this street the driver wants to go to, and the way through it */
  goal: Place | null; visit: Visit | null;
}
/** d: distance along the way. stops: what is still ahead. rest: seconds at the present stop. out: is joining the lane again. */
export interface Visit { place: Place; way: Way; d: number; stops: Way["stops"]; rest: number; out: boolean; waited: number }

export class TrafficModel {
  readonly cars: Car[] = [];
  time = 0;
  /** zebras with people on them, filled by the walkers */
  readonly busy: Uint8Array;
  private random = rng(4711);
  private queues: Car[][];
  /** cars that are on each crossing now */
  private inside: Car[][];
  /** businesses beside each street */
  private places = new Map<number, Place[]>();
  private guests = new Map<Place, Car[]>();
  private opened = false;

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
    const car: Car = { link, lane, next: 0, nextLane: 0, s, v: 0, size, cruise, waited: 0, brake: false, turn: null, route, step, kind, goal: null, visit: null };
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

  /** Opens and closes businesses. Guests of a closed one go on in another street. At the start some guests are already there. */
  setPlaces(list: Place[]) {
    this.places.clear(); this.guests.clear();
    for (const p of list) { this.places.set(p.link, [...(this.places.get(p.link) ?? []), p]); this.guests.set(p, []); for (const g of p.gates ?? []) g.closed = g.busy = false; }
    for (const car of this.cars) {
      if (car.goal && !this.guests.has(car.goal)) car.goal = null;
      if (car.visit && !this.guests.has(car.visit.place)) { car.visit = null; this.settle(car); }
    }
    // Only once: later guests come by themselves
    if (this.opened) return;
    this.opened = true;
    const free = this.cars.filter((c) => this.visitor(c) && !c.visit);
    for (const p of list) for (const way of p.ways) {
      const car = free.shift();
      if (!car) return;
      const last = way.slow ? (way.slow[0] + way.slow[1]) / 2 : way.stops[p.kind === "fuel" ? 0 : way.stops.length - 1].d;
      Object.assign(car, { link: p.link, lane: this.net.links[p.link].lanes.length - 1, turn: null, goal: null, v: 0, s: p.sOut });
      this.plan(car);
      car.visit = { place: p, way, d: last, stops: way.stops.filter((q) => q.d === last), rest: 0, out: false, waited: 0 };
    }
  }
  private visitor(car: Car) { return !car.route && car.size < 0.5; }
  /** Puts a car on a free piece of some lane. */
  private settle(car: Car) {
    for (let i = 0; i < 400; i++) {
      const link = Math.floor(this.random.next() * this.net.links.length), l = this.net.links[link], lane = Math.floor(this.random.next() * l.lanes.length), s = 0.5 + this.random.next() * (l.length - 1);
      if (this.cars.some((o) => o !== car && o.link === link && o.lane === lane && Math.abs(o.s - s) < (o.size + car.size) / 2 + 0.2)) continue;
      Object.assign(car, { link, lane, s, v: 0, turn: null, waited: 0 });
      break;
    }
    this.plan(car);
  }
  /** Leaves the lane if there is room. A full business is passed. */
  private admit(car: Car, p: Place) {
    const link = this.net.links[car.link], x = Math.max(0, car.s - p.sIn);
    if (car.lane !== link.lanes.length - 1) return false;
    const all = this.guests.get(p) ?? [], list = all.filter((c) => c.visit), on = (w: Way) => list.filter((c) => c.visit!.way === w), way = p.ways.toSorted((a, b) => on(a).length - on(b).length)[0], ahead = on(way);
    if (ahead.length >= p.room || list.some((c) => c.visit!.d - c.size / 2 < way.off + car.size * 1.6 + 0.1)) return false;
    // At the pumps the front one is taken first
    const stops = p.kind === "fuel" ? [ahead.some((c) => c.visit!.d < way.stops[0].d + 0.1) ? way.stops[1] : way.stops[0]] : way.stops;
    car.visit = { place: p, way, d: x, stops, rest: 0, out: false, waited: 0 };
    car.goal = null;
    all.push(car);
    return true;
  }
  /** Is the lane free for a car that wants to leave a lot? Cars behind must be able to stop. */
  private gap(car: Car, p: Place) {
    if (p.gates![1].busy) return false;
    for (const o of this.queues[car.link]) {
      if (o === car || o.lane !== car.lane) continue;
      const front = o.s + o.size / 2, rear = o.s - o.size / 2;
      if (front > p.line ? rear < p.sOut + car.size / 2 + 0.1 : p.line - front < (o.v * o.v) / 7 + 0.04) return false;
    }
    return true;
  }
  /** One step of a car inside a lot. */
  private drive(car: Car, dt: number, pace: number) {
    const v = car.visit!, { way, place: p } = v, gates = p.gates!, l = this.net.links[car.link];
    let room = Infinity, limit = 0.75 * pace;
    const left = way.length - v.d;
    for (const o of this.guests.get(p)!) if (o !== car && o.visit) {
      const w = o.visit, rest = w.way.length - w.d;
      // On the shared piece of two ways the car that is closer to the end goes first
      const between = w.way === way || w.d < p.split ? w.d - v.d : rest < p.merge ? left - rest : 0;
      if (between > 0) room = Math.min(room, between - (o.size + car.size) / 2 - 0.08);
    }
    if (way.slow && v.d > way.slow[0] - 0.1 && v.d < way.slow[1]) limit = 0.18;
    const stop = v.stops[0];
    if (stop) {
      const left = stop.d - v.d;
      if (left > 0.012) room = Math.min(room, left);
      else { v.rest += dt; if (v.rest > stop.seconds * (0.8 + 0.5 * ((car.cruise * 7) % 1))) { v.stops = v.stops.slice(1); v.rest = 0; } else room = 0; }
    }
    const hold = way.hold - car.size / 2;
    if (!v.out) {
      const left = hold - v.d;
      if (left < 0.03) { v.waited += dt; if (this.gap(car, p)) v.out = true; }
      if (!v.out) room = Math.min(room, Math.max(0, left));
    } else for (const o of this.queues[car.link]) if (o !== car && o.lane === car.lane && o.s > car.s) room = Math.min(room, o.s - o.size / 2 - car.s - car.size / 2 - 0.09);
    const wish = Math.min(limit, Math.sqrt(Math.max(0, 7 * room))), before = car.v;
    car.v = wish > car.v ? Math.min(wish, car.v + 1.2 * dt) : Math.max(wish, car.v - 7 * dt);
    car.brake = car.v < before - 0.2 * dt || car.v < 0.05;
    v.d += Math.min(car.v * dt, Math.max(0, room));
    if (v.d < way.pavement + car.size / 2 + 0.02) gates[0].closed = true;
    if (v.out) gates[1].closed = true;
    // The lane sees the car as long as a part of it is there
    const at = along(way, Math.min(v.d, way.length));
    car.s = (at.x - l.x) * l.dx + (at.z - l.z) * l.dz;
    if (v.d >= way.length) { car.visit = null; car.waited = 0; }
  }

  step(dt: number, pace: number, count = this.cars.length) {
    this.time += dt;
    const { links, crossings } = this.net;
    for (const q of this.queues) q.length = 0;
    for (const q of this.inside) q.length = 0;
    for (const [p, list] of this.guests) { list.length = 0; for (const g of p.gates ?? []) g.closed = false; }
    for (let i = 0; i < count; i++) {
      const car = this.cars[i], v = car.visit;
      if (v) {
        this.guests.get(v.place)!.push(car);
        if (!v.out && v.d > v.way.off + car.size / 2) continue;
      }
      this.queues[car.link].push(car);
      // Until the rear has left the crossing
      if (car.turn) this.inside[links[car.link].from].push(car);
    }
    for (const q of this.queues) q.sort((a, b) => b.s - a.s);
    for (let i = 0; i < count; i++) {
      const car = this.cars[i], l = links[car.link], queue = this.queues[car.link];
      if (car.visit) { this.drive(car, dt, pace); continue; }
      let room = Infinity, turning = Infinity;
      for (let k = queue.indexOf(car) - 1; k >= 0; k--) if (queue[k].lane === car.lane) { room = queue[k].s - queue[k].size / 2 - car.s - car.size / 2 - 0.09; break; }
      if (room === Infinity) {
        const c = crossings[l.to], line = l.length - car.size / 2 - car.s;
        const light = c.lights ? lightAt(c, l.dx !== 0, this.time) : 2;
        // On yellow only cars that can still stop do so
        const stop = light === 0 || (light === 1 && (car.v * car.v) / 7 < line) || (line < 1.5 && car.waited < 25 && (!this.free(car) || this.busy[armOf(l.to, links[car.next].dx, links[car.next].dz)] > 0));
        const wait = stop || (line < 0.35 && this.blocked(car));
        if (wait && line > -0.12) room = Math.max(0, line);
      }
      if (car.goal && car.s > 0) {
        const p = car.goal, left = p.sIn - car.s;
        if (left > 0) turning = Math.sqrt(0.36 + 5 * left);
        // Lets people on the pavement pass first
        else if (p.gates![0].busy && left > -0.05 && car.waited < 6) room = 0;
        else if (left > -0.12 && this.admit(car, p)) { this.drive(car, dt, pace); continue; }
        else car.goal = null;
      }
      // Whoever has waited long at an exit is let out
      for (const p of this.places.get(car.link) ?? []) if (p.gates && car.lane === l.lanes.length - 1) {
        const left = p.line - car.s - car.size / 2;
        if (left > (car.v * car.v) / 7 - 0.02 && left < 1.2 && this.guests.get(p)!.some((g) => g.visit && !g.visit.out && g.visit.waited > 3)) room = Math.min(room, Math.max(0, left - 0.05));
      }
      const wish = Math.min(car.cruise * pace * (car.turn && car.s < 0 ? 0.6 : 1), turning, Math.sqrt(Math.max(0, 7 * room)));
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
    car.goal = null;
    if (this.visitor(car) && car.lane === this.net.links[car.link].lanes.length - 1) for (const p of this.places.get(car.link) ?? []) if (p.ways.length && this.random.next() < 0.8) { car.goal = p; break; }
  }
  /** Position and direction of travel. */
  pose(car: Car) {
    if (car.visit) return along(car.visit.way, car.visit.d);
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
