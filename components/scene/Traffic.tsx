"use client";
import { useEffect, useMemo, useRef } from "react";
import * as THREE from "three";
import { useFrame } from "@react-three/fiber";
import { D, W, type Layout } from "@/sim/layout";
import { hash01 } from "@/sim/rng";
import { useUI } from "@/lib/ui";
import { uniforms } from "./materials";

interface Node { x: number; z: number; next: { to: number; width: number }[] }
/** Street graph: crossings are nodes, consecutive crossings on one street are linked. */
export function streetGraph(layout: Layout): Node[] {
  const nodes: Node[] = [], index = new Map<string, number>();
  const xs = layout.roads.filter((r) => r.axis === "z"), zs = layout.roads.filter((r) => r.axis === "x").toSorted((a, b) => a.pos - b.pos);
  for (const v of xs) for (const h of zs) {
    index.set(v.pos + ":" + h.pos, nodes.length);
    nodes.push({ x: v.pos + v.width / 2 - W / 2, z: h.pos + h.width / 2 - D / 2, next: [] });
  }
  const link = (a: string, b: string, width: number) => {
    const i = index.get(a)!, j = index.get(b)!;
    nodes[i].next.push({ to: j, width }); nodes[j].next.push({ to: i, width });
  };
  const cols = xs.toSorted((a, b) => a.pos - b.pos);
  for (const h of zs) for (let i = 1; i < cols.length; i++) link(cols[i - 1].pos + ":" + h.pos, cols[i].pos + ":" + h.pos, h.width);
  const mid = (layout.river(W / 2).top + layout.river(W / 2).bottom) / 2;
  for (const v of cols) for (let i = 1; i < zs.length; i++) {
    const bridge = zs[i - 1].pos < mid && zs[i].pos > mid;
    if (!bridge || v.width > 1) link(v.pos + ":" + zs[i - 1].pos, v.pos + ":" + zs[i].pos, v.width);
  }
  return nodes;
}

const COLORS = [0xf3f5f7, 0x2b3138, 0x9aa4ae, 0xb7443c, 0x3a6ea8, 0xd9dde1, 0x6d7780, 0xc78f3d];
const MAX = 420;

