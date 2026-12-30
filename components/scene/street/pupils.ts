import { D, W } from "@/sim/layout";
import { hash01 } from "@/sim/rng";
import type { Person } from "../fun/Fun";
import { SCHOOL } from "../play";

export interface Yard { x: number; z: number; w: number; d: number; rot: number; seed: number }
const STREAM = 12, ROUND = 34, PACE = 0.13;
/** Place and direction in the frame of a building to the scene. */
function world(b: Yard, x: number, z: number, dx: number, dz: number) {
  const a = (b.rot * Math.PI) / 2, cos = Math.cos(a), sin = Math.sin(a), l = Math.hypot(dx, dz) || 1;
  return { x: b.x + b.w / 2 - W / 2 + x * cos + z * sin, z: b.z + b.d / 2 - D / 2 - x * sin + z * cos, dx: (dx * cos + dz * sin) / l, dz: (dz * cos - dx * sin) / l };
}
/** Somebody who runs to and fro without a pattern that one can see. */
function runner(b: Yard, id: number, cx: number, cz: number, rx: number, rz: number, y: number, time: number, put: (p: Person) => void) {
  const a = hash01(id, 501) * 6.28, u = time * (0.36 + 0.22 * hash01(id, 502)), at = (t: number): [number, number] => [cx + rx * Math.sin(t + a), cz + rz * Math.sin(1.37 * t + a * 1.7)], [x, z] = at(u), [nx, nz] = at(u + 0.03);
  put({ ...world(b, x, z, nx - x, nz - z), y, id, phase: time * 9 + a, moving: Math.min(1.3, Math.hypot(nx - x, nz - z) * 60), child: true });
}
/** Children come along the pavement, through the gate and into the school. Some leave, others play in the yard. Everything follows from the time. */
export function pupilsOf(b: Yard, time: number, put: (p: Person) => void) {
  const [gx, gz] = SCHOOL.gate, [, dz] = SCHOOL.door;
  for (let i = 0; i < STREAM; i++) {
    const id = 4000 + (b.seed % 97) * 40 + i, u = (time + (i + 0.6 * hash01(id, 503)) * (ROUND / STREAM)) % ROUND, side = hash01(id, 504) < 0.5 ? -1 : 1, off = 0.05 * (hash01(id, 505) * 2 - 1), leaves = i % 4 === 3, from = side < 0 ? 0.95 : 1.7;
    const way: [number, number][] = [[gx + side * from, 1.57], [gx + off, 1.57], [gx + off, gz - 0.1], [gx + off * 1.6, dz]];
    if (leaves) way.reverse();
    let left = u * PACE, k = 0, l = 0;
    for (; k < 3; k++) { l = Math.hypot(way[k + 1][0] - way[k][0], way[k + 1][1] - way[k][1]); if (left <= l) break; left -= l; }
    if (k === 3) continue;
    const [ax, az] = way[k], [bx, bz] = way[k + 1], x = ax + ((bx - ax) * left) / l, z = az + ((bz - az) * left) / l, p = world(b, x, z, bx - ax, bz - az), y = z > 1.5 ? 0 : z > 0.1 ? 0.024 : z > -0.08 ? 0.034 : SCHOOL.floor;
    put({ ...p, y, id, phase: u * 6.2 + i, moving: 1, child: true });
    // Small ones are brought to the gate by somebody
    if (!leaves && i % 5 === 0 && k < 2) put({ ...world(b, x + (k ? 0.1 : -side * 0.02), z + (k ? 0 : -0.06), bx - ax, bz - az), y, id: id + 20, phase: u * 5 + i, moving: 1 });
  }
  const id = 4000 + (b.seed % 97) * 40;
  put({ ...world(b, gx + 0.26, 1.3, -1, 0.6), y: 0.016, id: id + 30, phase: 0, moving: 0 });
  for (let i = 0; i < 6; i++) runner(b, id + 31 + i, 0.75, 0.62, 0.36, 0.46, 0.032, time, put);
  for (let i = 0; i < 2; i++) runner(b, id + 37 + i, -0.84, 0.74, 0.07, 0.12, 0.024, time, put);
}
/** Visitors of a playground walk along its paths. */
export function playersOf(b: Yard, time: number, put: (p: Person) => void) {
  const id = 9000 + (b.seed % 991) * 8;
  for (let i = 0; i < 2; i++) runner(b, id + i, -0.2, 0.45, 0.06, 0.85, 0.024, time, put);
  for (let i = 2; i < 4; i++) runner(b, id + i, 0.3, -0.55, 0.95, 0.05, 0.024, time, put);
  put({ ...world(b, 0.08, 0.35, 1, 0.1), y: 0.016, id: id + 5, phase: 0, moving: 0 });
}
