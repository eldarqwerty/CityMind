"use client";
import { useEffect, useMemo, useRef, useState } from "react";
import * as THREE from "three";
import { Canvas, useFrame, useThree } from "@react-three/fiber";
import { Html } from "@react-three/drei";
import { CATALOG } from "@/sim/catalog";
import { cellKey, plotsOf } from "@/sim/land";
import { D, W, type Layout, type Rect } from "@/sim/layout";
import { ladder, Pace, type Tier } from "@/lib/pace";
import { isWinter, useUI, type Ghost } from "@/lib/ui";
import { uniforms } from "./materials";
import { CityMeshes } from "./CityMeshes";
import { decorOf, groundsOf } from "./grounds";
import { Outskirts } from "./Outskirts";
import { DistrictOverlay, Hologram, Outline, PlotFrame, Picker, Reach, RouteLines, topOf } from "./Overlays";
import type { SceneBuilding } from "./parts";
import { Rig, type SceneMode } from "./Rig";
import { Snowfall } from "./Snowfall";
import { Street } from "./street/Street";
import { Atmosphere, Bridges, Ground, River, Surroundings } from "./World";

export interface CityViewProps {
  layout: Layout;
  buildings: SceneBuilding[];
  roads: Rect[];
  congestion: number;
  /** numbers of the bought plots around the city */
  land: number[];
  /** how busy the pavements of each district are, 0 to 1 */
  crowd: number[];
  /** one colour per district while a heat layer is on */
  colors: string[] | null;
  routes: boolean;
  preview: { ghost: Ghost; ok: boolean; bad: { x: number; z: number }[] } | null;
  districtNames: string[];
  /** spoken names of the plots on the 2D map */
  plotNames?: string[];
  districtValues: string[] | null;
  onCell: (cell: { x: number; z: number }) => void;
  label: string;
}

function Buildings({ layout, buildings, roads }: Pick<CityViewProps, "layout" | "buildings" | "roads">) {
  const meshes = useMemo(() => new CityMeshes(layout), [layout]);
  const { gl, camera } = useThree();
  const tier = useUI((s) => s.tier), winter = useUI((s) => isWinter(s.season));
  useEffect(() => () => meshes.dispose(), [meshes]);
  useEffect(() => {
    const cleared = new Set<number>();
    for (const r of [...buildings, ...roads]) for (let z = r.z; z < r.z + r.d; z++) for (let x = r.x; x < r.x + r.w; x++) cleared.add(cellKey(x, z));
    const decor = decorOf(layout, winter, (c) => cleared.has(cellKey(c % W, Math.floor(c / W))));
    for (const c of [...decor.flatMap((d) => d.cells), ...groundsOf(layout).drives]) cleared.add(cellKey(c % W, Math.floor(c / W)));
    if (meshes.update([...buildings, ...decor], (x, z) => cleared.has(cellKey(x, z)))) gl.shadowMap.needsUpdate = true;
  }, [meshes, buildings, roads, gl, layout, winter]);
  const last = useRef(0);
  useFrame(({ clock, gl }) => {
    if (clock.elapsedTime - last.current < 0.2) return;
    uniforms.uPixels.value = gl.domElement.height * camera.projectionMatrix.elements[5] * 0.5;
    last.current = clock.elapsedTime;
    meshes.lod(camera.position, tier);
  });
  return <primitive object={meshes.group} />;
}

/** Keeps 60 frames a second in the automatic mode and exposes the numbers for the settings and for tests. */
function Performance() {
  const { gl, setDpr } = useThree();
  const quality = useUI((s) => s.quality);
  const pace = useRef<Pace | null>(null), shown = useRef({ time: 0, frames: 0, dpr: 1 });
  useEffect(() => {
    const ratio = devicePixelRatio || 1, phone = matchMedia("(pointer: coarse)").matches || (navigator.hardwareConcurrency || 8) <= 4;
    pace.current = quality === "auto" ? new Pace(ladder(ratio, phone)) : null;
    const step = pace.current ? pace.current.steps[pace.current.at] : { tier: quality as Tier, dpr: Math.min(ratio, quality === "low" ? 1 : quality === "medium" ? 1.35 : 1.75) };
    setDpr((shown.current.dpr = step.dpr));
    useUI.setState({ tier: step.tier });
  }, [quality, setDpr]);
  useFrame((_, dt) => {
    const v = shown.current, p = pace.current;
    if (p && !document.hidden && p.frame(dt)) {
      const step = p.steps[p.at];
      setDpr((v.dpr = step.dpr));
      if (useUI.getState().tier !== step.tier) useUI.setState({ tier: step.tier });
    }
    v.time += dt; v.frames++;
    if (v.time < 1.5) return;
    const ms = (v.time / v.frames) * 1000;
    v.time = v.frames = 0;
    (window as unknown as { __citymind?: object }).__citymind = {
      frameMs: Math.round(ms * 10) / 10, calls: gl.info.render.calls, triangles: gl.info.render.triangles, geometries: gl.info.memory.geometries, textures: gl.info.memory.textures, dpr: v.dpr, tier: useUI.getState().tier,
    };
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
  const plot = selection?.type === "plot" ? plotsOf(p.layout.seed)[selection.id] : undefined;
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
      <Outskirts layout={p.layout} land={p.land} roads={p.roads} buildings={p.buildings} />
      <River layout={p.layout} />
      <Bridges layout={p.layout} />
      <Buildings layout={p.layout} buildings={p.buildings} roads={p.roads} />
      <Street layout={p.layout} congestion={p.congestion} crowd={p.crowd} built={built} />
      <DistrictOverlay layout={p.layout} colors={p.colors} show={mode === "city"} />
      {p.routes ? <RouteLines layout={p.layout} /> : null}
      {mode === "city" ? (
        <>
          {plot ? <PlotFrame p={plot} /> : null}
          {chosen ? <Outline b={chosen} color="#49c6ff" /> : null}
          {hovered ? <Outline b={hovered} color="#f4f7fc" /> : null}
          {reach && reach.radius && reach.radius < 60 ? <Reach x={reach.x + reach.w / 2} z={reach.z + reach.d / 2} radius={reach.radius} /> : null}
          {p.preview ? <Hologram ghost={p.preview.ghost} color={p.preview.ok ? "#36d399" : "#f87171"} tiles={p.preview.bad} /> : null}
          {ghosts.map((g, i) => <Hologram key={i} ghost={g} color="#49c6ff" />)}
          <Picker layout={p.layout} buildings={p.buildings} onCell={p.onCell} />
        </>
      ) : null}
      <Snowfall />
      <Labels layout={p.layout} names={p.districtNames} values={p.districtValues} mode={mode} />
      <Rig mode={mode} layout={p.layout} />
      <Performance />
    </Canvas>
  );
}
export { topOf };
