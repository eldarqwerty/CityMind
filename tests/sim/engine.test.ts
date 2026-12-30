import { isResource } from "@/sim/catalog";
import { expect, test } from "vitest";
import { BUILDABLE, CATALOG } from "@/sim/catalog";
import { CONFIG } from "@/sim/config";
import { advance, createCity, metric, reduce } from "@/sim/engine";
import { EVENTS } from "@/sim/events";
import { checkBuild, objects, roadRect } from "@/sim/placement";
import { POLICIES } from "@/sim/policies";
import { findSites, PARAMETERS, runStrategy, sensitivity, STRATEGIES, withParameter } from "@/sim/scenario";
import { col, ROW, type CityState, type Command } from "@/sim/types";

const city = createCity();
const run = (s: CityState, c: Command) => {
  const r = reduce(s, c);
  if (!r.ok) throw new Error(r.error);
  return r.state;
};
const freeze = <T,>(v: T): T => { if (v && typeof v === "object" && !Object.isFrozen(v)) { Object.freeze(v); Object.values(v).forEach(freeze); } return v; };
const finite = (v: unknown): void => {
  if (typeof v === "number") expect(Number.isFinite(v)).toBe(true);
  else if (v && typeof v === "object") Object.values(v).forEach(finite);
};
freeze(city);

test("240 months: every number stays finite and in range, for many seeds", () => {
  for (const seed of [2027, 1, 7, 42, 99, 1234]) {
    const end = advance(createCity(seed), 240);
    expect(end.month).toBe(240);
    finite(end);
    for (const row of end.history) for (const k of ["satisfaction", "air", "education", "healthcare", "traffic", "infrastructure", "renewable", "unemployment"] as const) {
      expect(col(row, k)).toBeGreaterThanOrEqual(0);
      expect(col(row, k)).toBeLessThanOrEqual(100);
    }
    expect(metric(end, "population")).toBeGreaterThan(100_000);
  }
});

test("extreme taxes and empty budgets do not break the model", () => {
  let s = city as CityState;
  for (const [key, value] of [["income", 0.1], ["business", 0.2], ["property", 0.03]] as const) s = run(s, { type: "tax", key, value });
  finite(advance(s, 240));
  s = city;
  for (const key of ["education", "healthcare", "transit", "environment", "maintenance", "housing", "renewable", "grants"] as const) s = run(s, { type: "fund", key, value: 0 });
  for (const key of ["income", "business", "property"] as const) s = run(s, { type: "tax", key, value: 0 });
  const broke = advance(s, 240);
  finite(broke);
  expect(broke.cash).toBeLessThan(0);
  expect(broke.ledger.interest).toBeGreaterThan(0);
});

test("single steps and batches agree for 1, 3, 12, 60, 120 and 240 months and repeat exactly", () => {
  const start = run(run(city, { type: "policy", id: "smartTraffic", on: true }), { type: "tax", key: "business", value: 0.08 });
  let single = start, done = 0;
  for (const months of [1, 3, 12, 60, 120, 240]) {
    while (done < months) { single = advance(single, 1); done++; }
    expect(advance(start, months)).toEqual(single);
  }
  expect(advance(createCity(), 240)).toEqual(advance(createCity(), 240));
  // A save that went through JSON continues identically
  expect(advance(JSON.parse(JSON.stringify(start)), 60)).toEqual(advance(start, 60));
});

test("the budget balances every month and capital costs are counted once", () => {
  let s = run(city, { type: "policy", id: "greenCity", on: true });
  const site = findSites(s, "school", 1)[0];
  s = run(s, { type: "build", kind: "school", x: site.x, z: site.z, rot: site.rot });
  expect(s.cash).toBeCloseTo(city.cash - 22 - 24, 6);
  s = advance(s, 30);
  const e = s.events.find((x) => !x.response);
  if (e) s = run(s, { type: "respond", uid: e.uid, option: EVENTS.find((x) => x.id === e.id)!.options[0].id });
  s = advance(s, 210);
  let spent = 0;
  for (let i = 1; i < s.history.length; i++) {
    const a = s.history[i - 1], b = s.history[i];
    expect(col(a, "cash") + col(b, "revenue") - col(b, "operating") - col(b, "capital") - col(b, "emergency")).toBeCloseTo(col(b, "cash"), 3);
    spent += col(b, "capital");
  }
  expect(spent).toBeCloseTo(46, 6);
  const l = s.ledger;
  expect(l.incomeTax + l.businessTax + l.propertyTax + l.other + l.trade + l.resources).toBeCloseTo(col(s.history.at(-1)!, "revenue"), 3);
});

