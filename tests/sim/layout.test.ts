import { expect, test } from "vitest";
import { at, Cell, D, DEFAULT_SEED, DISTRICT_IDS, getLayout, inside, W } from "@/sim/layout";
import { CATALOG } from "@/sim/catalog";

const seeds = [DEFAULT_SEED, 1, 7, 42, 99, 123, 500, 777, 1001, 31337, ...Array.from({ length: 40 }, (_, i) => i * 7919)];

test("the same seed gives the same city, another seed gives a different one", async () => {
  const a = getLayout(DEFAULT_SEED);
  for (let i = 0; i < 12; i++) getLayout(5000 + i); // evicts the cache
  const b = getLayout(DEFAULT_SEED);
  expect(b).not.toBe(a);
  expect(b.buildings).toEqual(a.buildings);
  expect(b.cells).toEqual(a.cells);
  expect(getLayout(1).buildings).not.toEqual(a.buildings);
});

test("buildings never overlap each other, roads or water and always reach a street", () => {
  for (const seed of seeds) {
    const { buildings, cells, districts } = getLayout(seed);
    expect(new Set(buildings.map((b) => b.id)).size).toBe(buildings.length);
    expect(buildings.length).toBeGreaterThan(180);
    const taken = new Set<number>();
    for (const b of buildings) {
      let access = false;
      for (let z = b.z; z < b.z + b.d; z++)
        for (let x = b.x; x < b.x + b.w; x++) {
          expect(inside(x, z)).toBe(true);
          expect(cells[at(x, z)]).toBe(Cell.Land);
          expect(taken.has(at(x, z))).toBe(false);
          taken.add(at(x, z));
          for (const [i, j] of [[x + 1, z], [x - 1, z], [x, z + 1], [x, z - 1]])
            if (inside(i, j) && cells[at(i, j)] === Cell.Road) access = true;
        }
      expect(access).toBe(true);
      expect(b.w).toBe(CATALOG[b.kind].size[0]);
    }
    expect(districts).toHaveLength(DISTRICT_IDS.length);
    for (const d of districts) expect(d.area).toBeGreaterThan(200);
  }
});

test("the street network is connected and crosses the river by bridges", () => {
  for (const seed of seeds) {
    const { cells, bridges } = getLayout(seed);
    const road = (i: number) => cells[i] === Cell.Road || cells[i] === Cell.Bridge;
    const all = Array.from({ length: W * D }, (_, i) => i).filter(road);
    const seen = new Set([all[0]]);
    for (const c of seen) {
      const x = c % W, z = (c - x) / W;
      for (const [i, j] of [[x + 1, z], [x - 1, z], [x, z + 1], [x, z - 1]])
        if (inside(i, j) && road(at(i, j))) seen.add(at(i, j));
    }
    expect(seen.size).toBe(all.length);
    expect(bridges.length).toBeGreaterThanOrEqual(3);
    expect(cells.some((c) => c === Cell.Bridge)).toBe(true);
  }
});
