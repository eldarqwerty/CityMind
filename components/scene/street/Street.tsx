"use client";
import { useEffect, useMemo, useRef, useState } from "react";
import * as THREE from "three";
import { useFrame } from "@react-three/fiber";
import { isResource } from "@/sim/catalog";
import { at, Cell, D, inside, W, type Layout } from "@/sim/layout";
import { hash01 } from "@/sim/rng";
import { isWinter, useUI } from "@/lib/ui";
import { bays } from "../details";
import { Fun, type FunView, type Person } from "../fun/Fun";
import { decorOf, groundsOf, lotBays } from "../grounds";
import { uniforms } from "../materials";
import { Animals } from "./animals";
import { Batch } from "./batch";
import { boatAt, BOATS, wakes, wildSpots } from "../nature/land";
import { nearTrees, planted, rockGeometry, spots, TREES, Tree } from "../nature/trees";
import type { SceneBuilding } from "../parts";
import { beaconMaterial, groundMaterial, leafMaterial, personMaterial, poleMaterial, streetModels, streetTime, vehicleMaterial, type StreetModels } from "./models";
import { buildNetwork, CYCLE, routeLinks, TrafficModel, type Network } from "./network";
import { METRE, openPlaces, placesOf, playerPlaces, spotOf, type Place } from "./places";
import { playersOf, pupilsOf, type Yard } from "./pupils";
import { aboard } from "./aboard";
import { BASE, guests, Shops, vacuums } from "./shops";
import { WalkerModel, type Focus } from "./walkers";
import { habitat } from "./wildlife";

const PAINT = [0xf1f3f5, 0xdfe3e6, 0x20252b, 0x15181c, 0x8d969e, 0x6b747c, 0xa8322b, 0x2d5c94, 0x1f3d63, 0x3f5a48, 0xb98b52].map((c) => new THREE.Color(c));
const LOUD = [0xd8231f, 0xf2b705, 0x1455d9, 0xf06a12, 0x0f1114, 0xf4f5f7, 0x2f9e44].map((c) => new THREE.Color(c));
const own = (c: number) => [new THREE.Color(c)];
const BUS = new THREE.Color(0x1f9d8b), HULLS = [0x1f4e79, 0xf4f6f8, 0x1a7f8c, 0xa8322b].map((c) => new THREE.Color(c));
/** share: part of the traffic. crew: blue lights, on duty for a third of the time. */
interface Vehicle { model: string; length: number; share: number; paint: THREE.Color[]; crew?: boolean; big?: boolean }
const CARS: Vehicle[] = [
  { model: "car_sedan", length: 4.54, share: 0.22, paint: PAINT }, { model: "car_hatch", length: 3.9, share: 0.19, paint: PAINT }, { model: "car_suv", length: 4.62, share: 0.19, paint: PAINT },
  { model: "car_van", length: 5.2, share: 0.07, paint: PAINT }, { model: "car_taxi", length: 4.54, share: 0.07, paint: own(0xf5b51e) }, { model: "car_pickup", length: 5.2, share: 0.07, paint: PAINT },
  { model: "car_sport", length: 4.4, share: 0.045, paint: LOUD }, { model: "car_super", length: 4.45, share: 0.03, paint: LOUD }, { model: "truck_box", length: 7.2, share: 0.045, paint: PAINT, big: true },
  { model: "car_police", length: 4.54, share: 0.035, paint: own(0xf4f6f8), crew: true }, { model: "car_ambulance", length: 5.2, share: 0.02, paint: own(0xf7f8f9), crew: true }, { model: "truck_fire", length: 8.3, share: 0.015, paint: own(0xc4201a), crew: true, big: true },
];
const WHITE = new THREE.Color(0xf4f5f7), CAPTAIN = 13;
const PICKUP = 5, TRUCK = 8, POLICE = 9, AMBULANCE = 10, FIRE = 11, BUS_LENGTH = 11.66;
/** half of the distance between the lamps in metres */
const LAMPS = 0.62;
const SHIRTS = [0xe8e4da, 0x2f3b4c, 0xb8433a, 0x3c7a8c, 0xd9a441, 0x6b4f7d, 0x4d7a4f, 0x9fb4c7, 0xc97b5a, 0x22262b, 0xd98ca0, 0x2c8f86, 0xf0f0ee, 0x7c2d3b].map((c) => new THREE.Color(c));
const SUITS = [0x232a38, 0x1a1c20, 0x4a4f5a, 0x5b4a3a, 0x33415c].map((c) => new THREE.Color(c));
const PANTS = [0x2b3442, 0x1d2126, 0x59616b, 0x7a6a55, 0x3b4a63, 0x8b8f94, 0x4d2f2f].map((c) => new THREE.Color(c));
/** Models of assets/blender/people.py: name, height in metres, share. */
const PEOPLE: [string, number, number, THREE.Color[]?][] = [
  ["man", 1.8, 0.12], ["suit", 1.82, 0.08, SUITS], ["hoodie", 1.78, 0.08], ["cap", 1.76, 0.07], ["elder", 1.72, 0.06, SUITS], ["woman", 1.68, 0.11], ["bun", 1.7, 0.08], ["pony", 1.67, 0.09], ["bob", 1.69, 0.08],
  ["child", 1.25, 0.06], ["girl", 1.2, 0.05], ["student", 1.74, 0.08], ["worker", 1.79, 0.025], ["officer", 1.82, 0.015],
];
const pick = (r: number, shares: number[]) => { let k = 0; for (let sum = shares[0]; k < shares.length - 1 && r >= sum; sum += shares[++k]); return k; };
const MAX = 420, MOVING = MAX + 40;
const TIER = {
  low: { animals: 0, shops: 0, cars: 0.25, people: 90, near: 9, faces: 4, walk: 26, poles: 0, parked: 0.4, trees: 0 },
  medium: { animals: 18, shops: 30, cars: 0.6, people: 320, near: 22, faces: 7, walk: 44, poles: 34, parked: 0.75, trees: 15 },
  high: { animals: 28, shops: 48, cars: 1, people: 640, near: 34, faces: 12, walk: 60, poles: 52, parked: 1, trees: 26 },
};

