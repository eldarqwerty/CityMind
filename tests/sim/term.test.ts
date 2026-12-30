import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { alarms, remedies, weakSpots } from "@/sim/advice";
import { BUSINESS, CATALOG } from "@/sim/catalog";
import { advance, createCity, reduce } from "@/sim/engine";
import { footprint, frontage, facing } from "@/sim/placement";
import { digest, parseState } from "@/sim/schema";
import { findSites, unserved } from "@/sim/sites";
import { answered, offers, openShops, poll, progressOf, TERM, TERMS, totalScore } from "@/sim/term";
import { col, type CityState, type Command, type PledgeId, type RowKey } from "@/sim/types";

const go = (s: CityState, c: Command) => { const r = reduce(s, c); if (!r.ok) throw new Error(r.error); return r.state; };
const months = (s: CityState, n: number) => go(s, { type: "advance", months: n });
const put = (s: CityState, kind: Parameters<typeof findSites>[1], district?: number) => { const [q] = findSites(s, kind, 1, district); return go(s, { type: "build", kind, x: q.x, z: q.z, rot: q.rot }); };
const latest = (s: CityState, key: RowKey) => col(s.history.at(-1)!, key);
const office = (s: CityState, ...pledges: PledgeId[]) => go(s, { type: "office", pledges });
/** Answers the requests of the residents, builds businesses and starts two programmes. */
function rule(s: CityState) {
  for (let i = 0; i < TERM && s.mayor!.status === "office"; i++) {
    for (const r of s.requests) if (!answered(s, r) && s.cash > CATALOG[r.kind].cost + 10) s = put(s, r.kind as Parameters<typeof put>[1], r.district);
    if (s.month % 6 === 0 && s.cash > 80 && openShops(s) < 6) s = put(s, "shops");
    for (const id of ["smartTraffic", "startupGrants"]) if (!s.policies.some((p) => p.id === id) && s.cash > 60) s = go(s, { type: "policy", id, on: true });
    s = months(s, 1);
  }
  return s;
}

