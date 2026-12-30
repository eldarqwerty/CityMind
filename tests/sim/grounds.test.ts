import { describe, expect, it } from "vitest";
import * as THREE from "three";
import { at, Cell, D, getLayout, W } from "@/sim/layout";
import { isWinter } from "@/lib/ui";
import { fairPlan, frameAt, trackOf, trainAt } from "@/components/scene/fun/plan";
import { decorOf, groundsOf } from "@/components/scene/grounds";
import { aboard } from "@/components/scene/street/aboard";
import { buildNetwork } from "@/components/scene/street/network";
import { placesOf } from "@/components/scene/street/places";
import { pupilsOf } from "@/components/scene/street/pupils";
import { banks, dolphinAt, POD, sharkAt, WATER } from "@/components/scene/street/wildlife";

describe("things the picture adds to the city", () => {
  it("never stand on each other, on a building or on a business", () => {
    for (const seed of [2041, 1, 7, 42, 99, 1234]) {
      const layout = getLayout(seed), busy = new Map<number, string>(), put = (c: number, who: string) => { expect(busy.get(c) ?? who, `${seed} cell ${c}`).toBe(who); busy.set(c, who); };
      for (const b of layout.buildings) for (let z = b.z; z < b.z + b.d; z++) for (let x = b.x; x < b.x + b.w; x++) put(at(x, z), b.id);
      for (const p of placesOf(layout, buildNetwork(layout))) for (const c of p.cells) put(c, p.id);
      for (const d of decorOf(layout, true, () => false)) for (const c of d.cells) { put(c, d.id); expect(layout.cells[c]).toBe(d.id.startsWith("lot") ? Cell.Land : d.id.startsWith("play") ? Cell.Park : layout.cells[d.cells[0]]); }
      const { fair, square, lots, drives } = groundsOf(layout);
      expect(square, `square ${seed}`).not.toBeNull(); expect(fair, `fair ${seed}`).not.toBeNull(); expect(lots.length).toBeGreaterThan(3);
      for (const c of drives) expect([Cell.Yard, Cell.Land]).toContain(layout.cells[c]);
    }
  });
  it("leave when the player builds there", () => {
    const layout = getLayout(2041), all = decorOf(layout, false, () => false), one = all.find((d) => d.id.startsWith("lot"))!;
    expect(decorOf(layout, false, (c) => c === one.cells[2]).map((d) => d.id)).toEqual(all.filter((d) => d !== one).map((d) => d.id));
  });
});
describe("roller coaster", () => {
  it("is a closed track inside its corner of the park and the train never jumps", () => {
    for (const [w, d] of [[6, 6], [8, 8], [9, 7], [11, 6]]) {
      const plan = fairPlan({ w, d }), t = trackOf(plan.coaster), m = new THREE.Matrix4(), p = new THREE.Vector3(), q = new THREE.Vector3();
      for (const v of t.points) { expect(Math.abs(v.x)).toBeLessThan(w / 2); expect(Math.abs(v.z)).toBeLessThan(d / 2); expect(v.y).toBeGreaterThan(0.08); }
      for (let s = 0; s < t.length + 0.1; s += 0.05) { q.copy(p); p.setFromMatrixPosition(frameAt(t, s, m)); if (s) expect(p.distanceTo(q)).toBeLessThan(0.08); expect(m.determinant()).toBeCloseTo(1, 3); }
      for (let time = 0, last = trainAt(t, 0); time < t.period * 1.2; time += 0.05) { const s = trainAt(t, time), step = (s - last + t.length) % t.length; expect(step).toBeLessThan(0.2); last = s; }
      expect(t.period).toBeGreaterThan(15); expect(t.period).toBeLessThan(70);
    }
  });
});
describe("pupils, passengers and large animals", () => {
  it("bring children to the door of the school all the time", () => {
    const yard = { x: 10, z: 10, w: 3, d: 3, rot: 1, seed: 5 };
    let door = 0;
    for (let t = 0; t < 120; t += 0.5) {
      let n = 0;
      pupilsOf(yard, t, (p) => { n++; expect(Math.hypot(p.dx, p.dz)).toBeCloseTo(1, 4); expect(Math.hypot(p.x - (11.5 - W / 2), p.z - (11.5 - D / 2))).toBeLessThan(2.7); if (p.y >= 0.034) door++; });
      expect(n).toBeGreaterThan(9);
    }
    expect(door).toBeGreaterThan(40);
  });
  it("gives every boat a captain and guests", () => {
    for (let i = 0; i < 4; i++) { const list = aboard(i, i === 1); expect(list.filter((p) => p.captain)).toHaveLength(1); expect(list.length).toBeGreaterThan(i === 1 ? 15 : 3); }
  });
  it("keeps dolphins and the shark between the banks", () => {
    const layout = getLayout(2041);
    let highest = -1;
    for (let t = 0; t < 400; t += 0.3) for (const p of [sharkAt(layout, t), ...Array.from({ length: POD }, (_, i) => dolphinAt(layout, i, t))]) {
      const [a, b] = banks(layout, p.x);
      expect(p.z).toBeGreaterThan(a + 0.4); expect(p.z).toBeLessThan(b - 0.4); expect(p.y).toBeGreaterThan(WATER - 0.2); highest = Math.max(highest, p.y);
    }
    expect(highest).toBeGreaterThan(WATER + 0.3); expect(highest).toBeLessThan(0);
  });
});
it("knows the season from the calendar", () => {
  expect([0, 1, 2, 6, 10, 11].map((m) => isWinter("auto", m))).toEqual([true, true, false, false, false, true]);
  expect(isWinter("winter", 6)).toBe(true); expect(isWinter("summer", 0)).toBe(false);
});