test("construction: validation, one charge, stages, commissioning and effect on the city", () => {
  const site = findSites(city, "hospital", 1)[0];
  const cmd: Command = { type: "build", kind: "hospital", x: site.x, z: site.z, rot: site.rot };
  let s = run(city, cmd);
  expect(city.cash - s.cash).toBeCloseTo(CATALOG.hospital.cost, 6);
  expect(reduce(s, cmd)).toMatchObject({ ok: false });
  const id = s.placed[0].id;
  const stage = (c: CityState) => objects(c).find((o) => o.id === id)!;
  expect(stage(s).progress).toBe(0);
  s = advance(s, 9, CONFIG, false);
  expect(stage(s).progress).toBeCloseTo(0.5);
  const same = advance(city, 9, CONFIG, false);
  expect(metric(s, "healthcare")).toBe(metric(same, "healthcare"));
  s = advance(s, 12, CONFIG, false);
  expect(stage(s).progress).toBe(1);
  expect(metric(s, "healthcare")).toBeGreaterThan(metric(advance(city, 21, CONFIG, false), "healthcare") + 3);
  expect(s.news.some((n) => n.key === "built")).toBe(true);
  expect(checkBuild({ ...city, cash: 5 }, "hospital", site.x, site.z, site.rot).errors).toEqual(["funds"]);
});

test("invalid places are rejected with a reason", () => {
  const rich = { ...city, cash: 1e4 };
  const reasons = new Set<string>();
  for (let x = -2; x < 98; x += 3) for (let z = -2; z < 90; z += 3) checkBuild(rich, "clinic", x, z, 0).errors.forEach((e) => reasons.add(e));
  for (const r of ["bounds", "water", "road", "occupied", "protected", "noRoad"]) expect(reasons).toContain(r);
});

test("upgrade, power off and demolition change costs and capacity", () => {
  const rich = { ...city, cash: 2000 };
  const office = objects(rich).find((o) => o.kind === "skyscraper")!;
  const up = run(rich, { type: "upgrade", id: office.id });
  expect(reduce(up, { type: "upgrade", id: office.id })).toEqual({ ok: false, error: "construction" });
  const later = advance(up, 14, CONFIG, false), plain = advance(rich, 14, CONFIG, false);
  expect(later.districts[office.district].jobs).toBeGreaterThan(plain.districts[office.district].jobs);
  let hospitalOff = rich as CityState;
  for (const o of objects(rich).filter((o) => o.kind === "hospital")) hospitalOff = run(hospitalOff, { type: "power", id: o.id, on: false });
  expect(metric(advance(hospitalOff, 1), "healthcare")).toBeLessThan(metric(advance(rich, 1), "healthcare") - 10);
  expect(advance(hospitalOff, 1).ledger.upkeep).toBeLessThan(advance(rich, 1).ledger.upkeep);
  const gone = run(rich, { type: "demolish", id: office.id });
  expect(objects(gone).some((o) => o.id === office.id)).toBe(false);
  expect(reduce(gone, { type: "demolish", id: office.id })).toEqual({ ok: false, error: "demolished" });
  expect(checkBuild(gone, "office", office.x, office.z, 0).errors).toEqual([]);
});

test("a new road opens land for construction", () => {
  const rich = { ...city, cash: 5000 } as CityState;
  let built = 0;
  for (let x = 4; x < 90 && !built; x++) {
    const rect = roadRect({ x, z: 8 }, { x, z: 3 });
    const r = reduce(rich, { type: "road", ...rect });
    if (!r.ok) continue;
    const before = checkBuild(rich, "park", x + 1, 4, 0).errors, after = checkBuild(r.state, "park", x + 1, 4, 0).errors;
    if (before.includes("noRoad") && !after.length) built++;
    expect(rich.cash - r.state.cash).toBeCloseTo(0.9 * rect.w * rect.d, 6);
  }
  expect(built).toBe(1);
  expect(reduce(rich, { type: "road", x: 1, z: 1, w: 2, d: 3 })).toMatchObject({ ok: false });
});

test("every programme starts once, charges once and changes its first watched metric", () => {
  const rich = { ...city, cash: 5000 } as CityState;
  const plain = advance(rich, 72, CONFIG, false);
  expect(POLICIES).toHaveLength(20);
  for (const p of POLICIES) {
    const s = run(rich, { type: "policy", id: p.id, on: true });
    expect(rich.cash - s.cash).toBeCloseTo(p.cost, 6);
    expect(reduce(s, { type: "policy", id: p.id, on: true })).toEqual({ ok: false, error: "alreadyActive" });
    expect(metric(advance(s, 72, CONFIG, false), p.watch[0])).not.toBeCloseTo(metric(plain, p.watch[0]), 2);
  }
});

test("education pays off with a delay", () => {
  const more = run(city, { type: "fund", key: "education", value: 20 });
  const gain = (m: number) => metric(advance(more, m, CONFIG, false), "skill") - metric(advance(city, m, CONFIG, false), "skill");
  expect(gain(6)).toBeLessThan(0.004);
  expect(gain(48)).toBeGreaterThan(gain(12) * 4);
  expect(metric(advance(more, 2), "education")).toBeGreaterThan(metric(advance(city, 2), "education") + 3);
});

test("diminishing returns: the second hospital helps less than the first", () => {
  const add = (s: CityState) => { const q = findSites(s, "hospital", 1)[0]; return run(s, { type: "build", kind: "hospital", x: q.x, z: q.z, rot: q.rot }); };
  const rich = { ...city, cash: 5000 } as CityState;
  const h = (s: CityState) => metric(advance(s, 20, CONFIG, false), "healthcare");
  const one = add(rich), two = add(one), three = add(two);
  expect(h(one) - h(rich)).toBeGreaterThan(h(three) - h(two));
});

