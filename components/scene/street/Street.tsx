"use client";
import { useEffect, useMemo, useRef, useState } from "react";
import * as THREE from "three";
import { useFrame } from "@react-three/fiber";
import { at, Cell, D, W, type Layout } from "@/sim/layout";
import { hash01 } from "@/sim/rng";
import { useUI } from "@/lib/ui";
import { uniforms } from "../materials";
import { beaconMaterial, groundMaterial, METRE, personMaterial, poleMaterial, streetModels, streetTime, vehicleMaterial, type StreetModels } from "./models";
import { buildNetwork, CYCLE, routeLinks, TrafficModel, type Network } from "./network";
import { WalkerModel, type Focus } from "./walkers";

const PAINT = [0xf1f3f5, 0xdfe3e6, 0x20252b, 0x15181c, 0x8d969e, 0x6b747c, 0xa8322b, 0x2d5c94, 0x1f3d63, 0x3f5a48, 0xb98b52].map((c) => new THREE.Color(c));
const TAXI = new THREE.Color(0xf5b51e), BUS = new THREE.Color(0x1f9d8b);
const SHIRTS = [0xe8e4da, 0x2f3b4c, 0xb8433a, 0x3c7a8c, 0xd9a441, 0x6b4f7d, 0x4d7a4f, 0x9fb4c7, 0xc97b5a, 0x22262b].map((c) => new THREE.Color(c));
const PANTS = [0x2b3442, 0x1d2126, 0x59616b, 0x7a6a55, 0x3b4a63, 0x8b8f94].map((c) => new THREE.Color(c));
const CARS = ["car_sedan", "car_hatch", "car_suv", "car_van", "car_taxi"] as const;
/** half of the distance between the lamps in metres */
const LAMPS = 0.62;
const LENGTH: Record<string, number> = { car_sedan: 4.54, car_hatch: 3.9, car_suv: 4.62, car_van: 5.2, car_taxi: 4.54, bus: 11.66 };
const PEOPLE = ["person_man", "person_woman", "person_child", "person_student"] as const;
const TALL = [1.8 / 1.76, 1.68 / 1.76, 1.25 / 1.76, 1.74 / 1.76];
const MAX = 420, MOVING = MAX + 40;
const TIER = {
  low: { cars: 0.25, people: 90, near: 9, walk: 26, poles: 0, parked: 0.4 },
  medium: { cars: 0.6, people: 320, near: 22, walk: 44, poles: 34, parked: 0.75 },
  high: { cars: 1, people: 640, near: 34, walk: 60, poles: 52, parked: 1 },
};

/** Instances of one model that are written anew in every frame. */
class Batch {
  readonly mesh: THREE.InstancedMesh;
  readonly state: THREE.InstancedBufferAttribute;
  readonly pants: THREE.InstancedBufferAttribute | null = null;
  n = 0;
  constructor(name: string, geometry: THREE.BufferGeometry, material: THREE.Material, readonly size: number, pants = false) {
    const g = new THREE.BufferGeometry();
    g.setIndex(geometry.index);
    for (const [name, a] of Object.entries(geometry.attributes)) g.setAttribute(name, a);
    this.state = new THREE.InstancedBufferAttribute(new Float32Array(size * 4), 4);
    g.setAttribute("aState", this.state);
    if (pants) g.setAttribute("aPants", (this.pants = new THREE.InstancedBufferAttribute(new Float32Array(size * 3), 3)));
    this.mesh = new THREE.InstancedMesh(g, material, size);
    this.mesh.name = name;
    this.mesh.instanceColor = new THREE.InstancedBufferAttribute(new Float32Array(size * 3).fill(1), 3);
    this.mesh.frustumCulled = false;
    for (const a of this.buffers()) a.setUsage(THREE.DynamicDrawUsage);
  }
  private buffers() { return [this.mesh.instanceMatrix, this.mesh.instanceColor!, this.state, ...(this.pants ? [this.pants] : [])]; }
  get full() { return this.n >= this.size; }
  /** The model looks along (dx, dz). */
  add(x: number, y: number, z: number, dx: number, dz: number, scale: number, color: THREE.Color | null, a = 0, b = 0, c = 0, d = 0, pants: THREE.Color | null = null, long = scale) {
    if (this.full) return;
    const i = this.n++;
    this.mesh.instanceMatrix.array.set([dz * scale, 0, -dx * scale, 0, 0, scale, 0, 0, dx * long, 0, dz * long, 0, x, y, z, 1], i * 16);
    if (color) color.toArray(this.mesh.instanceColor!.array, i * 3);
    this.state.array.set([a, b, c, d], i * 4);
    if (pants) pants.toArray(this.pants!.array, i * 3);
  }
  flush() {
    this.mesh.count = this.n;
    this.mesh.visible = this.n > 0;
    if (this.n) for (const b of this.buffers()) { b.clearUpdateRanges(); b.addUpdateRange(0, this.n * b.itemSize); b.needsUpdate = true; }
    this.n = 0;
  }
  dispose() {
    // Shared attributes belong to the loaded models. Without them only the buffers of this batch are released.
    this.mesh.geometry.dispose(); this.mesh.dispose();
  }
}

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

