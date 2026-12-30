import * as THREE from "three";
import { D, W, type Rect } from "@/sim/layout";
import { hash01 } from "@/sim/rng";
import { Batch } from "../street/batch";
import { funMaterial, type StreetModels } from "../street/models";
import { METRE } from "../street/places";
import { fairPlan, fairWays, frameAt, squarePlan, squareWays, trackGeometry, trackOf, trainAt, wayAt, type Track } from "./plan";

const M = METRE, TAU = Math.PI * 2, CARS = 6;
const c = (v: number) => new THREE.Color(v);
const CABINS = [0xd84a3a, 0xf2b52e, 0x3f9a55, 0x2f78c4, 0x8f5fb8, 0xe8763a].map(c), HORSE = [0xc8453b, 0x2f78c4, 0x3f9a55, 0x8f5fb8].map(c), ROOFS = [0xd84a3a, 0x2f78c4, 0x3f9a55, 0xf2b52e].map(c);
export interface Person { x: number; y: number; z: number; dx: number; dz: number; id: number; phase: number; moving: number; child?: boolean; skates?: boolean }
export interface FunView {
  away: (x: number, z: number) => number; seen: (x: number, z: number, r: number) => boolean; night: number; range: number;
  /** a passenger: the matrix is the seat in the scene, z looks ahead */
  ride: (seat: THREE.Matrix4, id: number, child: boolean) => void;
  walk: (p: Person) => void;
  light: (x: number, z: number, size: number, power: number) => void;
}

/** The rides of the fun fair, the tree and the market on the main square. All positions follow from the time. */
export class Fun {
  readonly group = new THREE.Group();
  changed = false;
  private material = funMaterial();
  private meshes: Batch[] = [];
  private own: THREE.BufferGeometry[] = [];
  /** near and far shape of the Christmas tree */
  private tree: Batch[] = [];
  /** Small things that nobody can make out from a distance. */
  private small: Batch[] = [];
  private fair: { r: Rect; x: number; z: number; plan: ReturnType<typeof fairPlan>; track: Track; wheel: Batch; cabins: Batch; carousel: Batch; horses: Batch; ship: Batch; chairs: Batch; cars: Batch; ways: [number, number][][] } | null = null;
  private square: { r: Rect; x: number; z: number; plan: ReturnType<typeof squarePlan>; winter: boolean; ways: [number, number][][] } | null = null;
  constructor(private models: StreetModels) {}

