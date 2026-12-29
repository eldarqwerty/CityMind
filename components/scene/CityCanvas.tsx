"use client";
import { useEffect, useMemo, useRef, useState } from "react";
import * as THREE from "three";
import { Canvas, useFrame, useThree } from "@react-three/fiber";
import { Html } from "@react-three/drei";
import { CATALOG } from "@/sim/catalog";
import { D, W, type Layout, type Rect } from "@/sim/layout";
import { useUI, type Ghost } from "@/lib/ui";
import { CityMeshes } from "./CityMeshes";
import { DistrictOverlay, Hologram, Outline, Picker, Reach, RouteLines, topOf } from "./Overlays";
import type { SceneBuilding } from "./parts";
import { Rig, type SceneMode } from "./Rig";
import { Street } from "./street/Street";
import { Atmosphere, Bridges, Ground, River, Surroundings } from "./World";

export interface CityViewProps {
  layout: Layout;
  buildings: SceneBuilding[];
  roads: Rect[];
  congestion: number;
  /** how busy the pavements of each district are, 0 to 1 */
  crowd: number[];
  /** one colour per district while a heat layer is on */
  colors: string[] | null;
  routes: boolean;
  preview: { ghost: Ghost; ok: boolean; bad: { x: number; z: number }[] } | null;
  districtNames: string[];
  districtValues: string[] | null;
  onCell: (cell: { x: number; z: number }) => void;
  label: string;
}

function Buildings({ layout, buildings, roads }: Pick<CityViewProps, "layout" | "buildings" | "roads">) {
  const meshes = useMemo(() => new CityMeshes(layout), [layout]);
  const { gl, camera } = useThree();
  const tier = useUI((s) => s.tier);
  useEffect(() => () => meshes.dispose(), [meshes]);
  useEffect(() => {
    const cleared = new Set<number>();
    for (const r of [...buildings, ...roads]) for (let z = r.z; z < r.z + r.d; z++) for (let x = r.x; x < r.x + r.w; x++) cleared.add(z * W + x);
    if (meshes.update(buildings, (x, z) => cleared.has(z * W + x))) gl.shadowMap.needsUpdate = true;
  }, [meshes, buildings, roads, gl]);
  const last = useRef(0);
  useFrame(({ clock }) => {
    if (clock.elapsedTime - last.current < 0.2) return;
    last.current = clock.elapsedTime;
    meshes.lod(camera.position, tier);
  });
  return <primitive object={meshes.group} />;
}

/** Measures frame time, adapts resolution and the quality tier, and exposes the numbers for tests. */
function Performance() {
  const { gl, setDpr } = useThree();
  const quality = useUI((s) => s.quality);
  const s = useRef({ time: 0, frames: 0, dpr: 1, cool: 0 });
  useEffect(() => {
    const max = Math.min(devicePixelRatio || 1, 2);
    const small = matchMedia("(pointer: coarse)").matches || (navigator.hardwareConcurrency || 8) <= 4;
    const tier = quality === "auto" ? (small ? "medium" : "high") : quality;
    s.current.dpr = tier === "low" ? Math.min(1, max) : tier === "medium" ? Math.min(1.35, max) : Math.min(1.75, max);
    setDpr(s.current.dpr);
    useUI.setState({ tier });
  }, [quality, setDpr]);
  useFrame((_, dt) => {
    const v = s.current;
    v.time += dt; v.frames++;
    if (v.time < 1.5) return;
    const ms = (v.time / v.frames) * 1000;
    v.time = v.frames = 0;
    (window as unknown as { __citymind?: object }).__citymind = {
      frameMs: Math.round(ms * 10) / 10, calls: gl.info.render.calls, triangles: gl.info.render.triangles, geometries: gl.info.memory.geometries, textures: gl.info.memory.textures, dpr: v.dpr, tier: useUI.getState().tier,
    };
    if (quality !== "auto" || document.hidden) return;
    if (v.cool > 0) { v.cool--; return; }
    const tier = useUI.getState().tier;
    if (ms > 26) {
      if (v.dpr > 0.9) setDpr((v.dpr = Math.max(0.8, v.dpr - 0.3)));
      else if (tier !== "low") useUI.setState({ tier: tier === "high" ? "medium" : "low" });
      v.cool = 1;
    } else if (ms < 13 && v.dpr < Math.min(devicePixelRatio || 1, 1.75) - 0.1) { setDpr((v.dpr += 0.2)); v.cool = 3; }
  });
  return null;
}