/** Lamps of moving cars, four points for each. */
class Beacons {
  readonly points: THREE.Points<THREE.BufferGeometry, THREE.ShaderMaterial>;
  private place = new THREE.BufferAttribute(new Float32Array(MOVING * 12), 3).setUsage(THREE.DynamicDrawUsage);
  private lamp = new THREE.BufferAttribute(new Float32Array(MOVING * 16), 4).setUsage(THREE.DynamicDrawUsage);
  private n = 0;
  constructor() {
    const g = new THREE.BufferGeometry();
    g.setAttribute("position", this.place); g.setAttribute("aLamp", this.lamp);
    this.points = new THREE.Points(g, beaconMaterial());
    this.points.name = "beacons"; this.points.frustumCulled = false; this.points.renderOrder = 3;
  }
  add(x: number, y: number, z: number, dx: number, dz: number, half: number, brake: number) {
    if (this.n + 4 > MOVING * 4) return;
    const side = LAMPS * METRE;
    for (const front of [1, -1]) for (const s of [-side, side]) {
      this.place.array.set([x + dx * half * front - dz * s, y + 0.06, z + dz * half * front + dx * s], this.n * 3);
      this.lamp.array.set([dx * front, dz * front, front > 0 ? 1 : 0, front > 0 ? 1 : 0.75 + 0.6 * brake], this.n * 4);
      this.n++;
    }
  }
  /** Blue light on a roof, visible from all sides. */
  flash(x: number, y: number, z: number, power: number) {
    if (this.n >= MOVING * 4) return;
    this.place.array.set([x, y, z], this.n * 3); this.lamp.array.set([0, 0, 2, power], this.n * 4); this.n++;
  }
  flush(scale: number, dpr: number) {
    const { geometry, material } = this.points;
    geometry.setDrawRange(0, this.n);
    this.points.visible = this.n > 0;
    material.uniforms.uScale.value = scale; material.uniforms.uDpr.value = dpr;
    if (this.n) for (const a of [this.place, this.lamp]) { a.clearUpdateRanges(); a.addUpdateRange(0, this.n * a.itemSize); a.needsUpdate = true; }
    this.n = 0;
  }
  dispose() { this.points.geometry.dispose(); this.points.material.dispose(); }
}

interface Pole { x: number; z: number; dx: number; dz: number; shift: number }
/** Traffic lights stand on the right side before a crossing, lamps on both pavements in turn. */
function poles(layout: Layout, net: Network) {
  const signals: Pole[] = [], lamps: Pole[] = [];
  net.links.forEach((l, i) => {
    const c = net.crossings[l.to], half = l.dx ? c.hz : c.hx, side = half - 0.055;
    if (c.lights) signals.push({ x: l.x + l.dx * (l.length - 0.02) - l.dz * side, z: l.z + l.dz * (l.length - 0.02) + l.dx * side, dx: -l.dx, dz: -l.dz, shift: c.offset + (l.dx ? 0 : CYCLE / 2) });
    for (let s = 1.1 + (i < l.back ? 0 : 1.4); s < l.length - 0.6; s += 2.8) {
      const x = l.x + l.dx * s - l.dz * side, z = l.z + l.dz * s + l.dx * side;
      if (layout.cells[at(Math.floor(x + W / 2), Math.floor(z + D / 2))] === Cell.Road) lamps.push({ x, z, dx: l.dz, dz: -l.dx, shift: 0 });
    }
  });
  return { signals, lamps };
}

