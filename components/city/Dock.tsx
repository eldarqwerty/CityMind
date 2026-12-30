"use client";
import { useEffect, useRef, useState } from "react";
import { Hammer, LandPlot, Layers, Minus, Moon, Orbit, Plus, RotateCcw, RotateCw, Snowflake, Sun, SunMoon, Sunset, X } from "lucide-react";
import { CATALOG, KINDS, type Category } from "@/sim/catalog";
import { getLayout } from "@/sim/layout";
import { LAYER_IDS, LAYERS, layerColor, layerRange, layerValue } from "@/sim/layers";
import { objects } from "@/sim/placement";
import { useGame } from "@/lib/game";
import { useT } from "@/lib/i18n";
import { usePad } from "@/lib/pointer";
import { isWinter, useUI, type Light } from "@/lib/ui";
import { layerText } from "@/lib/view";
import { Button, cn, IconButton, Segmented } from "../ui";
import { Menu, MenuItem } from "../ui/Menu";
import { why } from "./Inspector";
import { KIND_ICON } from "./kinds";

const CATEGORIES: Category[] = ["housing", "business", "services", "infrastructure", "resources"];
const LIGHT = { day: Sun, sunset: Sunset, night: Moon, auto: SunMoon };

function Tray({ onClose }: { onClose: () => void }) {
  const [category, setCategory] = useState<Category>("services");
  const cash = useGame((s) => s.state!.cash), tool = useUI((s) => s.tool), pickTool = useUI((s) => s.pickTool);
  const { t, f } = useT();
  return (
    <div className="panel sheet mb-2 w-[min(calc(100vw-16px),640px)] p-2" data-tray>
      <div className="flex items-center gap-2"><Segmented label={t("build.category")} className="scroll flex-1 [scrollbar-width:none]" value={category} onChange={setCategory} options={CATEGORIES.map((c) => ({ value: c, label: t("category." + c) }))} /><IconButton label={t("ui.close")} onClick={onClose}><X size={16} /></IconButton></div>
      <ul className="scroll mt-2 flex gap-1 pb-1">
        {category === "resources" ? <li className="flex-none"><button type="button" data-land onClick={() => { useUI.getState().set({ section: "construction", tool: null }); useUI.getState().fly({ type: "reset" }); onClose(); }} className="flex h-[74px] w-[104px] flex-col items-start justify-between rounded-md border border-dashed p-2 text-left hover:bg-[#1a2536]"><LandPlot size={18} className="text-warn" aria-hidden="true" /><span className="w-full"><span className="block text-xs">{t("plot.open")}</span></span></button></li> : null}
        {KINDS.filter((k) => CATALOG[k].category === category).map((k) => {
          const Icon = KIND_ICON[k], poor = cash < CATALOG[k].cost;
          return (
            <li key={k} className="flex-none"><button type="button" data-kind={k} aria-pressed={tool === k} onClick={() => pickTool(tool === k ? null : k)} className="flex h-[74px] w-[104px] flex-col items-start justify-between rounded-md border border-transparent p-2 text-left hover:bg-[#1a2536] aria-pressed:border-blue aria-pressed:bg-blue/15">
              <Icon size={18} className="text-cyan" aria-hidden="true" /><span className="w-full"><span className="block truncate text-xs">{t("kind." + k)}</span><span className={cn("num text-xs", poor ? "text-[#fca5a5]" : "text-soft")}>{f.money(CATALOG[k].cost)}{k === "road" ? t("build.perCell") : ""}</span></span>
            </button></li>
          );
        })}
      </ul>
    </div>
  );
}

