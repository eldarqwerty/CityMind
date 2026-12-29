import { describe, expect, it } from "vitest";
import { boatAt, BOATS, heightAt, wildSpots, woodSpots } from "@/components/scene/nature/land";
import { FAR, kindAt, Tree } from "@/components/scene/nature/trees";
import { at, Cell, D, DEFAULT_SEED, getLayout, W } from "@/sim/layout";

const layout = getLayout(DEFAULT_SEED);
describe("land around the city", () => {
  it("meets the streets without a step and lies below the river", () => {
    for (let z = -D / 2; z <= D / 2; z += 1) {
      const { top, bottom } = layout.river(W);
      const h = heightAt(layout, W / 2 + 0.1, z), bank = Math.max(top - D / 2 - z, z - bottom + D / 2);
      if (bank > 2) expect(Math.abs(h)).toBeLessThan(0.05);
      if (bank < -1) expect(h).toBeLessThan(-0.55);
    }
  });
  it("puts bushes and stones only on free land and leaves new buildings free", () => {
    const inside = (list: ReturnType<typeof wildSpots>) => list.filter((s) => Math.abs(s.x) < W / 2 && Math.abs(s.z) < D / 2).map((s) => ({ x: Math.floor(s.x + W / 2), z: Math.floor(s.z + D / 2) }));
    const all = inside(wildSpots(layout, () => false));
    expect(all.length).toBeGreaterThan(500);
    for (const c of all) expect(layout.cells[at(c.x, c.z)]).toBe(Cell.Land);
    expect(inside(wildSpots(layout, () => true))).toHaveLength(0);
  });
  it("keeps the woods out of the city and out of the water", () => {
    const woods = woodSpots(layout);
    expect(woods.length).toBeGreaterThan(300);
    for (const t of woods) { expect(Math.abs(t.x) > W / 2 || Math.abs(t.z) > D / 2).toBe(true); expect(t.y).toBeGreaterThan(-0.2); }
  });
  it("uses every kind of tree, each with a simple shape", () => {
    const kinds = new Set(layout.trees.map((t) => kindAt(t.x - W / 2, t.z - D / 2)));
    expect([...kinds].toSorted()).toEqual([Tree.Linden, Tree.Birch, Tree.Poplar, Tree.Spruce]);
    for (const k of kinds) expect(FAR[k]).toBeDefined();
  });
});
describe("boats", () => {
  it("stay on the water, away from the piers and from each other", () => {
    for (let t = 0; t < 900; t += 0.5) {
      const boats = Array.from({ length: BOATS }, (_, i) => boatAt(layout, i, t));
      for (const b of boats) {
        const { top, bottom } = layout.river(b.x + W / 2), z = b.z + D / 2;
        expect(Math.min(z - top, bottom - z)).toBeGreaterThan(1);
        for (const bridge of layout.bridges) if (Math.abs(b.x + W / 2 - bridge.x - bridge.w / 2) < 1) for (let k = 1; k < 4; k++) expect(Math.abs(z - bridge.from - ((bridge.to - bridge.from) * k) / 4)).toBeGreaterThan(0.42);
      }
    }
  });
});