function Labels({ layout, names, values, mode }: { layout: Layout; names: string[]; values: string[] | null; mode: SceneMode }) {
  const selection = useUI((s) => s.selection), tool = useUI((s) => s.tool);
  if (mode === "idle" || tool) return null;
  const chosen = mode === "landing" ? [0, 1, 4, 6, 8] : layout.districts.map((_, i) => i);
  return chosen.map((i) => (
    <Html key={i} position={[layout.districts[i].x - W / 2, i === 4 ? 15 : 7, layout.districts[i].z - D / 2]} center zIndexRange={[5, 0]} wrapperClass="district-label-wrap">
      <button type="button" className="district-label" data-active={selection?.type === "district" && selection.id === i}
        onClick={() => { useUI.getState().set({ selection: { type: "district", id: i } }); useUI.getState().fly({ type: "focus", x: layout.districts[i].x, z: layout.districts[i].z, distance: 42 }); }}>
        {names[i]}{values ? <b>{values[i]}</b> : null}
      </button>
    </Html>
  ));
}

export default function CityCanvas({ mode, onReady, onLost, ...p }: CityViewProps & { mode: SceneMode; onReady: () => void; onLost: () => void }) {
  const selection = useUI((s) => s.selection), hover = useUI((s) => s.hover), ghosts = useUI((s) => s.ghosts);
  const tier = useUI((s) => s.tier);
  const { buildings, roads } = p;
  const built = useMemo(() => [...buildings, ...roads], [buildings, roads]);
  const [initialDpr] = useState(() => Math.min(devicePixelRatio || 1, 1.5));
  const chosen = selection?.type === "building" ? p.buildings.find((b) => b.id === selection.id) : undefined;
  const hovered = hover?.type === "building" && hover.id !== chosen?.id ? p.buildings.find((b) => b.id === hover.id) : undefined;
  const reach = p.preview && p.preview.ghost.kind !== "road" ? { ...p.preview.ghost, radius: CATALOG[p.preview.ghost.kind].radius } : chosen ? { ...chosen, radius: CATALOG[chosen.kind].radius } : null;
  return (
    <Canvas
      shadows={{ type: THREE.PCFShadowMap, autoUpdate: false }} dpr={initialDpr} frameloop={mode === "idle" ? "never" : "always"} camera={{ fov: 38, near: 0.5, far: 520, position: [-40, 40, 50] }}
      gl={{ antialias: tier !== "low", powerPreference: "high-performance" }} aria-label={p.label} role="img"
      onCreated={({ gl }) => {
        gl.toneMappingExposure = 1.05;
        gl.domElement.addEventListener("webglcontextlost", (e) => { e.preventDefault(); onLost(); });
        onReady();
      }}
    >
      <Atmosphere far={mode === "landing" ? 210 : 300} />
      <Ground layout={p.layout} roads={p.roads} />
      <Surroundings layout={p.layout} />
      <River layout={p.layout} />
      <Bridges layout={p.layout} />
      <Buildings layout={p.layout} buildings={p.buildings} roads={p.roads} />
      <Street layout={p.layout} congestion={p.congestion} crowd={p.crowd} built={built} />
      <DistrictOverlay layout={p.layout} colors={p.colors} show={mode === "city"} />
      {p.routes ? <RouteLines layout={p.layout} /> : null}
      {mode === "city" ? (
        <>
          {chosen ? <Outline b={chosen} color="#49c6ff" /> : null}
          {hovered ? <Outline b={hovered} color="#f4f7fc" /> : null}
          {reach && reach.radius && reach.radius < 60 ? <Reach x={reach.x + reach.w / 2} z={reach.z + reach.d / 2} radius={reach.radius} /> : null}
          {p.preview ? <Hologram ghost={p.preview.ghost} color={p.preview.ok ? "#36d399" : "#f87171"} tiles={p.preview.bad} /> : null}
          {ghosts.map((g, i) => <Hologram key={i} ghost={g} color="#49c6ff" />)}
          <Picker layout={p.layout} buildings={p.buildings} onCell={p.onCell} />
        </>
      ) : null}
      <Labels layout={p.layout} names={p.districtNames} values={p.districtValues} mode={mode} />
      <Rig mode={mode} />
      <Performance />
    </Canvas>
  );
}
export { topOf };