interface Props { layout: Layout; congestion: number; crowd: number[]; built: { x: number; z: number; w: number; d: number }[] }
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
  const calm = useRef(false);
  useEffect(() => {
    const q = matchMedia("(prefers-reduced-motion: reduce)"), read = () => { calm.current = q.matches; };
    read(); q.addEventListener("change", read);
    return () => q.removeEventListener("change", read);
  }, []);

  const world = useMemo(() => {
    const net = buildNetwork(layout);
    const kinds = Array.from({ length: MAX }, (_, i) => { const r = hash01(i, 21); return r < 0.3 ? 0 : r < 0.54 ? 1 : r < 0.8 ? 2 : r < 0.9 ? 3 : 4; });
    const buses = layout.routes.flatMap((r) => { const route = routeLinks(net, r.points); return route.length ? Array.from({ length: 6 }, (_, i) => ({ size: LENGTH.bus * METRE, route, at: Math.floor((i * route.length) / 6) })) : []; });
    const traffic = new TrafficModel(net, kinds.map((k) => ({ size: LENGTH[CARS[k]] * METRE })), buses);
    const lines = traffic.cars.filter((c) => c.route).length;
    return { net, traffic, lines, people: new WalkerModel(layout, net, TIER.high.people), ...poles(layout, net) };
  }, [layout]);

  // New buildings and roads close parks and parking places
  const parked = useMemo(() => {
    const taken = new Set<number>();
    for (const r of built) for (let z = r.z; z < r.z + r.d; z++) for (let x = r.x; x < r.x + r.w; x++) taken.add(at(x, z));
    world.people.setBlocked((x, z) => taken.has(at(x, z)));
    const out: { x: number; z: number; dir: number; kind: number; paint: number; order: number }[] = [];
    for (let z = 0; z < D; z++) for (let x = 0; x < W; x++) {
      if (layout.cells[at(x, z)] !== Cell.Parking || taken.has(at(x, z))) continue;
      for (let i = 0; i < 3; i++) if (hash01(x, z, i, 31) < 0.62)
        out.push({ x: x + (i + 0.52) / 3 - W / 2, z: z + 0.36 - D / 2, dir: hash01(x, z, i, 32) < 0.7 ? -1 : 1, kind: Math.floor(hash01(x, z, i, 33) * 3), paint: Math.floor(hash01(x, z, i, 34) * PAINT.length), order: hash01(x, z, i, 35) });
    }
    return out;
  }, [built, layout, world]);

  const draw = useMemo(() => {
    const vehicle = vehicleMaterial(), person = personMaterial(), pole = poleMaterial(), flat = groundMaterial();
    const square = new THREE.PlaneGeometry(1, 1).rotateX(-Math.PI / 2);
    const cars = CARS.map((k) => new Batch(k, models[k], vehicle, 150)), bus = new Batch("bus", models.bus, vehicle, 60), far = new Batch("car_far", models.car_far, vehicle, 1400), busFar = new Batch("bus_far", models.bus_far, vehicle, 60);
    const people = PEOPLE.map((k) => new Batch(k, models[k], person, 260, true)), peopleFar = new Batch("person_far", models.person_far, person, TIER.high.people, true);
    const signals = new Batch("signal", models.signal, pole, world.signals.length), lamps = new Batch("lamp", models.lamp, pole, world.lamps.length);
    const ground = new Batch("ground", square, flat, 3600);
    const all = [ground, ...cars, bus, far, busFar, ...people, peopleFar, signals, lamps], group = new THREE.Group();
    const beacons = new Beacons();
    group.add(...all.map((b) => b.mesh), beacons.points);
    ground.mesh.renderOrder = 1;
    return { cars, bus, far, busFar, people, peopleFar, signals, lamps, ground, beacons, all, group, dispose() { beacons.dispose(); for (const b of all) b.dispose(); for (const m of [vehicle, person, pole, flat]) m.dispose(); square.dispose(); } };
  }, [models, world]);
  useEffect(() => () => draw.dispose(), [draw]);

  const scratch = useMemo(() => ({ frustum: new THREE.Frustum(), matrix: new THREE.Matrix4(), sphere: new THREE.Sphere(), look: new THREE.Vector3(), focus: { x: 0, z: 0, radius: 20 } as Focus }), []);
  useFrame(({ camera, gl }, raw) => {
    const { traffic, people } = world, tier = useUI.getState().tier, q = TIER[tier], night = uniforms.uNight.value, { frustum, sphere, look, focus } = scratch;
    const dt = calm.current ? 0 : Math.min(raw, 0.05), share = Math.min(1, 0.3 + congestion / 70);
    const running = world.lines + Math.floor(MAX * share * q.cars * (1 - 0.35 * night));
    traffic.step(dt, Math.max(0.4, 1.2 - congestion / 110), Math.min(running, traffic.cars.length));
    streetTime.value = traffic.time % (CYCLE * 1000);

    // Point on the ground in the middle of the view
    camera.getWorldDirection(look);
    const reach = Math.min(90, camera.position.y / Math.max(0.05, -look.y));
    focus.x = camera.position.x + look.x * reach; focus.z = camera.position.z + look.z * reach; focus.radius = Math.min(30, Math.max(9, reach * 0.6));
    const walking = reach < q.walk;
    if (walking) people.step(dt, traffic.time, focus, crowd, Math.floor(q.people * Math.min(1, (focus.radius / 24) ** 1.6) * (1 - 0.45 * night)), traffic.busy); else traffic.busy.fill(0);

    frustum.setFromProjectionMatrix(scratch.matrix.multiplyMatrices(camera.projectionMatrix, camera.matrixWorldInverse));
    const seen = (x: number, z: number, r: number) => { sphere.center.set(x, 0.1, z); sphere.radius = r; return frustum.intersectsSphere(sphere); };
    const eye = camera.position, away = (x: number, z: number) => Math.hypot(x - eye.x, eye.y, z - eye.z);
    // Bridges are a little higher than the streets
    const lift = (x: number, z: number) => {
      for (const b of layout.bridges) if (Math.abs(x + W / 2 - b.x - b.w / 2) < 1.1) { const d = Math.min(z + D / 2 - b.from, b.to - z - D / 2); if (d > -0.4) return 0.064 * Math.min(1, (d + 0.4) / 0.4); }
      return 0;
    };
    const { ground } = draw;
    const vehicle = (x: number, z: number, dx: number, dz: number, kind: number, paint: THREE.Color, brake: number, lights: boolean) => {
      const size = kind < 0 ? 1.4 : 0.8;
      if (!seen(x, z, lights ? size + 0.9 : size)) return;
      const d = away(x, z), y = lift(x, z), near = kind < 0 ? draw.bus : draw.cars[kind], rough = kind < 0 ? draw.busFar : draw.far, length = LENGTH[kind < 0 ? "bus" : CARS[kind]] * METRE;
      (d < q.near && !near.full ? near : rough).add(x, y, z, dx, dz, METRE, paint, lights ? brake : 0);
      if (lights && night > 0.05) draw.beacons.add(x, y, z, dx, dz, length / 2, brake);
      // The square reaches from the rear of the car to the end of the beams
      if (d < 75) { const long = length * 2.9; ground.add(x + dx * long * 0.32, y + 0.006, z + dz * long * 0.32, dx, dz, kind < 0 ? 0.62 : 0.46, null, 0.42 * (1 - 0.5 * night), lights ? 0.9 : 0, 1, 0, null, long); }
    };
    if (night > 0.03 && q.poles) for (const l of world.lamps) if (seen(l.x, l.z, 1.2)) ground.add(l.x + l.dx * 0.18, 0.004, l.z + l.dz * 0.18, 0, 1, 2.3, null, 0, 0.5);
    for (let i = 0; i < Math.min(running, traffic.cars.length); i++) {
      const car = traffic.cars[i], p = traffic.pose(car);
      if (car.route) { vehicle(p.x, p.z, p.dx, p.dz, -1, BUS, Number(car.brake), true); continue; }
      const kind = CARS.findIndex((k) => Math.abs(LENGTH[k] * METRE - car.size) < 1e-6), taxi = kind === 0 && i % 7 === 0;
      vehicle(p.x, p.z, p.dx, p.dz, taxi ? 4 : kind, taxi ? TAXI : PAINT[i % PAINT.length], Number(car.brake), true);
    }
    for (const c of parked) if (c.order < q.parked && away(c.x, c.z) < 80) vehicle(c.x, c.z, 0, c.dir, c.kind, PAINT[c.paint], 0, false);

    if (walking) for (let i = 0; i < people.walkers.length; i++) {
      const w = people.walkers[i];
      if (!w.active || !seen(w.x, w.z, 0.2)) continue;
      const d = away(w.x, w.z), kind = i % 11 === 0 ? 2 : i % 5 === 0 ? 3 : i % 2, batch = draw.people[kind], tall = TALL[kind], y = lift(w.x, w.z);
      // Nobody pops up: figures grow and shrink at the rim of the circle
      const rim = Math.min(1, Math.max(0, (focus.radius * 1.04 - Math.hypot(w.x - focus.x, w.z - focus.z)) / (focus.radius * 0.1)));
      if (rim <= 0) continue;
      const dx = Math.sin(w.heading), dz = Math.cos(w.heading), shirt = SHIRTS[(i * 7) % SHIRTS.length], pants = PANTS[(i * 5) % PANTS.length], skin = hash01(i, 41);
      if (d < q.near * 0.5 && !batch.full) batch.add(w.x, y, w.z, dx, dz, METRE * w.size * rim, shirt, w.phase, w.moving, skin, tall, pants);
      else draw.peopleFar.add(w.x, y, w.z, dx, dz, METRE * w.size * tall * rim, shirt, w.phase, w.moving, skin, 1, pants);
      if (d < 34) ground.add(w.x, y + 0.006, w.z, 0, 1, 0.11 * rim, null, 0.4 * (1 - 0.5 * night));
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