export function Dock({ covered }: { covered: boolean }) {
  const { t } = useT();
  const { tool, layer, light, season, view, webgl, set, fly } = useUI();
  const [tray, setTray] = useState(false), visiting = useGame((s) => s.visiting);
  const Light = LIGHT[light], pad = usePad();
  return (
    <div className={cn("absolute inset-x-0 z-10 mx-auto flex w-fit flex-col items-center max-md:bottom-[66px] md:bottom-3", covered && "max-md:hidden")}>
      {tray ? <Tray onClose={() => setTray(false)} /> : null}
      <div role="toolbar" aria-label={t("dock.label")} className="panel flex items-center gap-0.5 p-1">
        {visiting ? null : <><button type="button" aria-expanded={tray} onClick={() => setTray(!tray)} className={cn("btn h-[34px]", tray || tool ? "bg-blue/20 text-[#8fbaff]" : "hover:bg-[#1a2536]")}><Hammer size={16} />{t("build.open")}</button>
        <span className="mx-1 h-5 border-l" /></>}
        <Menu up label={t("dock.layers")} buttonClass={cn("icon-btn", layer && "text-[#8fbaff]")} trigger={<Layers size={17} />} className="right-auto left-0 max-md:-left-20">
          {(close) => <><MenuItem pressed={!layer} onClick={() => { set({ layer: null }); close(); }}>{t("layer.none")}</MenuItem>{LAYER_IDS.map((l) => <MenuItem key={l} pressed={layer === l} onClick={() => { set({ layer: l }); close(); }}>{t("layer." + l)}</MenuItem>)}</>}
        </Menu>
        <IconButton label={t("camera.in")} onClick={() => fly({ type: "zoom", by: 0.72 })}><Plus size={17} /></IconButton>
        <IconButton label={t("camera.out")} onClick={() => fly({ type: "zoom", by: 1.4 })}><Minus size={17} /></IconButton>
        <span className="contents max-sm:hidden"><IconButton label={t("camera.left")} disabled={view === "2d" || !webgl} onClick={() => fly({ type: "rotate", by: -Math.PI / 4 })}><RotateCcw size={16} /></IconButton><IconButton label={t("camera.right")} disabled={view === "2d" || !webgl} onClick={() => fly({ type: "rotate", by: Math.PI / 4 })}><RotateCw size={16} /></IconButton></span>
        <Menu up label={t("camera.views")} trigger={<Orbit size={17} />}>
          {(close) => <>
            {(["reset", "iso", "top"] as const).map((c) => <MenuItem key={c} onClick={() => { fly({ type: c }); close(); }}>{t("camera." + c)}</MenuItem>)}
            <div className="my-1 border-t" />
            {(["3d", "2d"] as const).map((v) => <MenuItem key={v} pressed={webgl ? view === v : v === "2d"} onClick={() => { set({ view: v }); close(); }}>{t("view." + v)}</MenuItem>)}
            <div className="contents pointer-coarse:hidden"><div className="my-1 border-t" />{(["mouse", "touchpad"] as const).map((v) => <MenuItem key={v} pressed={pad === (v === "touchpad")} onClick={() => { set({ pointer: v }); close(); }}>{t("control." + v)}</MenuItem>)}</div>
          </>}
        </Menu>
        <Menu up label={t("light.label")} trigger={<Light size={17} />}>
          {(close) => <>{(Object.keys(LIGHT) as Light[]).map((l) => { const Icon = LIGHT[l]; return <MenuItem key={l} pressed={light === l} onClick={() => { set({ light: l }); close(); }}><Icon size={15} aria-hidden="true" />{t("light." + l)}</MenuItem>; })}
            <div className="my-1 border-t" />
            <MenuItem pressed={isWinter(season)} onClick={() => { set({ season: isWinter(season) ? "summer" : "winter" }); close(); }}><Snowflake size={15} aria-hidden="true" />{t("season.snow")}</MenuItem></>}
        </Menu>
      </div>
    </div>
  );
}

/** Shown once to people with a touchpad: the three moves of the camera. */
export function PadTip() {
  const pad = usePad(), { padRead, view, webgl, tool, set } = useUI(), { t } = useT();
  if (!pad || padRead || view === "2d" || !webgl || tool) return null;
  return (
    <section aria-label={t("pad.label")} data-pad className="panel sheet absolute inset-x-0 bottom-[64px] z-10 mx-auto flex w-fit items-center gap-4 py-2 pr-2 pl-4 text-[13px] max-lg:hidden pointer-coarse:hidden">
      {(["turn", "move", "zoom"] as const).map((k) => <span key={k}><b className="block font-medium">{t(`pad.${k}`)}</b><span className="text-soft">{t(`pad.${k}How`)}</span></span>)}
      <Button onClick={() => set({ padRead: true })}>{t("pad.ok")}</Button>
    </section>
  );
}