interface Haul { x: number; z: number; dx: number; dz: number; long: number; kind: number; shift: number }
/** Trucks between extraction sites and the city: from the gate of a site to the end of its road and back. */
function hauls(built: Props["built"]): Haul[] {
  const roads = built.filter((r) => r.kind === "road"), out: Haul[] = [];
  for (const b of built) {
    if (!b.kind || !isResource(b.kind) || b.disabled || (b.progress ?? 1) < 1) continue;
    const mx = b.x + b.w / 2, mz = b.z + b.d / 2;
    const near = roads.filter((r) => r.x <= b.x + b.w && b.x <= r.x + r.w && r.z <= b.z + b.d && b.z <= r.z + r.d).toSorted((p, q) => Math.max(q.w, q.d) - Math.max(p.w, p.d))[0];
    if (!near) continue;
    const along = near.w > near.d, from = along ? Math.min(near.x + near.w - 0.6, Math.max(near.x + 0.6, mx)) : Math.min(near.z + near.d - 0.6, Math.max(near.z + 0.6, mz)), lo = along ? near.x : near.z, hi = lo + (along ? near.w : near.d), mid = along ? W / 2 : D / 2;
    const to = Math.abs(lo - mid) < Math.abs(hi - mid) ? lo : hi, dir = Math.sign(to - from);
    for (let i = 0; i < (b.kind === "farm" ? 1 : 2); i++) out.push({ x: (along ? from : near.x + 0.5) - W / 2, z: (along ? near.z + 0.5 : from) - D / 2, dx: along ? dir : 0, dz: along ? 0 : dir, long: Math.abs(to - from), kind: b.kind === "farm" ? PICKUP : TRUCK, shift: hash01(b.seed ?? 0, i, 38) });
  }
  return out;
}

interface Props { layout: Layout; congestion: number; crowd: number[]; built: (Pick<SceneBuilding, "x" | "z" | "w" | "d"> & Partial<SceneBuilding>)[] }
/** Cars, buses, parked cars, people, traffic lights and lamps. Their number and speed follow the model, the paths are only a picture. */
export function Street(props: Props) {
  const [models, setModels] = useState<StreetModels | null>(null);
  useEffect(() => {
    let alive = true;
    // Without the file the city simply stays empty of traffic
    streetModels().then((m) => { if (alive) setModels(m); }, () => undefined);
    return () => { alive = false; };
  }, []);
  return models ? <Life {...props} models={models} /> : null;
}