/** Aggregated traffic: the number and speed of cars follow the congestion index of the model. */
export function Traffic({ layout, congestion }: { layout: Layout; congestion: number }) {
  const tier = useUI((s) => s.tier);
  const nodes = useMemo(() => streetGraph(layout), [layout]);
  const cars = useMemo(() => Array.from({ length: MAX }, (_, i) => {
    const from = Math.floor(hash01(i, 11) * nodes.length);
    return { from, link: nodes[from].next[Math.floor(hash01(i, 12) * nodes[from].next.length)], t: hash01(i, 13), speed: 1.5 + hash01(i, 14), n: i };
  }), [nodes]);
  const buses = useMemo(() => layout.routes.flatMap((r, k) => Array.from({ length: 6 }, (_, i) => ({ route: r.points.map(([x, z]) => [x - W / 2, z - D / 2] as const), t: i / 6 + k * 0.05 }))), [layout]);
  const total = MAX + buses.length;
  const body = useRef<THREE.InstancedMesh>(null), glow = useRef<THREE.InstancedMesh>(null);
  const material = useRef<THREE.MeshBasicMaterial>(null);
  useEffect(() => {
    const c = new THREE.Color();
    for (let i = 0; i < total; i++) body.current!.setColorAt(i, c.setHex(i < MAX ? COLORS[i % COLORS.length] : 0xf0b429));
    body.current!.instanceColor!.needsUpdate = true;
  }, [total]);
  const o = useMemo(() => new THREE.Object3D(), []);
  useFrame((_, dt) => {
    const step = Math.min(dt, 0.05);
    const share = Math.min(1, 0.3 + congestion / 70);
    const count = Math.floor(MAX * share * (tier === "low" ? 0.25 : tier === "medium" ? 0.6 : 1));
    const pace = Math.max(0.35, 1.25 - congestion / 90);
    const put = (i: number, x: number, z: number, dx: number, dz: number, side: number, size: number) => {
      const len = Math.hypot(dx, dz) || 1;
      dx /= len; dz /= len;
      o.position.set(x - dz * side, 0.02, z + dx * side);
      o.rotation.y = Math.atan2(dx, dz);
      o.scale.set(0.15 * Math.min(size, 1.2), 0.11 * size, 0.3 * size); o.updateMatrix();
      body.current!.setMatrixAt(i, o.matrix);
      o.position.y = 0.05; o.scale.set(0.13, 0.05, 0.34 * size); o.updateMatrix();
      glow.current!.setMatrixAt(i, o.matrix);
    };
    let i = 0;
    for (; i < count; i++) {
      const car = cars[i];
      const a = nodes[car.from], b = nodes[car.link.to];
      const len = Math.hypot(b.x - a.x, b.z - a.z);
      car.t += (step * car.speed * pace) / len;
      if (car.t >= 1) {
        const options = b.next.filter((l) => l.to !== car.from);
        const next = options.length ? options[Math.floor(hash01(car.n, car.link.to, Math.floor(car.t * 1000)) * options.length)] : b.next[0];
        car.from = car.link.to; car.link = next; car.t = 0;
        continue;
      }
      put(i, a.x + (b.x - a.x) * car.t, a.z + (b.z - a.z) * car.t, b.x - a.x, b.z - a.z, car.link.width > 1 ? (car.n % 2 ? 0.32 : 0.68) : 0.19, 1);
    }
    for (const bus of buses) {
      const r = bus.route, lens = r.map((p, k) => Math.hypot(r[(k + 1) % r.length][0] - p[0], r[(k + 1) % r.length][1] - p[1]));
      const sum = lens.reduce((x, y) => x + y, 0);
      bus.t = (bus.t + (step * 1.5 * pace) / sum) % 1;
      let left = bus.t * sum, k = 0;
      while (left > lens[k]) left -= lens[k++];
      const a = r[k], b = r[(k + 1) % r.length], f = left / lens[k];
      put(i++, a[0] + (b[0] - a[0]) * f, a[1] + (b[1] - a[1]) * f, b[0] - a[0], b[1] - a[1], 0.34, 1.9);
    }
    body.current!.count = glow.current!.count = i;
    body.current!.instanceMatrix.needsUpdate = glow.current!.instanceMatrix.needsUpdate = true;
    material.current!.opacity = uniforms.uNight.value;
    glow.current!.visible = uniforms.uNight.value > 0.2;
  });
  const lights = useMemo(() => {
    // White in front, red behind
    const g = new THREE.BoxGeometry(1, 1, 1).toNonIndexed(), p = g.getAttribute("position"), c: number[] = [];
    for (let i = 0; i < p.count; i++) c.push(...(p.getZ(i) > 0 ? [1, 0.92, 0.7] : [1, 0.12, 0.08]));
    g.setAttribute("color", new THREE.Float32BufferAttribute(c, 3));
    return g;
  }, []);
  useEffect(() => () => lights.dispose(), [lights]);
  return (
    <>
      <instancedMesh ref={body} args={[undefined, undefined, total]} geometry={sharedBox()} frustumCulled={false}><meshStandardMaterial roughness={0.4} /></instancedMesh>
      <instancedMesh ref={glow} args={[undefined, undefined, total]} geometry={lights} frustumCulled={false}><meshBasicMaterial ref={material} vertexColors transparent toneMapped={false} /></instancedMesh>
    </>
  );
}
let box: THREE.BoxGeometry | null = null;
const sharedBox = () => (box ??= new THREE.BoxGeometry(1, 1, 1).translate(0, 0.5, 0) as THREE.BoxGeometry);
