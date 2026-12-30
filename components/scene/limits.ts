import { MARGIN } from "@/sim/land";
import { D, W, type Layout } from "@/sim/layout";
import { heightAt } from "./nature/land";

/**
 * The camera stays inside a bowl that lies over all hills around the city. Its wall is convex, so one straight line
 * from a point in the city meets it once: turning the camera along the wall is smooth and no hill can stand between them.
 */
const SLOPE = 0.95, BEND = 12;
interface Point { x: number; y: number; z: number }
const outside = (x: number, z: number) => Math.hypot(Math.max(0, Math.abs(x) - W / 2), Math.max(0, Math.abs(z) - D / 2));
export function wallAt(x: number, z: number) {
  const u = Math.max(0, outside(x, z) - MARGIN);
  return u < BEND ? (SLOPE * u * u) / (2 * BEND) : SLOPE * (u - BEND / 2);
}
/** How far the camera can go from the target in a direction of length one. */
export function reach(target: Point, dir: Point, most: number) {
  const free = (t: number) => target.y + dir.y * t >= wallAt(target.x + dir.x * t, target.z + dir.z * t);
  if (free(most)) return most;
  let lo = 0, hi = most;
  for (let i = 0; i < 18; i++) { const mid = (lo + hi) / 2; if (free(mid)) lo = mid; else hi = mid; }
  return lo;
}
/** The nearest point that the camera may look at: the city and the plots around it. */
export function hold(x: number, z: number): [number, number] {
  const cx = Math.max(-W / 2, Math.min(W / 2, x)), cz = Math.max(-D / 2, Math.min(D / 2, z)), far = Math.hypot(x - cx, z - cz), k = far > MARGIN ? MARGIN / far : 1;
  return [cx + (x - cx) * k, cz + (z - cz) * k];
}
/** The lowest height of the camera over the dunes beside the city. The mesh is coarser than the formula, so the neighbours count too. */
export function floorAt(layout: Layout, x: number, z: number, gap: number) {
  if (!outside(x, z)) return -Infinity;
  return Math.max(...[[0, 0], [1.3, 0], [-1.3, 0], [0, 1.3], [0, -1.3]].map(([a, b]) => heightAt(layout, x + a, z + b))) + gap;
}