  /** state.x of a model says how much snow stays on it. */
  private set(name: string, geometry: THREE.BufferGeometry | undefined, at: { x: number; y?: number; z: number; turn: number; tint?: THREE.Color; size?: number }[], snow = 1, shadow = true, lit = 0) {
    const b = new Batch(name, geometry ?? new THREE.BufferGeometry(), this.material, at.length);
    at.forEach((p) => b.put(p.x, p.y ?? 0.014, p.z, p.turn, M * (p.size ?? 1), M * (p.size ?? 1), p.tint ?? WHITE, snow, lit));
    b.mesh.count = b.n; b.n = 0;
    b.mesh.castShadow = shadow; b.mesh.receiveShadow = true; b.mesh.frustumCulled = true; b.mesh.computeBoundingSphere();
    if (!shadow && !name.startsWith("square_tree")) this.small.push(b);
    this.meshes.push(b); this.group.add(b.mesh);
    return b;
  }
  open(fair: Rect | null, square: Rect | null, winter: boolean) {
    this.clear(); this.changed = true;
    if (!this.models.fun_wheel) return;
    if (fair) {
      const plan = fairPlan(fair), x = fair.x + fair.w / 2 - W / 2, z = fair.z + fair.d / 2 - D / 2, at = (p: { x: number; z: number; turn?: number }, o: { y?: number; tint?: THREE.Color; size?: number } = {}) => ({ x: x + p.x, z: z + p.z, turn: p.turn ?? 0, ...o }), many = (n: number, tints: THREE.Color[]) => Array.from({ length: n }, (_, i) => at({ x: 0, z: 0 }, { tint: tints[i % tints.length] }));
      const track = trackOf(plan.coaster), rails = trackGeometry(track);
      this.own.push(rails);
      const k = 1 / M, scaled = rails.scale(k, k, k);
      this.set("fair_track", scaled, [at({ x: 0, z: 0 }, { y: 0, tint: c(0xd84a3a) })], 0.25, true, 0.3);
      this.set("fair_stand", this.models.fun_wheel_stand, [at(plan.wheel, { tint: c(0xf4f6f8) })], 1, true, 0.12); this.set("fair_gate", this.models.fun_gate, [at(plan.gate, { tint: c(0xc8453b) })]);
      this.set("fair_ship_stand", this.models.fun_ship_stand, [at(plan.ship, { tint: c(0x2f78c4) })], 1, true, 0.25); this.set("fair_chairs_stand", this.models.fun_chairs_stand, [at(plan.chairs, { tint: c(0x8f5fb8) })]);
      this.set("fair_tents", this.models.fun_tent, plan.tents.map((p, i) => at(p, { tint: ROOFS[i % 4] })));
      const moving = (b: Batch, wide = 1.5) => { b.mesh.boundingSphere!.radius += wide; b.mesh.instanceMatrix.setUsage(THREE.DynamicDrawUsage); return b; };
      this.fair = {
        r: fair, x, z, plan, track, ways: fairWays(fair),
        wheel: moving(this.set("fair_wheel", this.models.fun_wheel, [at(plan.wheel, { y: 15.6 * M + 0.014, tint: c(0xdfe6ee) })], 0.15)), cabins: moving(this.set("fair_cabins", this.models.fun_cabin, many(12, CABINS), 0.7, false), 6),
        carousel: moving(this.set("fair_carousel", this.models.fun_carousel, [at(plan.carousel, { tint: c(0xd84a3a) })], 1, true, 0.3)), horses: moving(this.set("fair_horses", this.models.fun_horse, many(20, HORSE), 0, false, 0.35), 6),
        ship: moving(this.set("fair_ship", this.models.fun_ship, [at(plan.ship, { y: 9.2 * M, tint: c(0xd84a3a) })], 0.2, true, 0.3)), chairs: moving(this.set("fair_chairs", this.models.fun_chairs, [at(plan.chairs, { tint: c(0xf2b52e) })], 1, true, 0.25)),
        cars: moving(this.set("fair_cars", this.models.fun_car, many(CARS, [c(0x2f78c4), c(0xf2b52e)]), 0, false), 8),
      };
    }
    if (square) {
      const plan = squarePlan(square), x = square.x + square.w / 2 - W / 2, z = square.z + square.d / 2 - D / 2, at = (p: { x: number; z: number; turn: number }, tint = WHITE, size = 1) => ({ x: x + p.x, z: z + p.z, turn: p.turn, tint, size });
      this.square = { r: square, x, z, plan, winter, ways: squareWays(square) };
      if (winter) {
        this.tree = [this.models.xmas_tree, this.models.xmas_tree_far].map((g, i) => this.set("square_tree" + i, g, [at(plan.tree)], 0.8, i === 1, 0.75));  this.set("square_lights", this.models.xmas_lights, [at(plan.tree)], 0, false); this.set("square_arch", this.models.xmas_arch, [at(plan.arch)], 0.8);
        this.set("square_stalls", this.models.xmas_stall, plan.stalls.map((p, i) => at(p, ROOFS[i % 3]))); this.set("square_snowmen", this.models.xmas_snowman, plan.snowmen.map((p, i) => at(p, WHITE, i === 2 ? 1.15 : 0.9))); this.set("square_deer", this.models.xmas_deer, plan.deer.map((p) => at(p)), 0, false);
      }
    }
  }

