import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { CATALOG, isResource, RESOURCES, type Resource } from "@/sim/catalog";
import { CONFIG } from "@/sim/config";
import { advance, createCity, reduce } from "@/sim/engine";
import { DEPOSIT_OF, DEPOSIT_UNITS, DEPOSITS, groundAt, marketPrice, plotsOf, type Deposit } from "@/sim/land";
import { Cell, getLayout, inside } from "@/sim/layout";
import { checkBuild, checkRect, roadTest } from "@/sim/placement";
import { commandSchema, digest, migrate, parseState } from "@/sim/schema";
import { findSites } from "@/sim/sites";
import type { CityState, Command } from "@/sim/types";

const run = (s: CityState, c: Command) => { const r = reduce(s, c); if (!r.ok) throw new Error(r.error); return r.state; };
const rich = (seed = 2027) => ({ ...createCity(seed), cash: 1000 });
const plotWith = (seed: number, d: Deposit) => plotsOf(seed).find((p) => p.deposit === d)!;
const buy = (s: CityState, d: Deposit) => run(s, { type: "land", plot: plotWith(s.seed, d).id });
const extract = (s: CityState, kind: Resource) => { const q = findSites(s, kind, 1)[0]; return run(s, { type: "build", kind, x: q.x, z: q.z, rot: q.rot }); };

describe("plots", () => {
  it("lie outside the city, do not overlap and can always be connected", () => {
    for (let seed = 1; seed <= 60; seed++) {
      const list = plotsOf(seed), cells = new Set<string>();
      expect(new Set(list.map((p) => p.deposit)).size).toBe(DEPOSITS.length);
      for (const p of list) for (let z = p.z; z < p.z + p.d; z++) for (let x = p.x; x < p.x + p.w; x++) { expect(inside(x, z)).toBe(false); expect(cells.has(x + "," + z)).toBe(false); cells.add(x + "," + z); }
      let s: CityState = { ...createCity(seed), cash: 5000 };
      for (const p of list) s = run(s, { type: "land", plot: p.id });
      const roads = roadTest(s);
      for (const [i, p] of list.entries()) {
        const way = s.placed[i];
        expect(way.kind).toBe("road");
        expect(Math.max(way.w, way.d)).toBeLessThanOrEqual(24);
        // One end touches a street of the city, the other one lies in the plot
        const [dx, dz] = way.w > way.d ? [1, 0] : [0, 1];
        const a = roads(way.x - dx, way.z - dz), b = roads(way.x + way.w * dx + (1 - dx) * 0, way.z + way.d * dz);
        expect(a !== b, `seed ${seed} plot ${p.id}`).toBe(true);
      }
    }
  }, 30_000);
  it("cost their price once and open the ground", () => {
    const s = rich(), p = plotWith(s.seed, "oil");
    expect(groundAt(s, p.x, p.z)).toBe("notOwned");
    expect(checkBuild(s, "oilwell", p.x, p.z, 0).errors).toContain("notOwned");
    const t = run(s, { type: "land", plot: p.id });
    expect(t.cash).toBe(1000 - p.price);
    expect(groundAt(t, p.x, p.z)).toBe(Cell.Land);
    expect(t.decisions[0]).toMatchObject({ type: "land", key: "oil", cost: p.price });
    expect(reduce(t, { type: "land", plot: p.id })).toEqual({ ok: false, error: "alreadyActive" });
    expect(reduce({ ...s, cash: 3 }, { type: "land", plot: p.id })).toEqual({ ok: false, error: "funds" });
    expect(reduce(s, { type: "land", plot: 99 })).toEqual({ ok: false, error: "unknown" });
    expect(reduce(s, { type: "build", kind: "house", x: -40, z: 5, rot: 0 })).toEqual({ ok: false, error: "bounds" });
  });
  it("finds another way when the middle is built up", () => {
    let s = rich();
    const p = plotWith(s.seed, "stone"), way = run(s, { type: "land", plot: p.id }).placed[0], end = way.w > way.d ? { x: p.side === "west" ? 0 : 95, z: way.z } : { x: way.x, z: p.side === "north" ? 0 : 87 };
    // A road stub at the edge of the city is used, a building is avoided
    s = { ...s, placed: [{ id: "u1", kind: "house", x: end.x, z: end.z, w: 1, d: 1, rot: 0, district: 0, startedAt: 0, height: 1, variant: 0, seed: 0 }], nextId: 2 };
    const other = run(s, { type: "land", plot: p.id }).placed[1];
    expect([other.x, other.z]).not.toEqual([way.x, way.z]);
  });
  it("carry any building, but extraction needs its deposit", () => {
    const s = buy(rich(), "stone");
    for (const kind of RESOURCES) expect(findSites(s, kind).length > 0, kind).toBe(kind === "quarry");
    const p = plotWith(s.seed, "stone"), way = s.placed[0], spot = way.w > way.d ? { x: way.x + 3, z: way.z + 1 } : { x: way.x + 1, z: p.side === "north" ? p.z + 4 : p.z + 1 };
    expect(checkBuild(s, "factory", spot.x, spot.z, 0).errors).toEqual([]);
    expect(checkBuild(s, "mine", spot.x, spot.z, 0).errors).toEqual(["deposit"]);
    expect(checkRect(s, { ...spot, w: 1, d: 1 }, 1, "road").errors).toEqual([]);
    expect(findSites(rich(), "quarry")).toEqual([]);
  });
});

