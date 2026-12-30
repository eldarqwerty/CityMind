import { describe, expect, it } from "vitest";
import { floorAt, hold, over, wallAt } from "@/components/scene/limits";
import { heightAt } from "@/components/scene/nature/land";
import { plotsOf } from "@/sim/land";
import { D, getLayout, W } from "@/sim/layout";

const ray = (azimuth: number, polar: number) => ({ x: Math.sin(polar) * Math.sin(azimuth), y: Math.cos(polar), z: Math.sin(polar) * Math.cos(azimuth) });
const targets = [[0, 0], [1, -5], [W / 2, D / 2], [-W / 2 - 11, 10], [30, D / 2 + 11]].map(([x, z]) => ({ x, y: 0, z }));
describe("limits of the camera", () => {
  it("keep every hill away from the camera and from its view of the city", () => {
    for (const seed of [2041, 7, 1234]) {
      const layout = getLayout(seed);
      for (const target of targets) for (let a = 0; a < 6.28; a += 0.12) for (const polar of [0.6, 1, 1.25, 1.47]) for (const far of [60, 105, 150]) {
        const dir = ray(a, polar), eye = { x: target.x + dir.x * far, y: target.y + dir.y * far, z: target.z + dir.z * far }, y = over(layout, eye, 0.2);
        // Neither the camera nor anything between it and the city. Small dunes next to the plots do not count.
        for (let t = 1; t > 0; t -= 0.02) {
          const ground = heightAt(layout, target.x + (eye.x - target.x) * t, target.z + (eye.z - target.z) * t);
          if (ground > 2) expect(target.y + (y - target.y) * t).toBeGreaterThan(ground);
        }
      }
    }
  });
  it("lift the camera without steps and never pull it down", () => {
    const layout = getLayout(2041);
    for (const target of targets) for (const polar of [1, 1.25, 1.47]) for (let a = 0; a < 6.28; a += 0.1) {
      let last = NaN;
      for (let far = 1; far <= 150; far += 0.5) {
        const dir = ray(a, polar), eye = { x: target.x + dir.x * far, y: target.y + dir.y * far, z: target.z + dir.z * far }, y = over(layout, eye, 0.2);
        expect(y).toBeGreaterThanOrEqual(eye.y);
        if (Math.abs(y - last) > 1) throw new Error(`step at ${a}, ${far}`);
        last = y;
      }
    }
  });
  it("leave the usual views and every plot as they are", () => {
    const layout = getLayout(2041), free = (t: { x: number; y: number; z: number }, a: number, polar: number, far: number) => { const d = ray(a, polar), eye = { x: t.x + d.x * far, y: t.y + d.y * far, z: t.z + d.z * far }; expect(over(layout, eye, 0.2)).toBe(eye.y); };
    free({ x: 1, y: 0, z: -5 }, -0.62, 1.02, 111); free({ x: 0, y: 0, z: 0 }, 0, 0.02, 150);
    for (const p of plotsOf(2041)) {
      const x = p.x + p.w / 2 - W / 2, z = p.z + p.d / 2 - D / 2;
      expect(hold(x, z)).toEqual([x, z]); expect(wallAt(x, z)).toBe(0);
      for (let a = 0; a < 6.28; a += 0.2) free({ x, y: 0, z }, a, 0.92, 34);
    }
  });
  it("keep the camera over the dunes and do not lift it over the streets", () => {
    const layout = getLayout(2041);
    expect(floorAt(layout, 0, 0, 0.2)).toBe(-Infinity);
    for (let x = -60; x < 60; x += 1.7) expect(floorAt(layout, x, D / 2 + 9, 0.2)).toBeGreaterThan(heightAt(layout, x, D / 2 + 9));
    const [x, z] = hold(500, 500); expect(Math.hypot(x - W / 2, z - D / 2)).toBeCloseTo(11);
  });
});
