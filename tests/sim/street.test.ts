import { describe, expect, it } from "vitest";
import { buildNetwork, CYCLE, lightAt, mayCross, routeLinks, TrafficModel } from "@/components/scene/street/network";
import { WalkerModel } from "@/components/scene/street/walkers";
import { at, Cell, D, DEFAULT_SEED, getLayout, W } from "@/sim/layout";

const layout = getLayout(DEFAULT_SEED), net = buildNetwork(layout);
const cellAt = (x: number, z: number) => layout.cells[at(Math.floor(x + W / 2), Math.floor(z + D / 2))];

describe("street traffic", () => {
  it("links crossings in both directions and never leads to a dead end", () => {
    for (const l of net.links) {
      expect(net.links[l.back].from).toBe(l.to);
      expect(l.length).toBeGreaterThan(1);
      expect(net.crossings[l.to].out.length).toBeGreaterThan(1);
    }
  });
  it("never shows green to both streets of a crossing", () => {
    const c = net.crossings.find((n) => n.lights)!;
    for (let t = 0; t < CYCLE; t += 0.1) expect(lightAt(c, true, t) === 0 || lightAt(c, false, t) === 0).toBe(true);
    // People start to walk along x only while the cars along z stand
    for (let t = 0; t < CYCLE; t += 0.1) if (mayCross(c, true, t)) expect(lightAt(c, false, t)).toBe(0);
  });
  it("turns every bus line into a closed loop of streets", () => {
    for (const r of layout.routes) {
      const loop = routeLinks(net, r.points);
      expect(loop.length, r.id).toBeGreaterThan(3);
      loop.forEach((l, i) => expect(net.links[l].to).toBe(net.links[loop[(i + 1) % loop.length]].from));
    }
  });
  it("keeps cars on the road, apart from each other and moving for five minutes", () => {
    const buses = layout.routes.flatMap((r) => { const route = routeLinks(net, r.points); return Array.from({ length: 6 }, (_, i) => ({ size: 1.03, route, at: Math.floor((i * route.length) / 6) })); });
    const model = new TrafficModel(net, Array.from({ length: 420 }, () => ({ size: 0.4 })), buses);
    expect(model.cars.length).toBeGreaterThan(380);
    const travelled = new Float64Array(model.cars.length);
    let overlaps = 0, checks = 0, crashes = 0, pairs = 0;
    for (let k = 0; k < 300 * 30; k++) {
      model.step(1 / 30, 0.9);
      model.cars.forEach((c, i) => { travelled[i] += c.v / 30; });
      if (k % 60) continue;
      const lanes = new Map<number, typeof model.cars>();
      for (const c of model.cars) {
        const p = model.pose(c);
        expect([Cell.Road, Cell.Bridge]).toContain(cellAt(p.x, p.z));
        const key = c.link * 2 + c.lane;
        lanes.set(key, [...(lanes.get(key) ?? []), c]);
      }
      // Cars on a crossing do not drive through each other
      const turning = model.cars.filter((c) => c.turn).map((c) => ({ ...model.pose(c), from: net.links[c.link].from }));
      turning.forEach((a, i) => { for (const b of turning.slice(i + 1)) if (a.from === b.from) { pairs++; if (Math.hypot(a.x - b.x, a.z - b.z) < 0.15) crashes++; } });
      for (const q of lanes.values()) { q.sort((a, b) => a.s - b.s); for (let i = 1; i < q.length; i++) { checks++; if (q[i].s - q[i - 1].s < (q[i].size + q[i - 1].size) / 2 - 0.03) overlaps++; } }
    }
    expect(overlaps / checks).toBeLessThan(0.01);
    expect(pairs).toBeGreaterThan(1000);
    expect(crashes / pairs).toBeLessThan(0.01);
    // Nobody is stuck for good
    expect(Math.min(...travelled)).toBeGreaterThan(15);
  });
});

describe("people", () => {
  it("walk on pavements, squares and parks and cross only at crossings", () => {
    const model = new WalkerModel(layout, net, 300), focus = { x: 0, z: -10, radius: 24 }, busy = new Uint8Array(net.crossings.length * 4);
    let crossed = 0, shown = 0, wrong = 0;
    for (let k = 0; k < 120 * 20; k++) {
      model.step(1 / 20, k / 20, focus, Array(10).fill(1), 300, busy);
      crossed += busy.reduce((a, b) => a + b, 0);
      if (k % 40) continue;
      for (const w of model.walkers) {
        if (!w.active) continue;
        shown++;
        expect(Math.hypot(w.x - focus.x, w.z - focus.z)).toBeLessThan(focus.radius * 1.1);
        const c = cellAt(w.x, w.z);
        if (w.cell >= 0) { if (![Cell.Park, Cell.Plaza, Cell.Promenade].includes(c)) wrong++; continue; }
        if (w.zebra) continue;
        // On a street the distance to its edge is less than the pavement
        const near = net.links.some((l) => { const n = net.crossings[l.to], half = l.dx ? n.hz : n.hx, side = Math.abs(l.dx ? w.z - l.z : w.x - l.x); return side > half - 0.14 && side <= half + 0.001; });
        if (!near) wrong++;
      }
    }
    expect(shown).toBeGreaterThan(10000);
    expect(crossed).toBeGreaterThan(100);
    expect(wrong).toBe(0);
  });
  it("leaves parks that are built over", () => {
    const model = new WalkerModel(layout, net, 200);
    model.setBlocked(() => true);
    model.step(0.05, 0, { x: 0, z: 0, radius: 30 }, Array(10).fill(1), 200);
    expect(model.walkers.some((w) => w.active)).toBe(true);
    expect(model.walkers.filter((w) => w.active && w.cell >= 0)).toHaveLength(0);
  });
});