describe("extraction", () => {
  it("earns money at the price of the month", () => {
    const s = extract(buy(rich(), "oil"), "oilwell"), late = advance(s, 24, CONFIG, false);
    expect(advance(s, 9, CONFIG, false).ledger.resources).toBe(0);
    expect(late.ledger.resources).toBeGreaterThan(0.5);
    expect(late.ledger.resources / (CATALOG.oilwell.income * marketPrice(s.seed, "oil", 24, CONFIG.resources.swing))).toBeCloseTo(late.macro.productivity, 1);
    const prices = Array.from({ length: 240 }, (_, m) => marketPrice(s.seed, "oil", m, CONFIG.resources.swing));
    expect(Math.min(...prices)).toBeGreaterThan(0.6);
    expect(Math.max(...prices)).toBeLessThan(1.4);
    expect(Math.max(...prices) - Math.min(...prices)).toBeGreaterThan(0.35);
  });
  it("shares one deposit between its sites", () => {
    let s = buy(rich(), "soil");
    const income = [] as number[];
    for (let i = 0; i < 4; i++) { s = extract(s, "farm"); income.push(advance(s, 20, CONFIG, false).ledger.resources); }
    expect(s.placed.filter((p) => isResource(p.kind))).toHaveLength(4);
    expect(income[2] / income[0]).toBeCloseTo(DEPOSIT_UNITS, 1);
    expect(income[3] / income[2]).toBeCloseTo(1, 2);
  });
  it("makes the air of the nearest district worse, farming does not", () => {
    for (const kind of RESOURCES) {
      const s = buy(rich(), DEPOSIT_OF[kind]), t = extract(s, kind), d = t.placed.at(-1)!.district;
      const change = advance(t, 36, CONFIG, false).districts[d].pollution - advance(s, 36, CONFIG, false).districts[d].pollution;
      if (kind === "farm") expect(Math.abs(change)).toBeLessThan(0.8); else { expect(change, kind).toBeGreaterThan(0.3); expect(change, kind).toBeLessThan(8); }
    }
  });
});

describe("old cities", () => {
  const { log, state } = JSON.parse(readFileSync("tests/fixtures/city-v3.json", "utf8")) as { log: Command[]; state: CityState };
  it("of format 3 open with no land and give the same city when they are played again", () => {
    const old = parseState(state);
    expect(old).toMatchObject({ schema: 4, land: [], month: state.month, ledger: { resources: 0 } });
    expect(digest(log.reduce(run, createCity(state.seed)))).toBe(digest(old));
  });
  it("can buy land and are stored again", () => {
    const s = buy({ ...parseState(state), mayor: null, cash: 500 }, "ore"), t = advance(extract(s, "mine"), 14);
    expect(parseState(JSON.parse(JSON.stringify(t)))).toEqual(t);
    expect(() => parseState({ ...t, land: [] })).toThrow();
    expect(() => parseState({ ...t, land: [t.land[0], t.land[0]] })).toThrow();
    expect(migrate(t)).toBe(t);
  });
  it("accept the command only with a number", () => {
    expect(commandSchema.safeParse({ type: "land", plot: 3 }).success).toBe(true);
    expect(commandSchema.safeParse({ type: "land", plot: "3" }).success).toBe(false);
    expect(commandSchema.safeParse({ type: "plan", title: "", items: [{ type: "land", plot: 3 }] }).success).toBe(false);
    expect(getLayout(1).cells.length).toBe(96 * 88);
  });
});
