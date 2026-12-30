import * as THREE from "three";
import type { Rect } from "@/sim/layout";

/** Where the rides of the fun fair and the things of the main square stand. Units of the scene, the middle of the block is 0, the entrance looks along +z. */
export interface Spot2 { x: number; z: number; turn: number }
export function fairPlan({ w, d }: Pick<Rect, "w" | "d">) {
  const hw = w / 2, hd = d / 2, wide = Math.min(4.2, w - 3.3), deep = Math.min(2.9, d - 3.7);
  return {
    hw, hd,
    gate: { x: 0, z: hd - 0.32, turn: 0 },
    wheel: { x: -hw + 1.42, z: -hd + 0.95, turn: 0 },
    coaster: { x0: hw - 0.42 - wide, x1: hw - 0.42, z0: -hd + 0.42, z1: -hd + 0.42 + deep },
    carousel: { x: 0, z: 0.55 + (d > 7 ? 0.35 : 0), turn: 0 },
    ship: { x: -hw + 1.0, z: 0.35, turn: 0 },
    chairs: { x: hw - 1.02, z: hd - 2.0, turn: 0 },
    tents: [[-0.95, hd - 0.95, Math.PI / 2], [0.95 + (w > 7 ? 0.05 : -0.05), hd - 0.75, -Math.PI / 2], [-hw + 0.5, hd - 1.9, Math.PI / 2], [-hw + 0.5, hd - 1.25, Math.PI / 2], [-hw + 2.5, -hd + 1.0, 0]].map(([x, z, turn]) => ({ x, z, turn })),
    lamps: [[-0.56, hd - 0.75], [0.56, hd - 0.75], [-0.56, hd - 2.0], [0.56, hd - 2.0], [-hw + 1.9, -0.25], [-hw + 0.3, -0.35], [hw - 0.3, 0.2], [-hw + 2.4, hd - 0.4]],
    kiosk: { x: -hw + 1.35, z: hd - 0.72, turn: 0 },
  };
}
export function squarePlan({ w, d }: Pick<Rect, "w" | "d">) {
  const hw = w / 2, hd = d / 2, tree = -hd + 1.55, from = tree + 1.35, to = hd - 0.95, rinkD = Math.min(1.75, to - from), n = Math.max(2, Math.floor((d - 2.2) / 0.62));
  return {
    hw, hd,
    tree: { x: 0, z: tree, turn: 0 },
    arch: { x: 0, z: hd - 0.4, turn: 0 },
    rink: { x: 0, z: (from + to) / 2 + 0.06, rx: Math.min(1.75, hw - 1.35), rz: rinkD / 2 },
    stalls: [-1, 1].flatMap((s) => Array.from({ length: n }, (_, i) => ({ x: s * (hw - 0.42), z: -hd + 1.1 + i * 0.62, turn: s > 0 ? -Math.PI / 2 : Math.PI / 2 }))),
    snowmen: [{ x: -0.95, z: tree + 0.98, turn: 0.3 }, { x: 0.95, z: tree + 0.98, turn: -0.3 }, { x: -hw + 0.9, z: hd - 0.5, turn: 0.2 }],
    deer: [{ x: -1.5, z: tree - 0.55, turn: 0.9 }, { x: -1.75, z: tree - 0.25, turn: 0.7 }, { x: 1.5, z: tree - 0.55, turn: -0.9 }, { x: hw - 0.95, z: hd - 0.5, turn: -0.4 }],
  };
}

