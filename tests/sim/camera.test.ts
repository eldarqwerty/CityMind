import { describe, expect, it } from "vitest";
import { floorAt, hold, reach, wallAt } from "@/components/scene/limits";
import { heightAt } from "@/components/scene/nature/land";
import { plotsOf } from "@/sim/land";
import { D, getLayout, W } from "@/sim/layout";

const ray = (azimuth: number, polar: number) => ({ x: Math.sin(polar) * Math.sin(azimuth), y: Math.cos(polar), z: Math.sin(polar) * Math.cos(azimuth) });
const targets = [[0, 0], [1, -5], [W / 2, D / 2], [-W / 2 - 11, 10], [30, D / 2 + 11]].map(([x, z]) => ({ x, y: 0, z }));
describe("limits of the camera", () => {
  it("never let it into a hill, whatever it looks at", () => {
    for (const seed of [2041, 7, 1234]) {
      const layout = getLayout(seed);
      for (const target of targets) for (let a = 0; a < 6.28; a += 0.12) for (const polar of [0.6, 1, 1.25, 1.47]) {
        const dir = ray(a, polar), far = reach(target, dir, 150);
        // Neither the camera nor anything between it and the city. Small dunes next to the plots are left to floorAt.
        for (let t = far; t > 0; t -= 2.5) {
          const x = target.x + dir.x * t, z = target.z + dir.z * t, ground = heightAt(layout, x, z);
          if (ground > 2) expect(target.y + dir.y * t).toBeGreaterThan(ground);
        }
      }
    }
  });
  it("move the camera along the wall without jumps: a smaller turn is a smaller move", () => {
    for (const target of targets) for (let a = 0; a < 6.28; a += 0.0004) if (Math.abs(reach(target, ray(a, 1.4), 150) - reach(target, ray(a + 0.0004, 1.4), 150)) > 0.5) throw new Error(`jump at ${a}`);
  });
  it("leave the usual views and every plot free", () => {
    expect(reach({ x: 1, y: 0, z: -5 }, ray(-0.62, 1.02), 150)).toBeGreaterThan(111);
    expect(reach({ x: 0, y: 0, z: 0 }, ray(0, 0.02), 150)).toBe(150);
    for (const p of plotsOf(2041)) {
      const x = p.x + p.w / 2 - W / 2, z = p.z + p.d / 2 - D / 2;
      expect(hold(x, z)).toEqual([x, z]); expect(wallAt(x, z)).toBe(0);
      for (let a = 0; a < 6.28; a += 0.2) expect(reach({ x, y: 0, z }, ray(a, 0.92), 150)).toBeGreaterThanOrEqual(34);
    }
  });
  it("keep the camera over the dunes and do not lift it over the streets", () => {
    const layout = getLayout(2041);
    expect(floorAt(layout, 0, 0, 0.2)).toBe(-Infinity);
    for (let x = -60; x < 60; x += 1.7) expect(floorAt(layout, x, D / 2 + 9, 0.2)).toBeGreaterThan(heightAt(layout, x, D / 2 + 9));
    const [x, z] = hold(500, 500); expect(Math.hypot(x - W / 2, z - D / 2)).toBeCloseTo(11);
  });
});
