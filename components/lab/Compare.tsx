"use client";
import { useMemo, useState } from "react";
import { LAYER_IDS, type LayerId } from "@/sim/layers";
import { getLayout } from "@/sim/layout";
import { metric } from "@/sim/engine";
import type { CityState } from "@/sim/types";
import { useT } from "@/lib/i18n";
import { layerView, sceneObjects } from "@/lib/view";
import CityMap2D from "../scene/CityMap2D";
import { Segmented } from "../ui";

function StateMap({ state, layer, label }: { state: CityState; layer: LayerId | null; label: string }) {
  const { t, f } = useT();
  const layout = getLayout(state.seed), all = useMemo(() => sceneObjects(state), [state]);
  const buildings = useMemo(() => all.filter((o) => o.kind !== "road"), [all]), roads = useMemo(() => all.filter((o) => o.kind === "road"), [all]);
  const heat = layerView(state, layer, f);
  return <CityMap2D interactive={false} layout={layout} land={state.land} buildings={buildings} roads={roads} congestion={metric(state, "traffic")} colors={heat.colors} districtValues={heat.values} routes={false} preview={null} districtNames={layout.districts.map((d) => t("district." + d.id))} onCell={() => {}} label={label} />;
}
export interface Option { id: string; name: string; state: CityState }
/** Two futures of one city: a divider over one map or two maps next to each other. */
export function Compare({ options, before }: { options: Option[]; before: Option }) {
  const { t } = useT();
  const all = [before, ...options];
  const [left, setLeft] = useState("now"), [right, setRight] = useState(""), [mode, setMode] = useState<"slider" | "pair">("slider"), [layer, setLayer] = useState<LayerId | "">("airPollution"), [cut, setCut] = useState(50);
  const a = all.find((o) => o.id === left) ?? before, b = all.find((o) => o.id === right) ?? options[Math.min(1, options.length - 1)] ?? before;
  const select = (value: string, set: (v: string) => void, label: string) => <select aria-label={label} className="field w-auto max-w-[46%]" value={value} onChange={(e) => set(e.target.value)}>{all.map((o) => <option key={o.id} value={o.id}>{o.name}</option>)}</select>;
  const shown = layer || null;
  return (
    <div data-compare={mode}>
      <div className="mb-3 flex flex-wrap items-center gap-2">
        {select(a.id, setLeft, t("lab.left"))}{select(b.id, setRight, t("lab.right"))}
        <select aria-label={t("lab.layer")} className="field w-auto" value={layer} onChange={(e) => setLayer(e.target.value as LayerId | "")}><option value="">{t("lab.buildings")}</option>{LAYER_IDS.map((l) => <option key={l} value={l}>{t("layer." + l)}</option>)}</select>
        <Segmented className="ml-auto" label={t("lab.view")} value={mode} onChange={setMode} options={[{ value: "slider", label: t("lab.slider") }, { value: "pair", label: t("lab.pair") }]} />
      </div>
      {mode === "pair" ? (
        <div className="grid gap-3 md:grid-cols-2">{[a, b].map((o, i) => <figure key={i} className="m-0"><div className="aspect-[96/88] overflow-hidden rounded-md border"><StateMap state={o.state} layer={shown} label={o.name} /></div><figcaption className="mt-1.5 text-[13px] text-soft">{o.name}</figcaption></figure>)}</div>
      ) : (
        <div className="relative mx-auto aspect-[96/88] w-[min(100%,85svh)] overflow-hidden rounded-md border has-[input:focus-visible]:outline-2 has-[input:focus-visible]:outline-cyan">
          <div className="absolute inset-0"><StateMap state={b.state} layer={shown} label={b.name} /></div>
          <div className="absolute inset-0" style={{ clipPath: `inset(0 ${100 - cut}% 0 0)` }}><StateMap state={a.state} layer={shown} label={a.name} /></div>
          <div className="pointer-events-none absolute inset-y-0 w-0.5 -translate-x-1/2 bg-white" style={{ left: cut + "%" }}><span className="absolute top-1/2 left-1/2 grid h-9 w-6 -translate-1/2 place-items-center rounded-md bg-white text-xs font-bold text-[#0b1018]" aria-hidden="true">↔</span></div>
          <span className="panel absolute top-2.5 left-2.5 px-2 py-1 text-xs">{a.name}</span><span className="panel absolute top-2.5 right-2.5 px-2 py-1 text-xs">{b.name}</span>
          <input type="range" min={0} max={100} value={cut} onChange={(e) => setCut(+e.target.value)} aria-label={t("lab.divider", { left: a.name, right: b.name })} className="absolute inset-0 size-full cursor-ew-resize touch-pan-y opacity-0" />
        </div>
      )}
    </div>
  );
}
