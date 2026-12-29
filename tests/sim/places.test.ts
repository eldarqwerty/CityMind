import { describe, expect, it } from "vitest";
import { buildNetwork, routeLinks, TrafficModel, type Car } from "@/components/scene/street/network";
import { METRE, openPlaces, placesOf, playerPlaces, type PlaceKind } from "@/components/scene/street/places";
import { WalkerModel } from "@/components/scene/street/walkers";
import { BUSINESS } from "@/sim/catalog";
import { advance, createCity, reduce } from "@/sim/engine";
import { at, Cell, D, DEFAULT_SEED, getLayout, W } from "@/sim/layout";
import { objects } from "@/sim/placement";
import { findSites } from "@/sim/sites";

const layout = getLayout(DEFAULT_SEED), net = buildNetwork(layout), places = placesOf(layout, net);
const cellOf = (x: number, z: number) => at(Math.floor(x + W / 2), Math.floor(z + D / 2));

describe("businesses", () => {
  it("stand on vacant land beside a street, never on each other or on a building", () => {
    for (const seed of [DEFAULT_SEED, 1, 7, 42, 99, 5000]) {
      const l = getLayout(seed), n = buildNetwork(l), list = placesOf(l, n), used = new Set<number>();
      for (const b of l.buildings) for (let z = b.z; z < b.z + b.d; z++) for (let x = b.x; x < b.x + b.w; x++) used.add(at(x, z));
      const count = (k: PlaceKind) => list.filter((p) => p.kind === k).length;
      expect([count("fuel"), count("wash"), count("burger")].every((c) => c >= 1), String(seed)).toBe(true);
      expect(count("shops")).toBeGreaterThan(3);
      for (const p of list) {
        expect(p.cells).toHaveLength(p.kind === "shops" ? 6 : 9);
        for (const c of p.cells) { expect(l.cells[c]).toBe(Cell.Land); expect(used.has(c)).toBe(false); used.add(c); }
        // The front looks at the street
        const deep = p.kind === "shops" ? 1 : 1.5;
        expect(l.cells[at(Math.floor(p.x + p.dx * (deep + 0.5) + W / 2), Math.floor(p.z + p.dz * (deep + 0.5) + D / 2))]).toBe(Cell.Road);
      }
      expect(placesOf(l, n)).toBe(list);
    }
  });
  it("give way to whatever the player builds", () => {
    const cell = places[0].cells[4];
    expect(openPlaces(places, (c) => c === cell)).toHaveLength(places.length - 1);
  });
  it("are visited by cars that wait their turn, never touch and drive on", () => {
    const buses = layout.routes.flatMap((r) => { const route = routeLinks(net, r.points); return Array.from({ length: 6 }, (_, i) => ({ size: 1.03, route, at: Math.floor((i * route.length) / 6) })); });
    const model = new TrafficModel(net, Array.from({ length: 420 }, () => ({ size: 0.4 })), buses);
    model.setPlaces(places);
    const ways = places.reduce((n, p) => n + p.ways.length, 0);
    expect(model.cars.filter((c) => c.visit)).toHaveLength(ways);
    const served = new Map<string, number>(), since = new Map<Car, number>();
    let touching = 0, pairs = 0, longest = 0;
    const travelled = new Float64Array(model.cars.length);
    for (let k = 0; k < 240 * 30; k++) {
      model.step(1 / 30, 0.9);
      model.cars.forEach((c, i) => {
        travelled[i] += c.v / 30;
        if (c.visit) { if (!since.has(c)) { since.set(c, k); served.set(c.visit.place.id, (served.get(c.visit.place.id) ?? 0) + 1); } longest = Math.max(longest, (k - since.get(c)!) / 30); }
        else since.delete(c);
      });
      if (k % 15) continue;
      for (const c of model.cars) if (c.visit) {
        const p = model.pose(c);
        expect(c.visit.place.cells.includes(cellOf(p.x, p.z)) || layout.cells[cellOf(p.x, p.z)] === Cell.Road).toBe(true);
        for (const o of model.cars) {
          if (o === c || o.turn) continue;
          const q = model.pose(o), away = Math.hypot(p.x - q.x, p.z - q.z);
          if (away > 0.8) continue;
          pairs++;
          if (away < 0.2) touching++;
        }
      }
    }
    for (const p of places) if (p.ways.length) expect(served.get(p.id), p.id).toBeGreaterThan(3);
    expect(pairs).toBeGreaterThan(200);
    expect(touching).toBe(0);
    expect(longest).toBeLessThan(90);
    expect(Math.min(...travelled)).toBeGreaterThan(12);
    // Closed for good: the guests are back in the streets
    model.setPlaces([]);
    expect(model.cars.some((c) => c.visit || c.goal)).toBe(false);
  });
  it("let people in and out through the doors and keep them away from moving cars", () => {
    const people = new WalkerModel(layout, net, 300), model = new TrafficModel(net, Array.from({ length: 200 }, () => ({ size: 0.4 })), []);
    model.setPlaces(places); people.setPlaces(places);
    const row = places.find((p) => p.kind === "shops")!, drive = places.find((p) => p.gates)!;
    let inside = 0, hit = 0, near = 0;
    for (const p of [row, drive]) for (let k = 0; k < 100 * 20; k++) {
      model.step(1 / 20, 0.9);
      people.step(1 / 20, model.time, { x: p.x, z: p.z, radius: 10 }, Array(10).fill(1), 250, model.busy);
      const cars = model.cars.filter((c) => c.visit && Math.hypot(c.visit.place.x - p.x, c.visit.place.z - p.z) < 0.1).map((c) => model.pose(c));
      for (const w of people.walkers) if (w.active) {
        if (w.inside > 0) { inside++; continue; }
        for (const c of cars) {
          const x = (w.x - c.x) * c.dx + (w.z - c.z) * c.dz, z = (w.z - c.z) * c.dx - (w.x - c.x) * c.dz;
          if (Math.abs(x) < 0.5 && Math.abs(z) < 0.5) near++;
          if (Math.abs(x) < 0.2 && Math.abs(z) < 1 * METRE) hit++;
        }
      }
    }
    expect(inside).toBeGreaterThan(200);
    expect(near).toBeGreaterThan(50);
    expect(hit).toBe(0);
  });
  it("of the player open when they are finished and receive guests without collisions", () => {
    let city = { ...createCity(), cash: 5000 };
    for (const kind of BUSINESS) for (const q of findSites(city, kind, 6)) { const r = reduce(city, { type: "build", kind, x: q.x, z: q.z, rot: q.rot }); if (r.ok) city = r.state; }
    expect(city.placed.length).toBeGreaterThan(18);
    const taken = new Set(city.placed.flatMap((b) => Array.from({ length: b.w * b.d }, (_, i) => at(b.x + (i % b.w), b.z + Math.floor(i / b.w)))));
    const spare = openPlaces(places, (c) => taken.has(c));
    expect(playerPlaces(net, objects(city), spare)).toHaveLength(0);
    city = advance(city, 6);
    const own = playerPlaces(net, objects(city), spare), drives = own.filter((p) => p.kind !== "shops");
    expect(own).toHaveLength(city.placed.length);
    expect(own.every((p) => p.kind !== "shops" || p.doors.length === 3)).toBe(true);
    expect(drives.filter((p) => p.ways.length).length).toBeGreaterThan(drives.length / 2);
    const closed = { ...city, mods: Object.fromEntries(city.placed.map((p) => [p.id, { disabled: true }])) };
    expect(playerPlaces(net, objects(closed), spare).every((p) => !p.ways.length && !p.doors.length)).toBe(true);

    const model = new TrafficModel(net, Array.from({ length: 420 }, () => ({ size: 0.4 })), []), guests = new Set<string>();
    model.setPlaces([...spare, ...own]);
    let touching = 0;
    for (let k = 0; k < 120 * 30; k++) {
      model.step(1 / 30, 0.9);
      if (k % 15) continue;
      const poses = model.cars.map((c) => model.pose(c));
      model.cars.forEach((c, i) => {
        if (!c.visit) return;
        guests.add(c.visit.place.id);
        poses.forEach((q, j) => { if (j !== i && !model.cars[j].turn && Math.hypot(poses[i].x - q.x, poses[i].z - q.z) < 0.2) touching++; });
      });
    }
    expect(touching).toBe(0);
    expect(drives.filter((p) => p.ways.length).every((p) => guests.has(p.id))).toBe(true);
  });
});
