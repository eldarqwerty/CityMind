"use client";
import { useEffect, useMemo, useRef } from "react";
import * as THREE from "three";
import { useFrame, useThree } from "@react-three/fiber";
import { CATALOG, type Kind } from "@/sim/catalog";
import { districtAt, groundAt, plotAt, type Plot } from "@/sim/land";
import { at, Cell, D, W, type Layout, type Rect } from "@/sim/layout";
import { useUI, type Ghost } from "@/lib/ui";
import { sharedGeometries, uniforms } from "./materials";
import { partsFor, type SceneBuilding } from "./parts";

const heights = new WeakMap<SceneBuilding, number>();
/** Real height including roofs and masts. */
export function topOf(b: SceneBuilding) {
  let h = heights.get(b);
  if (h === undefined) heights.set(b, (h = Math.max(0.3, ...partsFor(b).filter((p) => !p.detail).map((p) => p.y + p.sy))));
  return h;
}

/** Translucent district plates and borders. Heat colours go to the plates and, through a uniform, to every facade. */
export function DistrictOverlay({ layout, colors, show }: { layout: Layout; colors: string[] | null; show: boolean }) {
  const selection = useUI((s) => s.selection), hover = useUI((s) => s.hover), entering = useUI((s) => s.entering);
  const plates = useMemo(() => layout.districts.map((d) => {
    const pos: number[] = [];
    for (const r of d.rects) {
      const x0 = r.x - W / 2, x1 = x0 + r.w, z0 = r.z - D / 2, z1 = z0 + r.d;
      pos.push(x0, 0, z0, x0, 0, z1, x1, 0, z1, x0, 0, z0, x1, 0, z1, x1, 0, z0);
    }
    const g = new THREE.BufferGeometry();
    g.setAttribute("position", new THREE.Float32BufferAttribute(pos, 3));
    return g;
  }), [layout]);
  const borders = useMemo(() => layout.districts.map((_, id) => {
    const pos: number[] = [];
    const mine = (x: number, z: number) => x >= 0 && z >= 0 && x < W && z < D && layout.districtOf[at(x, z)] === id && layout.cells[at(x, z)] !== Cell.Water && layout.cells[at(x, z)] !== Cell.Bridge;
    const wall = (x0: number, z0: number, x1: number, z1: number) => {
      const a = [x0 - W / 2, z0 - D / 2, x1 - W / 2, z1 - D / 2];
      pos.push(a[0], 0, a[1], a[2], 0, a[3], a[2], 1, a[3], a[0], 0, a[1], a[2], 1, a[3], a[0], 1, a[1]);
    };
    for (let z = 0; z < D; z++) for (let x = 0; x < W; x++) {
      if (!mine(x, z)) continue;
      if (!mine(x, z - 1)) wall(x, z, x + 1, z);
      if (!mine(x, z + 1)) wall(x, z + 1, x + 1, z + 1);
      if (!mine(x - 1, z)) wall(x, z, x, z + 1);
      if (!mine(x + 1, z)) wall(x + 1, z, x + 1, z + 1);
    }
    const g = new THREE.BufferGeometry();
    g.setAttribute("position", new THREE.Float32BufferAttribute(pos, 3));
    return g;
  }), [layout]);
  useEffect(() => () => { plates.forEach((g) => g.dispose()); borders.forEach((g) => g.dispose()); }, [plates, borders]);
  const fence = useMemo(() => new THREE.ShaderMaterial({
    transparent: true, depthWrite: false, side: THREE.DoubleSide, blending: THREE.AdditiveBlending, uniforms: { color: { value: new THREE.Color(0x49c6ff) } },
    vertexShader: "varying float h; void main(){ h = position.y; vec3 p = position; p.y = p.y * 0.9 + 0.03; gl_Position = projectionMatrix * modelViewMatrix * vec4(p, 1.0); }",
    fragmentShader: "uniform vec3 color; varying float h; void main(){ gl_FragColor = vec4(color, pow(1.0 - h, 2.2) * 0.85); }",
  }), []);
  useEffect(() => () => fence.dispose(), [fence]);
  const { invalidate } = useThree();
  const key = colors?.join();
  // eslint-disable-next-line react-hooks/exhaustive-deps
  useEffect(() => { colors?.forEach((c, i) => uniforms.uHeat.value[i].setStyle(c)); invalidate(); }, [key]);
  useFrame((_, dt) => {
    const k = 1 - Math.exp(-dt * 7);
    uniforms.uHeatMix.value += ((colors ? 1 : 0) - uniforms.uHeatMix.value) * k;
    uniforms.uFocus.value = selection?.type === "district" && !colors ? selection.id : -1;
  });
  if (!show) return null;
  return layout.districts.map((d, i) => {
    const active = (selection?.type === "district" && selection.id === i) || (hover?.type === "district" && hover.id === i);
    return (
      <group key={d.id}>
        {colors || active ? (
          <mesh geometry={plates[i]} position-y={0.035} renderOrder={1}>
            <meshBasicMaterial color={colors ? colors[i] : "#3984ff"} transparent opacity={colors ? (active ? 0.72 : 0.56) : 0.12} depthWrite={false} polygonOffset polygonOffsetFactor={-2} />
          </mesh>
        ) : null}
        {active || entering ? <mesh geometry={borders[i]} material={fence} renderOrder={3} /> : null}
      </group>
    );
  });
}