function Life({ layout, congestion, crowd, built, models }: Props & { models: StreetModels }) {
  const winter = useUI((s) => isWinter(s.season));
  const calm = useRef(false);
  useEffect(() => {
    const q = matchMedia("(prefers-reduced-motion: reduce)"), read = () => { calm.current = q.matches; };
    read(); q.addEventListener("change", read);
    return () => q.removeEventListener("change", read);
  }, []);

  const world = useMemo(() => {
    const net = buildNetwork(layout);
    const shares = CARS.map((c) => c.share), kinds = Array.from({ length: MAX }, (_, i) => pick(hash01(i, 21), shares));
    const buses = layout.routes.flatMap((r) => { const route = routeLinks(net, r.points); return route.length ? Array.from({ length: 6 }, (_, i) => ({ size: BUS_LENGTH * METRE, route, at: Math.floor((i * route.length) / 6) })) : []; });
    const traffic = new TrafficModel(net, kinds.map((kind) => ({ size: CARS[kind].length * METRE, kind })), buses);
    const figures = Array.from({ length: TIER.high.people }, (_, i) => pick(hash01(i, 43), PEOPLE.map((p) => p[2])));
    const lines = traffic.cars.filter((c) => c.route).length;
    const places = models.lot_shops ? placesOf(layout, net) : [], { signals, lamps } = poles(layout, net);
    // No lamp stands in a driveway
    const free = lamps.filter((l) => !places.some((p) => p.gates?.some((g) => Math.hypot(g.x - l.x, g.z - l.z) < 0.42)));
    return { net, traffic, lines, figures, places, open: null as string | null, people: new WalkerModel(layout, net, TIER.high.people), signals, lamps: free, posts: free };
  }, [layout, models]);

  // New buildings and roads close parks and parking places
  const parked = useMemo(() => {
    const taken = new Set<number>();
    for (const r of built) for (let z = r.z; z < r.z + r.d; z++) for (let x = r.x; x < r.x + r.w; x++) if (inside(x, z)) taken.add(at(x, z));
    const decor = decorOf(layout, false, (c) => taken.has(c)), sites = new Set(decor.flatMap((d) => d.cells)), { drives, fair, square } = groundsOf(layout);
    world.people.setBlocked((x, z) => taken.has(at(x, z)) || sites.has(at(x, z)));
    const spare = openPlaces(world.places, (c) => taken.has(c)), places = [...spare, ...(models.lot_shops ? playerPlaces(world.net, built, spare) : [])], key = places.map((p) => p.id).join();
    if (world.open !== key) { world.open = key; world.lamps = world.posts.filter((l) => !places.some((p) => p.gates?.some((g) => Math.hypot(g.x - l.x, g.z - l.z) < 0.42))); world.traffic.setPlaces(places); world.people.setPlaces(places); }
    const lots = new Set([...places.flatMap((p) => p.cells), ...sites, ...drives]);
    const shares = CARS.map((c) => c.share);
    const out: { x: number; z: number; dx: number; dz: number; kind: number; paint: number; order: number }[] = [];
    for (const p of places) if (p.kind === "wash") for (const v of vacuums(p)) { const [x, z] = spotOf(p, v, -6.4); out.push({ x, z, dx: -p.dx, dz: -p.dz, kind: pick(hash01(p.seed, v + 9, 64) * 0.7, shares), paint: Math.floor(hash01(p.seed, v + 9, 65) * PAINT.length), order: 0 }); }
    spots.set("wild", wildSpots(layout, (x, z) => taken.has(at(x, z)) || lots.has(at(x, z))));
    for (let z = 0; z < D; z++) for (let x = 0; x < W; x++) {
      if (layout.cells[at(x, z)] !== Cell.Parking || taken.has(at(x, z))) continue;
      for (let i = 0; i < 3; i++) if (hash01(x, z, i, 31) < 0.62)
        out.push({ x: x + (i + 0.52) / 3 - W / 2, z: z + 0.36 - D / 2, dx: 0, dz: hash01(x, z, i, 32) < 0.7 ? -1 : 1, kind: pick(hash01(x, z, i, 33) * 0.88, shares), paint: Math.floor(hash01(x, z, i, 34) * PAINT.length), order: hash01(x, z, i, 35) });
    }
    // Public parking
    for (const d of decor) if (d.id.startsWith("lot")) lotBays().forEach(([px, pz, turn], i) => {
      if (hash01(d.seed, i, 51) > 0.72) return;
      const a = (d.rot * Math.PI) / 2, cos = Math.cos(a), sin = Math.sin(a);
      out.push({ x: d.x + d.w / 2 - W / 2 + px * cos + pz * sin, z: d.z + d.d / 2 - D / 2 - px * sin + pz * cos, dx: Math.sin(a + turn), dz: Math.cos(a + turn), kind: pick(hash01(d.seed, i, 52) * 0.88, shares), paint: Math.floor(hash01(d.seed, i, 53) * PAINT.length), order: 0.6 * hash01(d.seed, i, 54) });
    });
    // Crews wait beside their stations, others stand on the marked places of a building. Places are in the frame of the building, like its parts.
    const crews: Partial<Record<string, [number, number, number, number][]>> = { police: [[POLICE, -0.45, 0.8, 0], [POLICE, 0.1, 0.8, 0]], warehouse: [[TRUCK, -0.62, 1.02, 0], [TRUCK, 0.48, 1.02, 0]], factory: [[TRUCK, 0.42, 1.24, 0]], fire: [[FIRE, -0.4, 0.88, Math.PI / 2]], hospital: [[AMBULANCE, 0.05, 1.45, Math.PI / 2]] }, yards: Yard[] = [];
    for (const b of built) {
      if (!b.kind || (b.progress ?? 1) < 1) continue;
      if (b.kind === "school" && !b.disabled) yards.push({ ...b, rot: b.rot ?? 0, seed: b.seed ?? 0 });
      // A car on the driveway of a house, see houses.ts
      if (b.kind === "house" && b.variant === 1 && hash01(b.seed ?? 0, 39) < 0.75) {
        const a = ((b.rot ?? 0) * Math.PI) / 2, side = hash01(b.seed!, 3) < 0.5 ? 1 : -1, px = 0.58 * side, pz = 0.62;
        out.push({ x: b.x + b.w / 2 - W / 2 + px * Math.cos(a) + pz * Math.sin(a), z: b.z + b.d / 2 - D / 2 - px * Math.sin(a) + pz * Math.cos(a), dx: Math.sin(a), dz: Math.cos(a), kind: pick(hash01(b.seed!, 40) * 0.88, shares), paint: Math.floor(hash01(b.seed!, 41) * PAINT.length), order: 0 });
      }
      const seed = b.seed ?? 0, own = b.disabled ? [] : bays(b.kind, b.variant ?? 0).map(([x, z, turn], i) => [pick(hash01(seed, i, 36) * 0.88, shares), x, z, turn] as const).filter((_, i) => hash01(seed, i, 42) < 0.74);
      for (const [kind, px, pz, turn] of [...((!b.disabled && crews[b.kind]) || []), ...own]) {
        const a = ((b.rot ?? 0) * Math.PI) / 2, cos = Math.cos(a), sin = Math.sin(a);
        out.push({ x: b.x + b.w / 2 - W / 2 + px * cos + pz * sin, z: b.z + b.d / 2 - D / 2 - px * sin + pz * cos, dx: Math.sin(a + turn), dz: Math.cos(a + turn), kind, paint: Math.floor(hash01(seed, Math.round(px * 100), 37) * PAINT.length), order: 0 });
      }
    }
    const open = (id: string) => decor.some((d) => d.id === id), parks: Yard[] = [...decor.filter((d) => d.id.startsWith("play")), ...built.filter((b) => b.kind === "park" && (b.progress ?? 1) >= 1).map((b) => ({ ...b, rot: b.rot ?? 0, seed: b.seed ?? 0 }))];
    return { yards, parks, fair: open("fair") ? fair : null, square: open("square") ? square : null, cars: out, key, places, hauls: hauls(built), home: habitat(layout, (c) => taken.has(c) || lots.has(c), world.lamps) };
  }, [built, layout, world, models]);
  // Every month gives a new list, the pictures change only with the names in it
  // eslint-disable-next-line react-hooks/exhaustive-deps
  const open = useMemo(() => parked.places, [parked.key, world]);
  const idle = useMemo(() => open.flatMap(guests), [open]);
  useEffect(() => () => { spots.delete("wild"); nearTrees.value = 0; }, []);

  const draw = useMemo(() => {
    const vehicle = vehicleMaterial(), person = personMaterial(), pole = poleMaterial(), flat = groundMaterial(), leaf = leafMaterial();
    const square = new THREE.PlaneGeometry(1, 1).rotateX(-Math.PI / 2), rock = rockGeometry();
    const cars = CARS.map((k) => new Batch(k.model, models[k.model], vehicle, 150)), bus = new Batch("bus", models.bus, vehicle, 60);
    const far = new Batch("car_far", models.car_far, vehicle, 1400), bigFar = new Batch("truck_far", models.truck_far, vehicle, 200), busFar = new Batch("bus_far", models.bus_far, vehicle, 60);
    const crewOf = Array.from({ length: BOATS }, (_, i) => aboard(i, i === 1));
    const boats = ["boat_motor", "boat_ferry"].map((k) => new Batch(k, models[k], vehicle, 4));
    const people = PEOPLE.map(([k]) => new Batch("person_" + k, models["person_" + k], person, 160, true)), peopleFar = new Batch("person_far", models.person_far, person, TIER.high.people + 360, true);
    const trees = TREES.map((k, i) => new Batch(k, models[k] ?? rock, leaf, i >= Tree.Shrub ? 3000 : 900));
    const signals = new Batch("signal", models.signal, pole, world.signals.length), lamps = new Batch("lamp", models.lamp, pole, world.lamps.length);
    const ground = new Batch("ground", square, flat, 3600);
    const all = [ground, ...cars, bus, far, bigFar, busFar, ...boats, ...people, peopleFar, signals, lamps, ...trees], group = new THREE.Group();
    const beacons = new Beacons(), shops = new Shops(models), animals = models.person_angler_sit ? new Animals(models, layout) : null, fun = new Fun(models);
    const anglers = animals ? ["person_angler", "person_angler_sit"].map((k) => new Batch(k, models[k], person, 5, true)) : [];
    all.push(...anglers);
    group.add(...all.map((b) => b.mesh), beacons.points, shops.group, fun.group);
    if (animals) group.add(animals.group);
    ground.mesh.renderOrder = 1;
    return { crewOf, cars, bus, far, bigFar, busFar, boats, people, peopleFar, signals, lamps, trees, ground, beacons, shops, fun, animals, anglers, all, group, dispose() { fun.dispose(); beacons.dispose(); shops.dispose(); animals?.dispose(); for (const b of all) b.dispose(); for (const m of [vehicle, person, pole, flat, leaf]) m.dispose(); square.dispose(); rock.dispose(); } };
  }, [models, world, layout]);
  useEffect(() => () => draw.dispose(), [draw]);
  useEffect(() => draw.shops.open(open), [draw, open]);
  const { fair, square } = parked;
  useEffect(() => draw.fun.open(fair, square, winter), [draw, fair, square, winter]);

  const scratch = useMemo(() => ({ frustum: new THREE.Frustum(), matrix: new THREE.Matrix4(), sphere: new THREE.Sphere(), look: new THREE.Vector3(), focus: { x: 0, z: 0, radius: 20 } as Focus, washing: new Set<Place>(), pumps: [] as { x: number; z: number; dx: number; dz: number; id: number }[] }), []);
  useFrame(({ camera, gl }, raw) => {
    const { traffic, people } = world, tier = useUI.getState().tier, q = TIER[tier], night = uniforms.uNight.value, { frustum, sphere, look, focus, washing, pumps } = scratch;
    const dt = calm.current ? 0 : Math.min(raw, 0.05), share = Math.min(1, 0.3 + congestion / 70);
    const running = world.lines + Math.floor(MAX * share * q.cars * (1 - 0.35 * night));
    traffic.step(dt, Math.max(0.4, 1.2 - congestion / 110), Math.min(running, traffic.cars.length));
    streetTime.value = traffic.time % (CYCLE * 1000);

    // Point on the ground in the middle of the view
    camera.getWorldDirection(look);
    const reach = Math.min(90, camera.position.y / Math.max(0.05, -look.y));
    focus.x = camera.position.x + look.x * reach; focus.z = camera.position.z + look.z * reach; focus.radius = Math.min(30, Math.max(9, reach * 0.6));
    const walking = reach < q.walk;
    if (walking) people.step(dt, traffic.time, focus, crowd, Math.floor(q.people * Math.min(1, (focus.radius / 24) ** 1.6) * (1 - 0.45 * night)), traffic.busy); else { traffic.busy.fill(0); people.leaveGates(); }

    frustum.setFromProjectionMatrix(scratch.matrix.multiplyMatrices(camera.projectionMatrix, camera.matrixWorldInverse));
    const seen = (x: number, z: number, r: number) => { sphere.center.set(x, 0.1, z); sphere.radius = r; return frustum.intersectsSphere(sphere); };
    const eye = camera.position, away = (x: number, z: number) => Math.hypot(x - eye.x, eye.y, z - eye.z);
    // Bridges are a little higher than the streets
    const lift = (x: number, z: number) => {
      for (const b of layout.bridges) if (Math.abs(x + W / 2 - b.x - b.w / 2) < 1.1) { const d = Math.min(z + D / 2 - b.from, b.to - z - D / 2); if (d > -0.4) return 0.064 * Math.min(1, (d + 0.4) / 0.4); }
      return 0;
    };
    const { ground } = draw;
    const vehicle = (x: number, z: number, dx: number, dz: number, kind: number, paint: THREE.Color, brake: number, lights: boolean, duty = false, floor = 0, snow = 0) => {
      const v = kind < 0 ? null : CARS[kind], size = !v || v.big ? 1.4 : 0.8;
      if (!seen(x, z, lights ? size + 0.9 : size)) return;
      const d = away(x, z), y = floor || lift(x, z), near = v ? draw.cars[kind] : draw.bus, rough = !v ? draw.busFar : v.big ? draw.bigFar : draw.far, length = (v?.length ?? BUS_LENGTH) * METRE;
      (d < q.near && !near.full ? near : rough).add(x, y, z, dx, dz, METRE, paint, lights ? brake : 0, duty ? 1 : 0, snow);
      if (lights && night > 0.05) draw.beacons.add(x, y, z, dx, dz, length / 2, brake);
      if (duty && night > 0.05) draw.beacons.flash(x, y + (v!.big ? 0.27 : 0.16), z, (streetTime.value * 1.4) % 1 < 0.5 ? 1.5 : 0.25);
      // The square reaches from the rear of the car to the end of the beams
      if (d < 75) { const long = length * 2.9; ground.add(x + dx * long * 0.32, y + 0.006, z + dz * long * 0.32, dx, dz, size > 1 ? 0.62 : 0.46, null, 0.42 * (1 - 0.5 * night), lights ? 0.9 : 0, 1, 0, null, long); }
    };
    washing.clear(); pumps.length = 0;
    if (night > 0.03 && q.poles) for (const l of world.lamps) if (seen(l.x, l.z, 1.2)) ground.add(l.x + l.dx * 0.18, 0.004, l.z + l.dz * 0.18, 0, 1, 2.3, null, 0, 0.5);
    for (let i = 0; i < Math.min(running, traffic.cars.length); i++) {
      const car = traffic.cars[i], p = traffic.pose(car);
      if (car.route) { vehicle(p.x, p.z, p.dx, p.dz, -1, BUS, Number(car.brake), true); continue; }
      const v = CARS[car.kind];
      vehicle(p.x, p.z, p.dx, p.dz, car.kind, v.paint[i % v.paint.length], Number(car.brake), true, v.crew && !car.visit && Math.floor(traffic.time / 30 + i * 0.37) % 3 === 0, car.visit ? BASE + 0.03 * METRE : 0);
      if (car.visit && away(p.x, p.z) < q.shops) {
        const { place, rest } = car.visit, x = ((p.x - place.x) * place.dz - (p.z - place.z) * place.dx) / METRE, y = -((p.x - place.x) * place.dx + (p.z - place.z) * place.dz) / METRE;
        if (place.kind === "wash" && Math.abs(y - 5) < 0.8 && x > -7 && x < 7) { washing.add(place); draw.shops.foam(place, x, p); }
        // The driver fills up between the car and the pump
        if (place.kind === "fuel" && rest > 0.4) { const side = y < -1 ? -2.75 : 0.25, [fx, fz] = spotOf(place, x + 0.7, side), s = side < -1 ? -1 : 1; pumps.push({ x: fx, z: fz, dx: place.dx * s, dz: place.dz * s, id: i }); }
      }
    }
    for (const c of parked.cars) if (c.order < q.parked && away(c.x, c.z) < 80) { const { paint } = CARS[c.kind]; vehicle(c.x, c.z, c.dx, c.dz, c.kind, paint[c.paint % paint.length], 0, false, false, 0, 0.35 + 0.65 * c.order); }

    for (const h of parked.hauls) {
      // There, a pause in the city, back, a pause at the site
      const drive = h.long / 0.75, u = (traffic.time + h.shift * 97) % (2 * drive + 16), back = u > drive + 6;
      if ((u > drive && u < drive + 6) || u > 2 * drive + 6) continue;
      const s = back ? h.long - (u - drive - 6) * 0.75 : u * 0.75, sign = back ? -1 : 1, dx = h.dx * sign, dz = h.dz * sign;
      vehicle(h.x + h.dx * s - dz * 0.2, h.z + h.dz * s + dx * 0.2, dx, dz, h.kind, CARS[h.kind].paint[Math.floor(h.shift * 9) % CARS[h.kind].paint.length], 0, true);
    }

    // Visitors of the fun fair and of the square, pupils, guests on boats. id decides how they look.
    const looks = (id: number, child: boolean) => {
      const kind = child ? 9 + Math.floor(hash01(id, 46) * 3) : Math.floor(hash01(id, 46) * 9), [, height, , wear] = PEOPLE[kind], shirts = wear ?? SHIRTS;
      return { kind, tall: height / 1.76, shirt: shirts[Math.floor(hash01(id, 44) * shirts.length)], pants: PANTS[Math.floor(hash01(id, 45) * PANTS.length)], skin: hash01(id, 41) };
    };
    const crowdReach = q.faces * 2.4, walk = (p: Person) => {
      const d = away(p.x, p.z);
      if (d > crowdReach * 1.6 + 6 || !seen(p.x, p.z, 0.2)) return;
      const l = looks(p.id, p.child ?? false), near = d < q.faces && !draw.people[l.kind].full;
      (near ? draw.people[l.kind] : draw.peopleFar).add(p.x, p.y, p.z, p.dx, p.dz, METRE * (near ? 1 : l.tall), l.shirt, p.phase, p.moving, l.skin, near ? l.tall : 1, l.pants);
      if (d < 26) ground.add(p.x, p.y + 0.004, p.z, 0, 1, 0.11, null, 0.36 * (1 - 0.5 * night));
    };
    const view: FunView = {
      away, seen, night, range: crowdReach, walk,
      ride: (seat, id, child) => {
        const l = looks(id, child), e = seat.elements, near = away(e[12], e[14]) < q.faces && !draw.people[l.kind].full;
        (near ? draw.people[l.kind] : draw.peopleFar).place(seat, l.shirt, Math.PI / 2, 2, l.skin, near ? l.tall : 1, l.pants);
      },
      light: (x, z, size, power) => ground.add(x, 0.034, z, 0, 1, size, null, 0, power),
    };
    for (let i = 0; i < BOATS; i++) {
      const b = boatAt(layout, i, traffic.time), long = (b.ferry ? 11.5 : 4.25) * METRE;
      wakes.value[i].set(b.x + b.dir * long * b.grow, b.grow, b.dir, calm.current ? 0 : 2 * long);
      if (seen(b.x, b.z, 1.4)) draw.boats[Number(b.ferry)].add(b.x, -0.55 + 0.008 * Math.sin(traffic.time * 1.3 + i), b.z, Math.sin(b.turn), Math.cos(b.turn), METRE * b.grow, HULLS[i]);
      if (b.grow < 1 || away(b.x, b.z) > crowdReach * 1.7 + 4 || !seen(b.x, b.z, 1.4)) continue;
      const fx = Math.sin(b.turn), fz = Math.cos(b.turn), height = -0.55 + 0.008 * Math.sin(traffic.time * 1.3 + i);
      for (const p of draw.crewOf[i]) {
        const l = looks(p.id, !p.captain && p.sits && hash01(p.id, 602) < 0.25), kind = p.captain ? CAPTAIN : l.kind, x = b.x + (p.x * fz - p.y * fx) * METRE, z = b.z + (-p.x * fx - p.y * fz) * METRE, near = away(x, z) < q.faces && !draw.people[kind].full, turn = b.turn + p.look + (p.sits ? 0 : 0.35 * Math.sin(traffic.time * 0.25 + p.id));
        (near ? draw.people[kind] : draw.peopleFar).add(x, height + (p.floor - (p.sits ? 0.36 : 0)) * METRE, z, Math.sin(turn), Math.cos(turn), METRE * (near ? 1 : l.tall), p.captain ? WHITE : l.shirt, p.sits ? Math.PI / 2 : 0, p.sits ? 2 : 0, l.skin, near ? l.tall : 1, l.pants);
      }
    }

    // Detailed trees, bushes and stones around the camera
    nearTrees.value = q.trees;
    if (q.trees && eye.y < q.trees) for (const list of spots.values()) for (const t of list) {
      const dx = t.x - eye.x, dz = t.z - eye.z, flat2 = dx * dx + dz * dz;
      if (flat2 > q.trees * q.trees || t.order >= planted.share) continue;
      const d = Math.sqrt(flat2 + (t.y - eye.y) ** 2);
      if (d >= q.trees || !seen(t.x, t.z, 1.3 + t.y)) continue;
      const small = t.kind >= Tree.Shrub, grow = small ? Math.min(1, (q.trees - d) / (q.trees * 0.25)) : 1, unit = t.kind === Tree.Rock ? 1 : METRE;
      const model = t.kind === Tree.Shrub ? 12 : 1;
      draw.trees[t.kind].put(t.x, t.y, t.z, t.turn, t.s * grow * unit * model, t.h * grow * unit * model, t.color, small ? 0 : t.x * 3 + t.z);
    }

    if (walking) for (let i = 0; i < people.walkers.length; i++) {
      const w = people.walkers[i];
      if (!w.active || w.inside > 0 || !seen(w.x, w.z, 0.2)) continue;
      const d = away(w.x, w.z), kind = world.figures[i], [, height, , wear] = PEOPLE[kind], batch = draw.people[kind], tall = height / 1.76, y = w.errand?.phase ? w.errand.door.y : lift(w.x, w.z);
      // Nobody pops up: figures grow and shrink at the rim of the circle
      const rim = Math.min(1, Math.max(0, (focus.radius * 1.04 - Math.hypot(w.x - focus.x, w.z - focus.z)) / (focus.radius * 0.1)));
      if (rim <= 0) continue;
      const dx = Math.sin(w.heading), dz = Math.cos(w.heading), shirts = wear ?? SHIRTS, shirt = shirts[Math.floor(hash01(i, 44) * shirts.length)], pants = PANTS[Math.floor(hash01(i, 45) * PANTS.length)], skin = hash01(i, 41);
      if (d < q.faces && !batch.full) batch.add(w.x, y, w.z, dx, dz, METRE * w.size * rim, shirt, w.phase, w.moving, skin, tall, pants);
      else draw.peopleFar.add(w.x, y, w.z, dx, dz, METRE * w.size * tall * rim, shirt, w.phase, w.moving, skin, 1, pants);
      if (d < 34) ground.add(w.x, y + 0.006, w.z, 0, 1, 0.11 * rim, null, 0.4 * (1 - 0.5 * night));
    }
    // Guests who sit or stand at the businesses
    const stand = (g: { x: number; z: number; dx: number; dz: number; id: number }, y: number, kind: number, sits: boolean) => {
      const d = away(g.x, g.z);
      if (d > q.faces * 3.2 || !seen(g.x, g.z, 0.2)) return;
      const [, height, , wear] = PEOPLE[kind], shirts = wear ?? SHIRTS, tall = height / 1.76, shirt = shirts[Math.floor(hash01(g.id, 44) * shirts.length)], pants = PANTS[Math.floor(hash01(g.id, 45) * PANTS.length)], near = d < q.faces && !draw.people[kind].full;
      (near ? draw.people[kind] : draw.peopleFar).add(g.x, y - (sits ? 0.36 * METRE : 0), g.z, g.dx, g.dz, METRE * (near ? 1 : tall), shirt, sits ? Math.PI / 2 : 0, sits ? 2 : 0, hash01(g.id, 41), near ? tall : 1, pants);
      if (!sits) ground.add(g.x, y + 0.006, g.z, 0, 1, 0.11, null, 0.4 * (1 - 0.5 * night));
    };
    if (walking && q.shops) {
      for (const g of idle) if (g.order < 0.8 - 0.35 * night || !g.sits) stand(g, g.y, g.kind, g.sits);
      for (const g of pumps) stand(g, BASE + 0.03 * METRE, g.id % 5, false);
    }
    draw.fun.frame(traffic.time, view);
    if (draw.fun.changed) { draw.fun.changed = false; gl.shadowMap.needsUpdate = true; }
    if (walking) {
      const close = (y: Yard) => { const x = y.x + y.w / 2 - W / 2, z = y.z + y.d / 2 - D / 2; return away(x, z) < crowdReach * 1.6 + 6 && seen(x, z, 2.6); };
      // At night the school is closed and the playgrounds are empty
      if (night < 0.6) { for (const y of parked.yards) if (close(y)) pupilsOf(y, traffic.time, walk); for (const y of parked.parks) if (close(y)) playersOf(y, traffic.time, walk); }
    }
    draw.shops.frame(dt, q.shops, away, seen, ground, (p) => washing.has(p));
    if (draw.shops.changed) { draw.shops.changed = false; gl.shadowMap.needsUpdate = true; }
    if (draw.animals) {
      draw.animals.frame(dt, traffic.time, focus, parked.home, { eye, away, seen, night, range: q.animals }, ground);
      parked.home.anglers.forEach((a, i) => {
        if (away(a.x, a.z) > q.animals || !seen(a.x, a.z, 0.8)) return;
        const sits = i % 2, id = 900 + i;
        draw.anglers[sits].add(a.x, -sits * 0.36 * METRE, a.z, a.dx, a.dz, METRE, SHIRTS[Math.floor(hash01(id, 44) * SHIRTS.length)], 0, sits * 2, hash01(id, 41), 1, PANTS[Math.floor(hash01(id, 45) * PANTS.length)]);
        ground.add(a.x, 0.006, a.z, 0, 1, 0.12, null, 0.4 * (1 - 0.5 * night));
      });
    }
    if (q.poles) {
      for (const s of world.signals) if (away(s.x, s.z) < q.poles && seen(s.x, s.z, 0.5)) draw.signals.add(s.x, 0, s.z, s.dx, s.dz, METRE, null, s.shift, 1);
      for (const l of world.lamps) if (away(l.x, l.z) < q.poles && seen(l.x, l.z, 0.8)) draw.lamps.add(l.x, 0, l.z, l.dx, l.dz, METRE, null);
    }
    for (const b of draw.all) b.flush();
    draw.beacons.flush(gl.domElement.height * camera.projectionMatrix.elements[5] * 0.5, gl.getPixelRatio());
  });
  return <primitive object={draw.group} />;
}