export function Legend({ covered }: { covered: boolean }) {
  const state = useGame((s) => s.state)!;
  const layer = useUI((s) => s.layer), set = useUI((s) => s.set);
  const { t, f } = useT();
  if (!layer) return null;
  const [lo, hi] = layerRange(layer), { districts } = getLayout(state.seed);
  const values = state.districts.map((d, i) => layerValue(layer, d, districts[i].area));
  const top = values.indexOf(Math.max(...values)), bottom = values.indexOf(Math.min(...values));
  const stops = Array.from({ length: 9 }, (_, i) => layerColor(layer, lo + ((hi - lo) * i) / 8)).join(", ");
  const good = LAYERS[layer].good;
  return (
    <section aria-label={t("legend.label")} data-legend className={cn("panel sheet absolute z-10 w-[264px] p-3 text-[13px] max-md:top-[108px] max-md:left-2", covered ? "max-md:hidden md:bottom-[68px] md:left-[calc(var(--rail,52px)+368px)]" : "md:bottom-3 md:left-[calc(var(--rail,52px)+12px)]")}>
      <div className="flex items-start justify-between gap-2"><h3 className="text-[13px]">{t("layer." + layer)}</h3><IconButton label={t("legend.off")} className="-mt-2 -mr-2" onClick={() => set({ layer: null })}><X size={15} /></IconButton></div>
      <div className="h-2 rounded-sm" style={{ background: `linear-gradient(90deg, ${stops})` }} />
      <div className="num mt-1 flex justify-between text-xs text-soft"><span>{layerText(layer, lo, f)}</span><span>{layerText(layer, (lo + hi) / 2, f)}</span><span>{layerText(layer, hi, f)}</span></div>
      <p className="mt-1 text-xs text-muted">{t("unit." + LAYERS[layer].unit)}{good === null ? "" : `. ${t(good ? "legend.highGood" : "legend.highBad")}`}</p>
      <p className="mt-2 text-xs text-soft">{t("legend.extremes", { top: t("district." + districts[top].id), max: layerText(layer, values[top], f), bottom: t("district." + districts[bottom].id), min: layerText(layer, values[bottom], f) })}</p>
    </section>
  );
}

/** Follows the pointer and names the object below it, with the value of the active layer. */
export function HoverTip() {
  const state = useGame((s) => s.state)!;
  const hover = useUI((s) => s.hover), layer = useUI((s) => s.layer);
  const ref = useRef<HTMLDivElement>(null);
  const { t, f } = useT();
  useEffect(() => {
    const move = (e: PointerEvent) => { if (ref.current) ref.current.style.transform = `translate(${Math.min(e.clientX + 14, innerWidth - 250)}px, ${e.clientY + 16}px)`; };
    addEventListener("pointermove", move, { passive: true });
    return () => removeEventListener("pointermove", move);
  }, []);
  const o = hover?.type === "building" ? objects(state).find((x) => x.id === hover.id) : undefined;
  const { districts } = getLayout(state.seed);
  return (
    <div ref={ref} aria-hidden="true" className={cn("pointer-events-none fixed top-0 left-0 z-30 max-w-60 rounded-md border bg-[#0b1018]/95 px-2.5 py-1.5 text-xs max-md:hidden", !o && "hidden")}>
      {o ? <><b className="block text-[13px] font-medium">{t("kind." + o.kind)}</b><span className="text-soft">{t("district." + districts[o.district].id)}</span>
        {layer ? <><span className="num mt-1 block">{t("layer." + layer)}: <b>{layerText(layer, layerValue(layer, state.districts[o.district], districts[o.district].area), f)}</b></span>{why(state, layer, o.district, t, f).slice(0, 2).map((r) => <span key={r} className="block text-soft">{r}</span>)}</> : null}</> : null}
    </div>
  );
}