describe("term of a mayor", () => {
  it("needs three different promises that fit the city", () => {
    const s = createCity(), list = offers(s);
    expect(list.length).toBeGreaterThanOrEqual(8);
    for (const p of list) expect(p.target).not.toBe(p.from);
    expect(reduce(s, { type: "office", pledges: ["jobs", "jobs", "air"] })).toEqual({ ok: false, error: "requirements" });
    const r = office(s, "jobs", "air", "trade");
    expect(r.mayor).toMatchObject({ status: "office", term: 1, startedAt: 0, helped: 0, results: [] });
    expect(reduce(r, { type: "office", pledges: ["jobs", "air", "trade"] })).toEqual({ ok: false, error: "term" });
    expect(r.requests).toHaveLength(1);
    expect(() => parseState(r)).not.toThrow();
  });
  it("stops the clock at the election and gives the same result for one long and many short steps", () => {
    const start = office(createCity(7), "jobs", "air", "schools");
    const long = months(start, 240);
    let short = start;
    for (let i = 0; i < TERM; i++) short = months(short, 1);
    expect(long.month).toBe(TERM);
    expect(digest(long)).toBe(digest(short));
    expect(reduce(long, { type: "advance", months: 1 })).toEqual({ ok: false, error: "term" });
    expect(() => parseState(long)).not.toThrow();
  });
  it("is lost by a mayor who does nothing and won by one who works", () => {
    for (const seed of [2045, 7, 99, 5000]) {
      const lazy = months(office(createCity(seed), "jobs", "air", "schools"), TERM).mayor!;
      expect(lazy.status, String(seed)).toBe("over");
      expect(lazy.results[0].won).toBe(false);
      const s = rule(office(createCity(seed), "jobs", "output", "trade")), good = s.mayor!;
      expect(good.results[0].won, `${seed}: ${good.results[0].votes}`).toBe(true);
      expect(good.status).toBe("elected");
      expect(totalScore(good)).toBeGreaterThan(totalScore(lazy) + 200);
    }
  });
  it("ends after two terms, and the city can go on without elections", () => {
    let s = rule(office(createCity(), "jobs", "output", "trade"));
    s = office(s, ...offers(s).slice(0, 3).map((p) => p.id));
    expect(s.mayor).toMatchObject({ term: TERMS, startedAt: TERM, helped: 0 });
    s = months(s, TERM);
    expect(s.mayor!.status).toBe("over");
    expect(s.mayor!.results).toHaveLength(2);
    expect(reduce(s, { type: "office", pledges: ["jobs", "air", "trade"] }).ok).toBe(false);
    s = go(s, { type: "retire" });
    expect(months(s, 24).month).toBe(2 * TERM + 24);
    expect(reduce(s, { type: "retire" }).ok).toBe(false);
  });
  it("counts promises, requests and debts in the poll", () => {
    const s = months(office(createCity(), "jobs", "air", "trade"), 24), m = s.mayor!, base = poll(s, m);
    expect(base.votes).toBeCloseTo(50 + base.parts.mood + base.parts.pledges + base.parts.requests + base.parts.debt, 1);
    expect(poll(s, { ...m, helped: 3 }).votes).toBeCloseTo(base.votes + 4.5, 1);
    expect(poll({ ...s, cash: -50 }, m).votes).toBeCloseTo(base.votes - 6, 1);
    expect(poll(s, { ...m, pledges: m.pledges.map((p) => ({ ...p, target: p.from + (p.target > p.from ? -1 : 1) * 1e-6, from: p.target })) }).votes).not.toBe(base.votes);
    expect(progressOf({ id: "jobs", from: 6, target: 4 }, 5)).toBe(0.5);
    expect(progressOf({ id: "air", from: 60, target: 66 }, 59)).toBe(0);
    const people = s.districts.reduce((a, d) => a + d.population, 0);
    expect(base.districts.reduce((a, v, i) => a + v * s.districts[i].population, 0) / people).toBeCloseTo(base.votes, 0);
  });
  it("does not change forecasts", () => {
    const s = createCity(), m = office(s, "jobs", "air", "trade");
    expect(advance(m, 60).history).toEqual(advance(s, 60).history);
  });
});

describe("requests of residents", () => {
  it("appear in free play too, pay for the answer and count for the election", () => {
    let s = months(createCity(), 4);
    expect(s.mayor).toBeNull();
    expect(s.requests).toHaveLength(1);
    s = office(createCity(), "jobs", "air", "trade");
    const [r] = s.requests;
    s = put(s, r.kind as Parameters<typeof put>[1], r.district);
    const place = answered(s, r)!;
    expect(place.district).toBe(r.district);
    const wait = CATALOG[r.kind].months, before = months(s, wait - 1), after = months(before, 1);
    expect(before.requests.some((x) => x.uid === r.uid)).toBe(true);
    expect(after.requests.some((x) => x.uid === r.uid)).toBe(false);
    expect(after.mayor!.helped).toBe(1);
    expect(after.cash).toBeCloseTo(advance(before, 1).cash + r.reward, 3);
  });
  it("are never more than two, differ from each other and disappear when they are forgotten", () => {
    let s = createCity(99);
    const seen = new Set<string>();
    for (let i = 0; i < 80; i++) { s = months(s, 1); expect(s.requests.length).toBeLessThanOrEqual(2); expect(new Set(s.requests.map((r) => r.kind)).size).toBe(s.requests.length); s.requests.forEach((r) => seen.add(r.uid)); }
    expect(seen.size).toBeGreaterThan(5);
    expect(s.news.some((n) => n.key === "request.missed")).toBe(true);
  });
});