  frame(time: number, v: FunView) {
    const { fair: f, square: s } = this, far = f ? v.away(f.x, f.z) : 0, off = s ? v.away(s.x, s.z) : 0;
    this.tree.forEach((b, i) => { b.mesh.visible = (off > 26) === (i === 1); });
    // Shadows are drawn seldom and with whatever is there, so only things without a shadow of their own come and go
    for (const b of this.small) b.mesh.visible = (b.mesh.name.startsWith("fair") ? far : off) < 62;
    if (this.fair) this.ride(this.fair, time, v);
    if (this.square) this.gather(this.square, time, v);
  }
  private ride(f: NonNullable<Fun["fair"]>, time: number, v: FunView) {
    const { plan: p, x, z } = f, d = v.away(x, z);
    if (d > 130 || !v.seen(x, z, 6)) return; // stands still when it is far away
    const near = d < v.range * 1.5 + 6, turn = (b: Batch, i: number, m: THREE.Matrix4) => { m.toArray(b.mesh.instanceMatrix.array, i * 16); b.mesh.instanceMatrix.needsUpdate = true; };
    /** Somebody on a seat: place on it in metres and the direction they look. */
    const seat = (on: THREE.Matrix4, sx: number, sy: number, sz: number, look: number, id: number, child = false) => { if (near) v.ride(m3.copy(on).multiply(m4.makeRotationY(look).setPosition(sx, sy - (child ? 0.56 : 0.82), sz)), id, child); };
    // Wheel with hanging cabins
    const a = time * 0.085, y = 15.6 * M + 0.014, wx = x + p.wheel.x, wz = z + p.wheel.z;
    turn(f.wheel, 0, m1.makeRotationZ(a).scale(ONE).setPosition(wx, y, wz));
    for (let i = 0; i < 12; i++) {
      const b = a + (i / 12) * TAU;
      m1.makeRotationZ(0.05 * Math.sin(time * 0.9 + i * 2)).scale(ONE).setPosition(wx + Math.cos(b) * 13 * M, y + Math.sin(b) * 13 * M, wz); turn(f.cabins, i, m1);
      for (const s of [-1, 1]) if (hash01(i, s, 301) < 0.72) seat(m1, s * 0.62, -2.18, 0.25 * (hash01(i, s, 302) - 0.5), s * -1.5708, 2000 + i * 2 + (s > 0 ? 1 : 0));
    }
    // Carousel: horses go up and down on their poles
    const t = time * 0.42; m2.makeRotationY(t).scale(ONE).setPosition(x + p.carousel.x, 0.014, z + p.carousel.z); turn(f.carousel, 0, m2);
    for (let i = 0; i < 20; i++) {
      const outer = i < 12, b = outer ? (i / 12) * TAU : ((i - 12) / 8) * TAU + 0.2, r = outer ? 4.6 : 3.0;
      m1.copy(m2).multiply(m3.makeRotationY(b + Math.PI).setPosition(Math.cos(b) * r, 0.42 + 0.24 * Math.sin(time * 1.9 + i * 2.1), -Math.sin(b) * r)); turn(f.horses, i, m1);
      if (hash01(i, 303) < 0.75) seat(m1, 0, 1.48, 0.04, 0, 2100 + i, hash01(i, 304) < 0.8);
    }
    // The ship swings for a while and rests for the next guests
    const u = (time % 46) / 46, power = Math.min(1, Math.max(0, u < 0.35 ? u / 0.35 : u < 0.62 ? 1 : 1 - (u - 0.62) / 0.24)), swing = 0.92 * power * Math.sin(time * 1.75);
    m1.makeRotationZ(swing).scale(ONE).setPosition(x + p.ship.x, 9.2 * M, z + p.ship.z); turn(f.ship, 0, m1);
    for (let i = 1; i < 12; i++) if (i !== 6) { const q = i / 6 - 1, h = 1.35 + 0.55 * Math.abs(q) ** 3; for (const s of [-1, 0, 1]) if (hash01(i, s, 305) < 0.7) seat(m1, q * 5.6, -7.6 + 2.1 * q * q + h * 0.45 + 0.34, s * 0.42 * (1 - Math.abs(q) ** 3 * 0.5), q > 0 ? -1.5708 : 1.5708, 2200 + i * 3 + s); }
    // Flying chairs
    m1.makeRotationY(-time * 0.75).scale(ONE).setPosition(x + p.chairs.x, 0.014 + 0.02 * Math.sin(time * 0.6), z + p.chairs.z); turn(f.chairs, 0, m1);
    for (let i = 0; i < 12; i++) if (hash01(i, 306) < 0.8) { const b = (i / 12) * TAU; m2.copy(m1).multiply(m3.makeRotationY(b)); seat(m2, 8.25, 3.76, 0, 0, 2300 + i, i % 3 === 0); }
    // Train
    const s0 = trainAt(f.track, time);
    for (let i = 0; i < CARS; i++) {
      frameAt(f.track, s0 - i * 2.42 * M, m1).scale(ONE); e.setFromMatrixPosition(m1); m1.setPosition(e.x + x, e.y, e.z + z); turn(f.cars, i, m1);
      for (const s of [-1, 1]) if (hash01(i, s, Math.floor(time / f.track.period), 307) < 0.85) seat(m1, s * 0.36, 0.6, -0.36, 0, 2400 + i * 2 + (s > 0 ? 1 : 0));
    }
    if (v.night > 0.03) for (const [lx, lz, size, power2] of [[p.carousel.x, p.carousel.z, 2.6, 0.75], [p.chairs.x, p.chairs.z, 2.2, 0.5], [p.wheel.x, p.wheel.z + 0.3, 2.8, 0.55], [p.ship.x, p.ship.z, 2, 0.45], [0, p.hd - 0.7, 2.2, 0.6], [p.kiosk.x, p.kiosk.z, 1.3, 0.5], [p.coaster.x0 + 1.5, p.coaster.z1 + 0.3, 2.2, 0.5], ...p.lamps.map(([a, b]) => [a, b, 1.5, 0.5])]) v.light(x + lx, z + lz, size, power2);
    if (!near) return;
    f.ways.forEach((w, k) => this.stroll(w, k ? 11 : 18, 3000 + k * 40, time, x, z, v));
    p.tents.forEach((q, i) => this.vendor(q, x, z, 3200 + i * 4, time, v, 0.35, 0.12, 1.95));
  }
  private gather(f: NonNullable<Fun["square"]>, time: number, v: FunView) {
    const { plan: p, x, z } = f;
    if (v.away(x, z) > v.range * 1.5 + 60 || !v.seen(x, z, 6)) return;
    if (v.night > 0.03 && f.winter) { v.light(x + p.tree.x, z + p.tree.z, 4.6, 0.85); v.light(x + p.rink.x, z + p.rink.z, 3.8, 0.75); v.light(x, z + p.hd - 0.6, 2.4, 0.6); for (const s of p.stalls) v.light(x + s.x - Math.sign(s.x) * 0.2, z + s.z, 1, 0.45); }
    if (v.away(x, z) > v.range * 1.5 + 6) return;
    f.ways.forEach((w, k) => this.stroll(w, k ? 12 : 20, 3300 + k * 40, time, x, z, v));
    if (!f.winter) return;
    for (let i = 0; i < 15; i++) {
      // Skaters all go round the same way, some of them faster
      const lane = 0.42 + 0.5 * hash01(i, 311), b = -(time * (0.36 + 0.3 * hash01(i, 312))) / lane / 1.5 + i * 1.7, wob = 0.04 * Math.sin(time * 1.4 + i), sx = Math.cos(b) * p.rink.rx * (lane + wob), sz = Math.sin(b) * p.rink.rz * (lane + wob), dx = Math.sin(b) * p.rink.rx, dz = -Math.cos(b) * p.rink.rz, n = Math.hypot(dx, dz);
      v.walk({ x: x + p.rink.x + sx, y: 0.031, z: z + p.rink.z + sz, dx: dx / n, dz: dz / n, id: 3400 + i, phase: time * 2.6 + i, moving: 1.15, child: hash01(i, 313) < 0.4, skates: true });
    }
    p.stalls.forEach((q, i) => this.vendor(q, x, z, 3500 + i * 4, time, v, 0.25, 0.14, 2.1));
  }
  /** People on a closed way, half of them walk against the others. */
  private stroll(way: [number, number][], n: number, first: number, time: number, x: number, z: number, v: FunView) {
    for (let i = 0; i < n; i++) {
      const id = first + i, back = i % 2 ? -1 : 1, s = i * 0.83 + hash01(id, 314) + back * time * (0.09 + 0.05 * hash01(id, 315)), a = wayAt(way, s), b = wayAt(way, s + 0.14 * back), o = wayAt(way, s - 0.05 * back), dx = b.x - o.x, dz = b.z - o.z, l = Math.hypot(dx, dz) || 1, side = 0.04 + 0.05 * hash01(id, 316);
      v.walk({ x: x + a.x - (dz / l) * side, y: 0.026, z: z + a.z + (dx / l) * side, dx: dx / l, dz: dz / l, id, phase: s * 44, moving: 1, child: hash01(id, 317) < 0.3 });
    }
  }
  /** Behind a counter, and sometimes guests in front of it. */
  private vendor(q: { x: number; z: number; turn: number }, x: number, z: number, id: number, time: number, v: FunView, back: number, floor: number, front: number) {
    const sin = Math.sin(q.turn), cos = Math.cos(q.turn), put = (side: number, ahead: number, look: 1 | -1, k: number, y: number, child = false) => v.walk({ x: x + q.x + (sin * ahead + cos * side) * M, y: 0.014 + y * M, z: z + q.z + (cos * ahead - sin * side) * M, dx: sin * look, dz: cos * look, id: id + k, phase: 0, moving: 0, child });
    put(0.4 * Math.sin(time * 0.3 + id), -back, 1, 0, floor);
    for (const k of [1, 2]) if (hash01(id, k, Math.floor(time / 25 + hash01(id, 318)), 319) < 0.45) put(k * 1.1 - 1.7, front + 0.2, -1, k, 0.1, k === 2);
  }
  private clear() { for (const b of this.meshes) { this.group.remove(b.mesh); b.dispose(); } for (const g of this.own) g.dispose(); this.meshes = []; this.own = []; this.tree = []; this.small = []; this.fair = this.square = null; }
  dispose() { this.clear(); this.material.dispose(); }
}
const WHITE = new THREE.Color(1, 1, 1), ONE = new THREE.Vector3(M, M, M), m1 = new THREE.Matrix4(), m2 = new THREE.Matrix4(), m3 = new THREE.Matrix4(), m4 = new THREE.Matrix4(), e = new THREE.Vector3();