const edges = () => (edgeGeometry ??= new THREE.EdgesGeometry(sharedGeometries().box));
let edgeGeometry: THREE.EdgesGeometry | null = null;
export function Outline({ b, color }: { b: SceneBuilding; color: string }) {
  const h = topOf(b);
  return (
    <lineSegments geometry={edges()} position={[b.x + b.w / 2 - W / 2, 0.02, b.z + b.d / 2 - D / 2]} scale={[b.w, h + 0.15, b.d]} renderOrder={4}>
      <lineBasicMaterial color={color} transparent opacity={0.95} depthTest={false} />
    </lineSegments>
  );
}

/** Border of a plot beside the city. */
export function PlotFrame({ p }: { p: Plot }) {
  return (
    <lineSegments geometry={edges()} position={[p.x + p.w / 2 - W / 2, 0.03, p.z + p.d / 2 - D / 2]} scale={[p.w, 0.9, p.d]} renderOrder={4}>
      <lineBasicMaterial color="#49c6ff" transparent opacity={0.95} depthTest={false} />
    </lineSegments>
  );
}

/** Service radius of the selected or planned object. */
export function Reach({ x, z, radius, color = "#49c6ff" }: { x: number; z: number; radius: number; color?: string }) {
  return (
    <mesh position={[x - W / 2, 0.06, z - D / 2]} rotation={[-Math.PI / 2, 0, 0]} renderOrder={2}>
      <ringGeometry args={[radius - 0.18, radius, 96]} />
      <meshBasicMaterial color={color} transparent opacity={0.8} depthWrite={false} />
    </mesh>
  );
}

/** Hologram of an object that is not built yet. */
export function Hologram({ ghost, color, tiles }: { ghost: Ghost; color: string; tiles?: { x: number; z: number }[] }) {
  const { kind, x, z, w, d, rot } = ghost;
  const parts = useMemo(() => {
    if (kind === "road") return [];
    const [lo, hi] = CATALOG[kind].height;
    return partsFor({ id: "", kind, x: 0, z: 0, w, d, rot, district: 0, height: (lo + hi) / 2, variant: 0, seed: 1, level: 1, progress: 1, disabled: false }).filter((p) => !p.detail);
  }, [kind, w, d, rot]);
  const material = useRef<THREE.MeshStandardMaterial>(null);
  const bad = new Set(tiles?.map((t) => t.x + "," + t.z));
  return (
    <group position={[x + w / 2 - W / 2, 0, z + d / 2 - D / 2]}>
      <group rotation-y={(rot * Math.PI) / 2}>
        {parts.map((p, i) => (
          <mesh key={i} geometry={sharedGeometries()[p.geo]} position={[p.x, p.y + 0.05, p.z]} scale={[p.sx, p.sy, p.sz]} rotation={new THREE.Euler(p.rx, p.ry, 0, "YXZ")}>
            <meshStandardMaterial ref={i ? undefined : material} color={color} emissive={color} emissiveIntensity={0.35} transparent opacity={0.62} depthWrite={false} />
          </mesh>
        ))}
      </group>
      {Array.from({ length: w * d }, (_, i) => {
        const cx = i % w, cz = Math.floor(i / w);
        return (
          <mesh key={"t" + i} position={[cx + 0.5 - w / 2, 0.07, cz + 0.5 - d / 2]} rotation-x={-Math.PI / 2} renderOrder={2}>
            <planeGeometry args={[0.93, 0.93]} />
            <meshBasicMaterial color={bad.has(x + cx + "," + (z + cz)) ? "#f87171" : color} transparent opacity={0.6} depthWrite={false} />
          </mesh>
        );
      })}
    </group>
  );
}

export function RouteLines({ layout }: { layout: Layout }) {
  const colors = ["#f0b429", "#49c6ff", "#ff7f6b"];
  return layout.routes.map((r, i) => {
    const bars = r.points.map((p, k) => [p, r.points[(k + 1) % r.points.length]] as const);
    return bars.map(([a, b], k) => (
      <mesh key={r.id + k} position={[(a[0] + b[0]) / 2 - W / 2, 0.12 + i * 0.03, (a[1] + b[1]) / 2 - D / 2]} renderOrder={3}>
        <boxGeometry args={[Math.abs(a[0] - b[0]) + 0.28, 0.03, Math.abs(a[1] - b[1]) + 0.28]} />
        <meshBasicMaterial color={colors[i % 3]} />
      </mesh>
    ));
  });
}