describe("businesses of the player", () => {
  it("stand with the whole front at a street", () => {
    const s = createCity();
    for (const kind of BUSINESS) for (const q of findSites(s, kind, 3)) {
      expect(frontage(s, { ...q, ...footprint(kind, q.rot) }, q.rot)).toBe(3);
      const size = footprint(kind, q.rot), cell = { x: q.x + Math.floor(size.w / 2), z: q.z + Math.floor(size.d / 2) };
      if (size.w === size.d) { const rot = facing(s, kind, cell, (q.rot + 1) % 4); expect(frontage(s, { ...q, ...size }, rot)).toBeGreaterThanOrEqual(1); }
    }
    expect(facing(s, "school", { x: 5, z: 5 }, 2)).toBe(2);
  });
  it("bring jobs, rent and cars", () => {
    let s = { ...createCity(), cash: 2000 };
    const plain = advance(s, 24, undefined, false);
    for (let i = 0; i < 4; i++) s = put(put(s, "fuel"), "shops");
    const busy = advance(s, 24, undefined, false);
    expect(plain.ledger.trade).toBe(0);
    expect(busy.ledger.trade).toBeGreaterThan(0.5);
    expect(latest(busy, "unemployment")).toBeLessThan(latest(plain, "unemployment"));
    expect(latest(busy, "traffic")).toBeGreaterThan(latest(plain, "traffic"));
  });
  it("share the customers of a district", () => {
    let s: CityState = { ...createCity(), cash: 5000 };
    const rents: number[] = [], [{ district }] = findSites(s, "carwash", 1);
    for (let i = 0; i < 3 && findSites(s, "carwash", 1, district).length; i++) {
      const left = unserved(s, "carwash", district);
      s = put(s, "carwash", district);
      expect(unserved(s, "carwash", district)).toBeLessThanOrEqual(left);
      rents.push(advance(s, 5, undefined, false).ledger.trade);
    }
    const last = rents.at(-1)! - (rents.at(-2) ?? 0);
    expect(last).toBeLessThan(rents[0]);
  });
});

describe("advice", () => {
  it("names the largest losses and actions that really help", () => {
    const s = months(createCity(), 30), weak = weakSpots(s);
    expect(weak.length).toBeGreaterThan(4);
    expect(weak.map((w) => w.loss)).toEqual(weak.map((w) => w.loss).toSorted((a, b) => b - a));
    for (const w of weak.slice(0, 3)) for (const r of remedies(s, w)) {
      const done = reduce({ ...s, cash: 1e4 }, r.command);
      expect(done.ok).toBe(true);
      if (done.ok) expect(latest(advance(done.state, 24, undefined, false), "satisfaction")).toBeGreaterThan(latest(advance({ ...s, cash: 1e4 }, 24, undefined, false), "satisfaction"));
    }
  });
  it("puts a city that has just lost its schools on alert", () => {
    const s = createCity(), broken = { ...s, districts: s.districts.map((d) => ({ ...d, education: 5 })) };
    expect(weakSpots(broken)[0].id).toBe("education");
  });
  it("warns about money and late promises", () => {
    const s = months(office(createCity(), "jobs", "air", "schools"), 24);
    expect(alarms(s)).toContainEqual(expect.objectContaining({ id: "pledge", left: 24 }));
    expect(alarms({ ...s, cash: -1 })[0]).toEqual({ id: "debt" });
  });
});

describe("cities of the previous format", () => {
  const old = () => JSON.parse(readFileSync("tests/fixtures/city-v2.json", "utf8")) as Record<string, unknown> & CityState;
  it("open as free play with everything they had", () => {
    const before = old(), s = parseState(old());
    expect(before.schema).toBe(2);
    expect(s).toMatchObject({ schema: 4, land: [], mayor: null, requests: [], name: before.name, month: before.month, cash: before.cash });
    expect({ ...s, land: undefined, schema: 0, mayor: 0, requests: 0, ledger: 0 }).toEqual({ ...before, schema: 0, mayor: 0, requests: 0, ledger: 0 });
    expect(s.ledger).toEqual({ ...before.ledger, trade: 0, resources: 0 });
  });
  it("go on by the same model and can begin a term at any time", () => {
    const s = parseState(old()), later = advance(s, 24);
    expect(later.month).toBe(s.month + 24);
    expect(office(s, "jobs", "air", "trade").mayor!.startedAt).toBe(s.month);
  });
});