/* ---------- Track of the roller coaster ---------- */
export interface Track { points: THREE.Vector3[]; ups: THREE.Vector3[]; along: Float32Array; length: number; loop: [number, number]; station: number; lift: [number, number]; top: number; times: Float32Array; period: number }
const G = 0.86, PAUSE = 9, STEP = 0.03;
/** Station, chain lift along the right side, drop with a loop at the back, a hill on the left, a dip and a turn in the middle. */
export function trackOf(c: ReturnType<typeof fairPlan>["coaster"]): Track {
  const { x0, x1, z0, z1 } = c, w = x1 - x0, d = z1 - z0, high = 1.75, r = 0.3, lx = x0 + w * 0.5;
  const curve = new THREE.CatmullRomCurve3(([
    [x0 + 0.5, 0.17, z1], [x0 + w * 0.5, 0.17, z1], [x1 - 0.45, 0.17, z1], [x1 - 0.06, 0.24, z1 - 0.36], [x1, 0.62, z1 - d * 0.36], [x1, 1.2, z0 + d * 0.36], [x1 - 0.04, high - 0.12, z0 + 0.42], [x1 - 0.3, high, z0 + 0.06],
    [x1 - w * 0.2, high * 0.72, z0], [lx + 0.42, 0.24, z0], [lx, 0.13, z0], [lx - 0.45, 0.2, z0 + 0.11], [x0 + 0.36, 0.84, z0 + 0.13], [x0 + 0.02, 1.02, z0 + 0.46],
    [x0 + 0.02, 0.62, z0 + d * 0.5], [x0 + 0.3, 0.42, z0 + d * 0.5 + 0.34], [x0 + w * 0.42, 0.72, z0 + d * 0.5 + 0.3], [x1 - 0.72, 0.36, z0 + d * 0.5 + 0.28], [x1 - 0.42, 0.3, z0 + d * 0.5 + 0.02], [x1 - 0.7, 0.42, z0 + d * 0.5 - 0.26],
    [x0 + w * 0.45, 0.56, z0 + d * 0.5 - 0.2], [x0 + 0.62, 0.34, z0 + d * 0.5 + 0.05], [x0 + 0.34, 0.24, z1 - 0.32], [x0 + 0.3, 0.18, z1 - 0.1],
  ] as [number, number, number][]).map((p) => new THREE.Vector3(...p)), true, "centripetal");
  const base = curve.getSpacedPoints(Math.round(curve.getLength() / STEP)).slice(0, -1);
  let at = 0;
  base.forEach((p, i) => { if (Math.hypot(p.x - lx, p.y - 0.13, p.z - z0) < Math.hypot(base[at].x - lx, base[at].y - 0.13, base[at].z - z0)) at = i; });
  // The loop is a circle that moves a little to the side, so the way out does not meet the way in
  const n = Math.round((Math.PI * 2 * r) / STEP), side = 0.11, low = base[at], ring = Array.from({ length: n }, (_, i) => { const u = (i + 1) / (n + 1), a = u * Math.PI * 2; return new THREE.Vector3(low.x - Math.sin(a) * r, low.y + r - Math.cos(a) * r, low.z + side * (u - 0.5 + 0.5)); });
  const rest = base.slice(at + 1).map((p, i) => { const k = Math.max(0, 1 - i * STEP / 0.42); return new THREE.Vector3(p.x, p.y, p.z + side * k * k * (3 - 2 * k)); });
  const points = [...base.slice(0, at + 1), ...ring, ...rest], N = points.length, along = new Float32Array(N + 1);
  for (let i = 0; i < N; i++) along[i + 1] = along[i] + points[i].distanceTo(points[(i + 1) % N]);
  const loop: [number, number] = [at + 1, at + n], centre = new THREE.Vector3(low.x, low.y + r, 0), top = Math.max(...base.map((p) => p.y));
  const a = new THREE.Vector3(), b = new THREE.Vector3();
  // Everywhere else the track leans into the curves
  const lean = points.map((p, i) => {
    if (i >= loop[0] && i <= loop[1]) return new THREE.Vector3(centre.x - p.x, centre.y - p.y, 0).normalize();
    const q = 5; a.copy(points[(i + q) % N]).sub(p); b.copy(p).sub(points[(i - q + N) % N]);
    if (Math.abs(i - at) < 24 || (i > loop[1] && i < loop[1] + 24)) return new THREE.Vector3(0, 1, 0);
    a.sub(b).multiplyScalar(1 / (q * STEP) ** 2); a.y = 0; a.clampLength(0, 2.6);
    return new THREE.Vector3(a.x * 0.32, 1, a.z * 0.32).normalize();
  });
  const ups = lean.map((u, i) => { if (i >= loop[0] && i <= loop[1]) return u; const sum = new THREE.Vector3(); for (let k = -6; k <= 6; k++) { const j = (i + k + N) % N; sum.add(j >= loop[0] && j <= loop[1] ? u : lean[j]); } return sum.normalize(); });
  const length = along[N], station = along[Math.max(1, base.findIndex((p) => p.x > x0 + w * 0.5))], peak = base.findIndex((p) => p.y === top), lift: [number, number] = [along[base.findIndex((p) => p.x > x1 - 0.5)], along[peak]];
  // Time at every point: slow on the chain, then only gravity, brakes before the station
  const times = new Float32Array(N + 1);
  for (let i = 0; i < N; i++) {
    const s = along[i], v = s < lift[1] ? (s < lift[0] ? 0.3 : 0.42) : Math.min(Math.sqrt(0.12 + 2 * G * Math.max(0, top - points[i].y) * (1 - 0.3 * (s - lift[1]) / (length - lift[1]))), 0.28 + 1.7 * (length - s));
    times[i + 1] = times[i] + (along[i + 1] - along[i]) / v;
  }
  return { points, ups, along, length, loop, station, lift, top, times, period: times[N] + PAUSE };
}
const find = (list: Float32Array, v: number) => { let lo = 0, hi = list.length - 1; while (hi - lo > 1) { const m = (lo + hi) >> 1; if (list[m] <= v) lo = m; else hi = m; } return lo; };
/** How far the train has come. It waits in the station. */
export function trainAt(t: Track, time: number) {
  const i0 = find(t.along, t.station), start = t.times[i0], u = time % t.period, drive = t.times[t.times.length - 1], now = u < PAUSE ? start : (start + u - PAUSE) % drive, i = find(t.times, now), k = (now - t.times[i]) / Math.max(1e-6, t.times[i + 1] - t.times[i]);
  return t.along[i] + (t.along[i + 1] - t.along[i]) * k;
}
const px = new THREE.Vector3(), py = new THREE.Vector3(), pz = new THREE.Vector3(), pp = new THREE.Vector3();
/** Place on the track as a matrix: z looks ahead, y is up for the passengers. */
export function frameAt(t: Track, s: number, out: THREE.Matrix4) {
  const v = ((s % t.length) + t.length) % t.length, i = find(t.along, v), N = t.points.length, j = (i + 1) % N, k = (v - t.along[i]) / (t.along[i + 1] - t.along[i]);
  pp.copy(t.points[i % N]).lerp(t.points[j], k);
  pz.copy(t.points[(i + 2) % N]).sub(t.points[(i - 1 + N) % N]).normalize(); py.copy(t.ups[i % N]).lerp(t.ups[j], k);
  px.crossVectors(py, pz).normalize(); py.crossVectors(pz, px);
  return out.makeBasis(px, py, pz).setPosition(pp);
}
/** Rails, ties and supports in one geometry. The colour code follows the models: u 1 takes the tint. */
export function trackGeometry(t: Track) {
  const pos: number[] = [], nor: number[] = [], col: number[] = [], uv: number[] = [], index: number[] = [], m = new THREE.Matrix4(), v = new THREE.Vector3(), N = t.points.length;
  const ringOf = (at: THREE.Matrix4, x: number, y: number, r: number, c: number[], tint: number) => { const from = pos.length / 3; for (let k = 0; k < 5; k++) { const a = (k / 5) * Math.PI * 2; v.set(x + Math.cos(a) * r, y + Math.sin(a) * r, 0).applyMatrix4(at); pos.push(v.x, v.y, v.z); v.set(Math.cos(a), Math.sin(a), 0).transformDirection(at); nor.push(v.x, v.y, v.z); col.push(...c, 1); uv.push(tint, 0); } return from; };
  for (const [x, y, r, tint] of [[-0.05, 0, 0.0085, 1], [0.05, 0, 0.0085, 1], [0, -0.042, 0.017, 1]]) {
    let last = -1, first = -1;
    for (let i = 0; i <= N; i += 2) { frameAt(t, t.along[Math.min(i, N)] % t.length, m); const now = ringOf(m, x, y, r, [0.9, 0.9, 0.9], tint); if (first < 0) first = now; if (last >= 0) for (let k = 0; k < 5; k++) index.push(last + k, last + ((k + 1) % 5), now + k, last + ((k + 1) % 5), now + ((k + 1) % 5), now + k); last = now; }
    for (let k = 0; k < 5; k++) index.push(last + k, last + ((k + 1) % 5), first + k, last + ((k + 1) % 5), first + ((k + 1) % 5), first + k);
  }
  const box = (at: THREE.Matrix4, sx: number, sy: number, sz: number, c: number[], tint = 0) => {
    const g = new THREE.BoxGeometry(sx, sy, sz).applyMatrix4(at), from = pos.length / 3, p = g.getAttribute("position"), q = g.getAttribute("normal");
    for (let i = 0; i < p.count; i++) { pos.push(p.getX(i), p.getY(i), p.getZ(i)); nor.push(q.getX(i), q.getY(i), q.getZ(i)); col.push(...c, 1); uv.push(tint, 0); }
    index.push(...[...g.index!.array].map((i) => i + from)); g.dispose();
  };
  const o = new THREE.Matrix4(), steel = [0.75, 0.77, 0.8];
  for (let s = 0; s < t.length - 0.03; s += 0.075) { frameAt(t, s, m); box(o.copy(m).multiply(new THREE.Matrix4().makeTranslation(0, -0.02, 0)), 0.1, 0.01, 0.012, steel); }
  // Posts under the track, not where another part of it runs below
  for (let i = 8; i < N; i += 13) {
    if (i >= t.loop[0] - 4 && i <= t.loop[1] + 4) continue;
    const p = t.points[i], y = p.y - 0.055;
    if (y < 0.1 || t.points.some((q) => q.y < p.y - 0.12 && Math.hypot(q.x - p.x, q.z - p.z) < 0.09)) continue;
    box(o.makeTranslation(p.x, y / 2, p.z), 0.026, y, 0.026, [0.86, 0.88, 0.9]); box(o.makeTranslation(p.x, 0.02, p.z), 0.085, 0.04, 0.085, [0.4, 0.4, 0.4]);
    if (y > 0.7) { const b = t.points[(i + 13) % N], f = new THREE.Vector3(p.x, y * 0.5, p.z), g = new THREE.Vector3(b.x, (b.y - 0.055) * 0.92, b.z); if (b.y > 0.6 && !(i + 13 >= t.loop[0] - 4 && i + 13 <= t.loop[1] + 4)) box(new THREE.Matrix4().lookAt(f, g, new THREE.Vector3(0, 1, 0)).setPosition(f.clone().lerp(g, 0.5)), 0.012, 0.012, f.distanceTo(g), [0.8, 0.82, 0.85]); }
  }
  for (const i of [Math.round((t.loop[0] * 3 + t.loop[1]) / 4), Math.round((t.loop[0] + t.loop[1] * 3) / 4)]) { const p = t.points[i], back = i < (t.loop[0] + t.loop[1]) / 2 ? -1 : 1, x = p.x + Math.sign(p.x - (t.points[t.loop[0]].x)) * 0.06; box(o.makeTranslation(x, 0.36, p.z), 0.03, 0.72, 0.03, [0.86, 0.88, 0.9]); box(o.makeTranslation((x + p.x) / 2, p.y, p.z), 0.09, 0.02, 0.02, [0.86, 0.88, 0.9]); void back; }
  const g = new THREE.BufferGeometry();
  for (const [name, list, size] of [["position", pos, 3], ["normal", nor, 3], ["color", col, 4], ["uv", uv, 2]] as const) g.setAttribute(name, new THREE.Float32BufferAttribute(list, size));
  g.setIndex(index);
  return g;
}

