import { describe, expect, it } from "vitest";
import { banks, catchAt, crowAt, escortAt, FLOCK, gullAt, habitat, leapAt, Leaps, pigeonAt, SCHOOL, swimmerAt, WATER, type Bird } from "@/components/scene/street/wildlife";
import { buildNetwork } from "@/components/scene/street/network";
import { at, Cell, D, DEFAULT_SEED, getLayout, W } from "@/sim/layout";

const seeds = [DEFAULT_SEED, 7, 1234];
const lampsOf = (layout: ReturnType<typeof getLayout>) => buildNetwork(layout).links.map((l) => ({ x: l.x - l.dz * 1.1, z: l.z + l.dx * 1.1, dx: l.dz, dz: -l.dx }));
const cellAt = (layout: ReturnType<typeof getLayout>, x: number, z: number) => layout.cells[at(Math.floor(x + W / 2), Math.floor(z + D / 2))];

describe("animals", () => {
  it("live in every city, on dry and free ground", () => {
    for (const seed of seeds) {
      const layout = getLayout(seed), home = habitat(layout, () => false, lampsOf(layout));
      expect(home.flocks.length).toBeGreaterThan(5); expect(home.anglers.length).toBeGreaterThan(3); expect(home.quay.length).toBeGreaterThan(8);
      expect(home.crows.length).toBeGreaterThan(3); expect(home.circles.length).toBeGreaterThan(5);
      for (const s of [...home.anglers, ...home.quay]) {
        const [top, bottom] = banks(layout, s.x), dry = Math.max(top - s.z, s.z - bottom);
        expect(dry).toBeGreaterThan(0.01); expect(dry).toBeLessThan(0.2);
        // They look at the water
        expect(Math.max(top - s.z - s.dz * 0.4, s.z + s.dz * 0.4 - bottom)).toBeLessThan(0);
      }
      for (const c of home.crows) expect(cellAt(layout, c.to.x, c.to.z)).toBe(Cell.Park);
      for (const f of home.flocks) for (let i = 0; i < FLOCK; i++) for (let t = 0; t < 60; t += 1.7) {
        const p = pigeonAt(f, i, t), [top, bottom] = banks(layout, p.x);
        if (!p.air) expect(Math.max(top - p.z, p.z - bottom)).toBeGreaterThan(0);
      }
      // Nothing is left where the player builds
      const none = habitat(layout, () => true, lampsOf(layout));
      expect(none.flocks.length + none.anglers.length + none.quay.length + none.crows.length).toBe(0);
    }
  });
  it("fly without jumps and never under the ground or the water", () => {
    const layout = getLayout(DEFAULT_SEED), home = habitat(layout, () => false, lampsOf(layout));
    const check = (name: string, fly: (t: number) => Bird, low: number, fast: number) => {
      let was = fly(0);
      for (let t = 0.05; t < 130; t += 0.05) {
        const p = fly(t), step = Math.hypot(p.x - was.x, p.y - was.y, p.z - was.z) / 0.05;
        if (step > fast || p.y < low) throw new Error(`${name} at ${t.toFixed(2)}: speed ${step.toFixed(2)}, height ${p.y.toFixed(2)}`);
        was = p;
      }
    };
    for (const f of home.flocks) for (const i of [0, 4, 9]) check("pigeon", (t) => pigeonAt(f, i, t), 0, 3.2);
    for (const c of home.crows) check("crow", (t) => crowAt(c, t), 0, 3);
    for (const c of home.circles) check("gull", (t) => gullAt(c, t), WATER + 0.1, 2.6);
    // The ferry starts again at the other end of the river, there its gulls are not drawn
    for (let i = 0; i < 4; i++) for (let t = 0; t < 300; t += 0.5) { const p = escortAt(layout, i, t); if (p.air) expect(p.y).toBeGreaterThan(-0.05); }
  });
  it("swim between the banks", () => {
    for (const seed of seeds) {
      const layout = getLayout(seed);
      for (const s of habitat(layout, () => false, []).schools) for (let i = 0; i < SCHOOL; i++) for (let t = 0; t < 200; t += 3.1) {
        const p = swimmerAt(layout, s, i, t), [top, bottom] = banks(layout, p.x);
        expect(Math.min(p.z - top, bottom - p.z)).toBeGreaterThan(0.3);
      }
    }
  });
  it("jump out of the river, fall back into it and leave rings", () => {
    const layout = getLayout(DEFAULT_SEED), leaps = new Leaps(layout), [top, bottom] = banks(layout, 0);
    let seen = 0, highest = -1;
    for (let t = 0; t < 120; t += 1 / 30) {
      leaps.step(1 / 30, t, { x: 0, z: (top + bottom) / 2, radius: 12 });
      for (const l of leaps.list) { const p = leapAt(l), [a, b] = banks(layout, p.x); seen++; highest = Math.max(highest, p.y); expect(p.z > a && p.z < b).toBe(true); expect(p.y).toBeGreaterThan(WATER - 0.05); }
    }
    expect(seen).toBeGreaterThan(300); expect(highest).toBeGreaterThan(WATER + 0.12); expect(highest).toBeLessThan(0);
    expect(leaps.splashes.length).toBeLessThan(24);
    // Nobody sees the river, nothing jumps
    const away = new Leaps(layout);
    for (let t = 0; t < 30; t += 1 / 30) away.step(1 / 30, t, { x: 0, z: bottom + 30, radius: 9 });
    expect(away.list.length + away.splashes.length).toBe(0);
  });
  it("lets every angler catch something now and then", () => {
    for (let i = 0; i < 5; i++) { let some = 0; for (let t = 0; t < 200; t += 0.5) some += Number(catchAt(i, t) !== null); expect(some).toBeGreaterThan(15); expect(some).toBeLessThan(120); }
  });
});
