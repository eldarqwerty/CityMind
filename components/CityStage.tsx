"use client";
import { useCallback, useEffect, useMemo, useState } from "react";
import dynamic from "next/dynamic";
import { useGame } from "@/lib/game";
import { useT } from "@/lib/i18n";
import { useUI } from "@/lib/ui";
import { layerView, sceneObjects, usePlacement } from "@/lib/view";
import { plotsOf } from "@/sim/land";
import { getLayout } from "@/sim/layout";
import { metric } from "@/sim/engine";
import type { SceneMode } from "./scene/Rig";
import { cn } from "./ui";

const CityCanvas = dynamic(() => import("./scene/CityCanvas"), { ssr: false });
const CityMap2D = dynamic(() => import("./scene/CityMap2D"), { ssr: false });

const hasWebGL = () => { try { const gl = document.createElement("canvas").getContext("webgl2"); gl?.getExtension("WEBGL_lose_context")?.loseContext(); return !!gl; } catch { return false; } };
const NO_ROADS: never[] = [];

export function CityStage({ mode }: { mode: SceneMode }) {
  const state = useGame((s) => s.state);
  const { t, f } = useT();
  const layer = useUI((s) => s.layer), view = useUI((s) => s.view), webgl = useUI((s) => s.webgl);
  const [ready, setReady] = useState(false);
  const [away, setAway] = useState(false);
  // The scene is loaded on the first page that shows it and is never created twice
  const [wanted, setWanted] = useState(mode !== "idle");
  if (mode !== "idle" && !wanted) setWanted(true);
  useEffect(() => { if (!hasWebGL()) useUI.setState({ webgl: false }); }, []);
  // The landing scene is visible at the top and behind the last section, between them it rests
  useEffect(() => {
    if (mode !== "landing") return;
    const check = () => setAway(scrollY > innerHeight * 1.05 && scrollY + innerHeight * 2.2 < document.documentElement.scrollHeight);
    addEventListener("scroll", check, { passive: true });
    return () => { removeEventListener("scroll", check); setAway(false); };
  }, [mode]);
  const preview = usePlacement();
  const objects = useMemo(() => (state ? sceneObjects(state) : null), [state]);
  const parts = useMemo(() => objects && { buildings: objects.filter((o) => o.kind !== "road"), roads: objects.filter((o) => o.kind === "road") }, [objects]);
  const heat = useMemo(() => (state ? layerView(state, layer, f) : null), [state, layer, f]);
  const onCell = useCallback((cell: { x: number; z: number }) => {
    const ui = useUI.getState();
    if (ui.tool !== "road") return ui.set({ pinned: cell, cell });
    if (!ui.roadStart || ui.pinned) ui.set({ roadStart: cell, pinned: null, cell }); else ui.set({ pinned: cell, cell });
  }, []);
  const crowd = useMemo(() => {
    if (!state) return [];
    const { districts } = getLayout(state.seed), density = state.districts.map((d, i) => d.population / districts[i].area), top = Math.max(...density, 1);
    return density.map((d) => 0.25 + 0.75 * Math.sqrt(d / top));
  }, [state]);
  if (!wanted || !state || !parts || !heat) return <div aria-hidden="true" className={cn("fixed inset-0 -z-10 bg-bg", mode === "idle" && "hidden")} />;
  const layout = getLayout(state.seed);
  const shown = mode === "city" ? heat : { colors: null, values: null };
  const props = {
    layout, land: state.land, buildings: parts.buildings, roads: parts.roads.length ? parts.roads : NO_ROADS, congestion: metric(state, "traffic"), crowd, colors: shown.colors, districtValues: shown.values, routes: mode === "city" && layer === "transit",
    preview: mode === "city" ? preview : null, districtNames: layout.districts.map((d) => t("district." + d.id)), plotNames: plotsOf(state.seed).map((p) => t(state.land.includes(p.id) ? "plot.nameOwn" : "plot.name", { deposit: t("deposit." + p.deposit), side: t("side." + p.side), price: f.money(p.price) })), onCell, label: t("map.label", { city: state.name }),
  };
  const flat = !webgl || (view === "2d" && mode === "city");
  return (
    <div className={cn("fixed inset-0 z-0", mode === "idle" && "invisible")} aria-hidden={mode === "idle"} inert={mode === "idle"} data-stage={flat ? "2d" : ready ? "3d" : "loading"}>
      {flat && mode !== "idle" ? <CityMap2D {...props} interactive={mode === "city"} /> : null}
      {webgl ? (
        <div className={cn("size-full transition-opacity duration-700", !ready && "opacity-0", flat && "hidden")}>
          <CityCanvas {...props} mode={flat || away ? "idle" : mode} onReady={() => setReady(true)} onLost={() => useUI.setState({ webgl: false })} />
        </div>
      ) : null}
    </div>
  );
}