/* ---------- Ways of the visitors ---------- */
/** Closed way through points, a place on it at a distance. */
export function wayAt(points: [number, number][], s: number): { x: number; z: number; dx: number; dz: number } {
  const seg = points.map((p, i) => { const q = points[(i + 1) % points.length]; return Math.hypot(q[0] - p[0], q[1] - p[1]); }), all = seg.reduce((a, b) => a + b, 0);
  let left = ((s % all) + all) % all, i = 0;
  while (i < seg.length - 1 && left > seg[i]) left -= seg[i++];
  const p = points[i], q = points[(i + 1) % points.length], l = seg[i] || 1, k = left / l;
  return { x: p[0] + (q[0] - p[0]) * k, z: p[1] + (q[1] - p[1]) * k, dx: (q[0] - p[0]) / l, dz: (q[1] - p[1]) / l };
}
export function fairWays(r: Pick<Rect, "w" | "d">): [number, number][][] {
  const p = fairPlan(r), { carousel: c } = p, y = p.hd - 0.55;
  return [
    [[0.22, p.hd + 0.05], [0.24, y - 0.6], [0.66, c.z + 0.35], [0.7, c.z - 0.3], [0.2, c.z - 0.68], [-0.62, c.z - 0.5], [-0.72, c.z + 0.3], [-0.24, y - 0.6], [-0.22, p.hd + 0.05]],
    [[-0.3, y - 0.45], [-p.hw + 1.3, p.hd - 1.3], [-p.hw + 0.98, p.hd - 1.7], [-p.hw + 1.75, 0.95], [-p.hw + 1.85, -0.15], [-0.78, c.z - 0.75], [-0.75, c.z + 0.4]],
    [[-p.hw + 1.9, -0.3], [-p.hw + 0.4, -0.35], [-p.hw + 0.45, -p.hd + 1.75], [-p.hw + 2.3, -p.hd + 1.7], [-p.hw + 2.35, -0.2]],
  ];
}
export function squareWays(r: Pick<Rect, "w" | "d">): [number, number][][] {
  const p = squarePlan(r), x = p.hw - 0.82, { tree: t, rink: k } = p;
  return [
    [[0.2, p.hd + 0.05], [0.25, p.hd - 0.62], [x, k.z + k.rz], [x, t.z + 0.6], [0.9, t.z + 1.2], [-0.9, t.z + 1.2], [-x, t.z + 0.6], [-x, k.z + k.rz], [-0.25, p.hd - 0.62], [-0.2, p.hd + 0.05]],
    Array.from({ length: 14 }, (_, i): [number, number] => { const a = -(i / 14) * Math.PI * 2; return [Math.cos(a) * 0.88, t.z + Math.sin(a) * 0.86]; }),
  ];
}