test("events: all twelve are reachable, reproducible and answered once", () => {
  expect(EVENTS).toHaveLength(12);
  const cfg = structuredClone(CONFIG);
  cfg.events.frequency = 6;
  const seen = new Set<string>();
  const stressed: Command[] = [{ type: "fund", key: "maintenance", value: 0 }, { type: "tax", key: "business", value: 0.2 }, { type: "fund", key: "transit", value: 0 }];
  for (const seed of [1, 2, 3, 4]) {
    let s = createCity(seed);
    const a = advance(s, 120, cfg);
    expect(advance(s, 120, cfg)).toEqual(a);
    for (const c of stressed) s = run(s, c);
    let t: CityState = { ...s, cash: 9000 };
    t = run(t, { type: "policy", id: "industrialExpansion", on: true });
    for (const w of [a, advance(t, 200, cfg)]) for (const n of w.news) if (n.key.startsWith("event.start.")) seen.add(n.key.slice(12));
    let skilled: CityState = { ...createCity(seed), cash: 9000 };
    skilled = { ...skilled, macro: { ...skilled.macro, skill: 1.25, lag1: 1.25, lag2: 1.25 } };
    for (const n of advance(skilled, 60, cfg).news) if (n.key.startsWith("event.start.")) seen.add(n.key.slice(12));
    const short = { ...createCity(seed), macro: { ...createCity(seed).macro, renewable: 0 } } as CityState;
    let dark = short;
    for (const o of objects(short).filter((o) => o.kind === "powerplant")) dark = run({ ...dark, cash: 900 }, { type: "power", id: o.id, on: false });
    for (const n of advance(dark, 40, cfg).news) if (n.key.startsWith("event.start.")) seen.add(n.key.slice(12));
  }
  // A shortage of housing: population above the comfortable level
  const packed = { ...city, districts: city.districts.map((d) => ({ ...d, population: d.population * 1.075 })) } as CityState;
  for (let i = 0; i < 6; i++) for (const n of advance({ ...packed, seed: 2027, month: i * 12 }, 24, cfg).news) if (n.key.startsWith("event.start.")) seen.add(n.key.slice(12));
  expect([...seen].toSorted()).toEqual(EVENTS.map((e) => e.id).toSorted());
});

test("strategies never touch the source city, do not depend on order and share the same luck", () => {
  const before = JSON.stringify(city);
  const all = STRATEGIES.map((s) => runStrategy(city, s, 120).state);
  const reversed = STRATEGIES.toReversed().map((s) => runStrategy(city, s, 120).state).toReversed();
  expect(reversed).toEqual(all);
  expect(JSON.stringify(city)).toBe(before);
  expect(all[0]).toEqual(advance(city, 120));
  expect(runStrategy(city, STRATEGIES[1], 120).applied.length).toBeGreaterThan(4);
  // Recession and heatwave do not depend on the state, so both branches must meet them in the same months
  const dates = (s: CityState) => s.news.filter((n) => n.key === "event.start.recession").map((n) => n.month);
  expect(dates(all[0])).toEqual(dates(all[2]));
});

test("a changed coefficient changes the result", () => {
  const cfg = withParameter(PARAMETERS[0], 1.2);
  expect(metric(advance(city, 12, cfg), "gdp")).toBeGreaterThan(metric(advance(city, 12), "gdp") * 1.1);
  const r = sensitivity(city, STRATEGIES[0], 24, "gdp");
  expect(r.rows).toHaveLength(PARAMETERS.length);
  expect(Math.abs(r.rows[0].high - r.rows[0].low)).toBeGreaterThan(Math.abs(r.rows.at(-1)!.high - r.rows.at(-1)!.low));
});

test("a plan is applied completely or not at all", () => {
  const q = findSites(city, "clinic", 1)[0];
  const ok = run(city, { type: "plan", title: "t", items: [{ type: "policy", id: "greenCity", on: true }, { type: "build", kind: "clinic", x: q.x, z: q.z, rot: q.rot }] });
  expect(ok.decisions.every((d) => d.source === "council")).toBe(true);
  expect(ok.placed).toHaveLength(1);
  expect(reduce(city, { type: "plan", title: "t", items: [{ type: "policy", id: "greenCity", on: true }, { type: "policy", id: "greenCity", on: true }] })).toEqual({ ok: false, error: "alreadyActive" });
});

test("sites exist for every type and the catalogue is complete", () => {
  expect(BUILDABLE.length).toBeGreaterThanOrEqual(12);
  for (const kind of BUILDABLE.filter((k) => !isResource(k))) {
    const sites = findSites(city, kind as "house", 2);
    expect(sites.length, kind).toBeGreaterThan(0);
    for (const q of sites) expect(checkBuild({ ...city, cash: 1e6 }, kind as "house", q.x, q.z, q.rot).errors).toEqual([]);
  }
  expect(city.history[0]).toHaveLength(ROW.length);
});