/** What a click on open ground selects. */
export function selectionAt(layout: Layout, x: number, z: number) {
  const plot = plotAt(layout.seed, x, z);
  return plot ? { type: "plot" as const, id: plot.id } : layout.cells[at(x, z)] === Cell.Water ? null : { type: "district" as const, id: districtAt(layout, x, z) };
}
/** Mouse and touch input: hover, select, and choosing a cell for construction. */
export function Picker({ layout, buildings, onCell }: { layout: Layout; buildings: SceneBuilding[]; onCell: (cell: { x: number; z: number }) => void }) {
  const { camera, gl } = useThree();
  const live = useRef({ buildings, onCell });
  useEffect(() => { live.current = { buildings, onCell }; });
  useEffect(() => {
    const ray = new THREE.Raycaster(), v = new THREE.Vector2(), plane = new THREE.Plane(new THREE.Vector3(0, 1, 0), 0), point = new THREE.Vector3(), box = new THREE.Box3(), hit = new THREE.Vector3();
    const el = gl.domElement;
    const read = (e: PointerEvent) => {
      const r = el.getBoundingClientRect();
      ray.setFromCamera(v.set(((e.clientX - r.left) / r.width) * 2 - 1, -((e.clientY - r.top) / r.height) * 2 + 1), camera);
      const ground = ray.ray.intersectPlane(plane, point);
      const x = ground ? Math.floor(point.x + W / 2) : -1, z = ground ? Math.floor(point.z + D / 2) : -1;
      return { x, z, on: !!ground && groundAt({ seed: layout.seed, land: [] }, x, z) !== "bounds" };
    };
    const building = () => {
      let best: SceneBuilding | null = null, near = Infinity;
      for (const b of live.current.buildings) {
        if (b.kind === "road") continue;
        box.min.set(b.x - W / 2 + 0.1, 0, b.z - D / 2 + 0.1);
        box.max.set(b.x + b.w - W / 2 - 0.1, topOf(b), b.z + b.d - D / 2 - 0.1);
        if (ray.ray.intersectBox(box, hit)) {
          const distance = hit.distanceTo(ray.ray.origin);
          if (distance < near) { near = distance; best = b; }
        }
      }
      return best;
    };
    let frame = 0, start: { x: number; y: number; t: number } | null = null, touches = 0;
    const move = (e: PointerEvent) => {
      if (e.pointerType === "touch" || frame) return;
      frame = requestAnimationFrame(() => {
        frame = 0;
        const cell = read(e), ui = useUI.getState();
        if (ui.tool) {
          if (!ui.pinned && (ui.cell?.x !== cell.x || ui.cell?.z !== cell.z)) ui.set({ cell: cell.on ? { x: cell.x, z: cell.z } : null });
          return;
        }
        if (e.buttons) return;
        const b = building();
        const next = b ? { type: "building" as const, id: b.id } : null;
        el.style.cursor = b ? "pointer" : "grab";
        if (ui.hover?.id !== next?.id) ui.set({ hover: next });
      });
    };
    const down = (e: PointerEvent) => { touches++; start = touches === 1 && (e.button === 0) ? { x: e.clientX, y: e.clientY, t: performance.now() } : null; };
    const up = (e: PointerEvent) => {
      touches = Math.max(0, touches - 1);
      if (!start || Math.hypot(e.clientX - start.x, e.clientY - start.y) > 6 || performance.now() - start.t > 700) return;
      start = null;
      const cell = read(e), ui = useUI.getState();
      if (ui.tool) { if (cell.on) live.current.onCell({ x: cell.x, z: cell.z }); return; }
      const b = building();
      if (b) ui.set({ selection: { type: "building", id: b.id } });
      else ui.set({ selection: cell.on ? selectionAt(layout, cell.x, cell.z) : null });
    };
    const leave = () => { touches = 0; useUI.getState().set({ hover: null }); };
    const menu = (e: Event) => e.preventDefault();
    el.addEventListener("pointermove", move); el.addEventListener("pointerdown", down); el.addEventListener("pointerup", up); el.addEventListener("pointercancel", leave); el.addEventListener("pointerleave", leave); el.addEventListener("contextmenu", menu);
    return () => {
      cancelAnimationFrame(frame);
      el.removeEventListener("pointermove", move); el.removeEventListener("pointerdown", down); el.removeEventListener("pointerup", up); el.removeEventListener("pointercancel", leave); el.removeEventListener("pointerleave", leave); el.removeEventListener("contextmenu", menu);
    };
  }, [camera, gl, layout]);
  return null;
}
export type { Kind, Rect };
