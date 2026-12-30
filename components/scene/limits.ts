import { MARGIN } from "@/sim/land";
import { D, W, type Layout } from "@/sim/layout";
import { heightAt } from "./nature/land";

/**
 * A bowl lies over all hills around the city and the camera stays above it. The bowl is convex, so nothing can stand
 * between the camera and the city, and it has no steps, so the camera rises over it smoothly.
 */
const SLOPE = 0.95, BEND = 12;
interface Point { x: number; y: number; z: number }
const outside = (x: number, z: number) => Math.hypot(Math.max(0, Math.abs(x) - W / 2), Math.max(0, Math.abs(z) - D / 2));
export function wallAt(x: number, z: number) {
  const u = Math.max(0, outside(x, z) - MARGIN);
  return u < BEND ? (SLOPE * u * u) / (2 * BEND) : SLOPE * (u - BEND / 2);
}
/** Height of the camera at its place: it is never pushed towards the city, it only rises as far as the hills ask for. */
export const over = (layout: Layout, p: Point, gap: number) => Math.max(p.y, wallAt(p.x, p.z), floorAt(layout, p.x, p.z, gap));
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
