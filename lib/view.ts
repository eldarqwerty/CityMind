"use client";
import { useMemo } from "react";
import { advance } from "@/sim/engine";
import { getLayout } from "@/sim/layout";
import { LAYERS, layerColor, layerValue, type LayerId } from "@/sim/layers";
import { checkBuild, checkRect, facing, objects, originFor, footprint, roadCost, roadRect, type CityObject } from "@/sim/placement";
import type { SceneBuilding } from "@/components/scene/parts";
import { col, ROW, type CityState, type RowKey } from "@/sim/types";
import { useGame } from "./game";
import type { Formats } from "./i18n";
import { useUI } from "./ui";

/** Growth of private districts is visible: towers gain height in steps as developers invest. */
const grown = (o: CityObject, s: CityState) => {
  if (!o.base) return o.height;
  const d = s.districts[o.district], g = o.kind === "house" || o.kind === "apartments" || o.kind === "tower" ? d.growthHousing : o.kind === "office" || o.kind === "skyscraper" || o.kind === "techpark" ? d.growthJobs : 1;
  return Math.round(o.height * (1 + Math.round((g - 1) * 8) / 16) * 100) / 100;
};
export function sceneObjects(s: CityState): SceneBuilding[] {
  return objects(s).map((o) => ({ id: o.id, kind: o.kind, x: o.x, z: o.z, w: o.w, d: o.d, rot: o.rot, district: o.district, height: grown(o, s), variant: o.variant, seed: o.seed, level: Math.max(1, o.active), progress: o.progress, disabled: o.disabled }));
}
export function layerView(s: CityState, layer: LayerId | null, f: Formats) {
  if (!layer) return { colors: null, values: null };
  const { districts } = getLayout(s.seed);
  const v = s.districts.map((d, i) => layerValue(layer, d, districts[i].area));
  return { colors: v.map((x) => layerColor(layer, x)), values: v.map((x) => layerText(layer, x, f)) };
}
export function layerText(layer: LayerId, v: number, f: Formats) {
  const unit = LAYERS[layer].unit;
  return unit === "percent" ? f.percent(v) : unit === "income" ? "$" + f.one(v) + "K" : unit === "mw" ? f.int(v) + " MW" : f.int(v);
}

/** Preview of the object that is being placed, checked by the same rules as on the server. */
export function usePlacement() {
  const state = useGame((s) => s.state);
  const tool = useUI((s) => s.tool), rot = useUI((s) => s.rot), cell = useUI((s) => s.cell), pinned = useUI((s) => s.pinned), roadStart = useUI((s) => s.roadStart);
  return useMemo(() => {
    const at = pinned ?? cell;
    if (!state || !tool || !at) return null;
    if (tool === "road") {
      const rect = roadStart ? roadRect(roadStart, at) : { x: at.x, z: at.z, w: 1, d: 1 };
      const check = checkRect(state, rect, roadCost(rect), "road");
      return { ghost: { kind: tool, ...rect, rot: 0 }, ok: !check.errors.length, bad: check.bad, errors: check.errors, cost: check.cost };
    }
    // Shops turn to the street by themselves
    const turn = facing(state, tool, at, rot), o = originFor(tool, at, turn);
    const check = checkBuild(state, tool, o.x, o.z, turn);
    return { ghost: { kind: tool, ...o, ...footprint(tool, turn), rot: turn }, ok: !check.errors.length, bad: check.bad, errors: check.errors, cost: check.cost };
  }, [state, tool, rot, cell, pinned, roadStart]);
}

export const series = (s: CityState, key: RowKey, months = 120) => s.history.slice(-(months + 1)).map((r) => ({ month: r[0], [key]: col(r, key) }) as { month: number } & Record<string, number>);
/** Change against the value a year ago or at the start. */
export const yearly = (s: CityState, key: RowKey) => { const h = s.history; return col(h.at(-1)!, key) - col(h[Math.max(0, h.length - 13)], key); };
export const quarter = (s: CityState) => s.history.slice(-3).reduce((a, r) => a + (r[0] ? col(r, "revenue") - col(r, "operating") - col(r, "capital") - col(r, "emergency") : 0), 0);

/** Expected effect of one decision: two runs from the same state, without random events. */
export function effectOf(before: CityState, after: CityState, months: number, keys: readonly RowKey[] = ROW) {
  const a = advance(before, months, undefined, false).history.at(-1)!, b = advance(after, months, undefined, false).history.at(-1)!;
  return keys.map((key) => ({ key, from: col(a, key), to: col(b, key), delta: col(b, key) - col(a, key) }));
}
export { LOWER as LOWER_IS_BETTER } from "@/sim/scenario";
export function rowText(key: RowKey, v: number, f: Formats) {
  if (key === "population" || key === "employed") return f.compact(v);
  if (key === "gdp" || key === "cash" || key === "revenue" || key === "operating" || key === "capital" || key === "emergency" || key === "industry") return f.money(v);
  if (key === "skill") return f.two(v);
  return key === "satisfaction" || key === "air" || key === "traffic" || key === "infrastructure" ? f.one(v) : f.percent(v, 1);
}
export function deltaText(key: RowKey, v: number, f: Formats) {
  const sign = v > 0 ? "+" : "";
  if (key === "population" || key === "employed") return sign + (v < 0 ? "−" : "") + f.compact(Math.abs(v));
  if (key === "gdp" || key === "cash" || key === "revenue" || key === "operating" || key === "capital" || key === "emergency" || key === "industry") return f.moneyDelta(v);
  if (key === "skill") return Math.abs(v) < 0.005 ? "0" : (v > 0 ? "+" : "−") + f.two(Math.abs(v));
  return f.delta(v);
}
