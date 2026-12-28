"use client";
import { useMemo, useState } from "react";
import { Check } from "lucide-react";
import { advance, createCity, latest, reduce } from "@/sim/engine";
import { findSites, normalised } from "@/sim/scenario";
import { col, type CityState, type PlanItem, type RowKey } from "@/sim/types";
import { useT } from "@/lib/i18n";
import { useSeen } from "@/lib/seen";
import { deltaText } from "@/lib/view";
import { cn } from "../ui";

const CHOICES = [
  { id: "factory", name: "kind.factory", kind: "factory" }, { id: "techpark", name: "kind.techpark", kind: "techpark" }, { id: "hospital", name: "kind.hospital", kind: "hospital" },
  { id: "educationReform", name: "policy.educationReform" }, { id: "lowEmissionZones", name: "policy.lowEmissionZones" }, { id: "freeTransit", name: "policy.freeTransit" },
] as const;
const SHOWN: [keyof ReturnType<typeof normalised>, RowKey][] = [["economy", "gdp"], ["employment", "unemployment"], ["finance", "cash"], ["air", "air"], ["traffic", "traffic"], ["education", "education"], ["healthcare", "healthcare"], ["satisfaction", "satisfaction"]];
const MONTHS = 60;

/** Applies the choice to a copy of the start city. A step that is not affordable is refused by the model itself. */
function apply(city: CityState, id: string): CityState | null {
  const c = CHOICES.find((x) => x.id === id)!;
  let item: PlanItem;
  if ("kind" in c) { const s = findSites(city, c.kind, 1)[0]; if (!s) return null; item = { type: "build", kind: c.kind, x: s.x, z: s.z, rot: s.rot }; } else item = { type: "policy", id: c.id, on: true };
  const r = reduce(city, item);
  return r.ok ? r.state : null;
}
export function Demo() {
  const { t, f } = useT();
  const [ref, seen] = useSeen<HTMLElement>(), [picked, setPicked] = useState<string[]>(["factory", "freeTransit"]);
  const start = useMemo(() => createCity(), []);
  const base = useMemo(() => (seen ? advance(start, MONTHS) : null), [seen, start]);
  const now = useMemo(() => picked.reduce<CityState>((s, id) => apply(s, id) ?? s, start), [picked, start]);
  const cost = useMemo(() => Object.fromEntries(CHOICES.map((c) => { const next = picked.includes(c.id) ? null : apply(now, c.id), alone = apply(start, c.id); return [c.id, { price: alone ? start.cash - alone.cash : 0, open: picked.includes(c.id) || !!next }]; })), [now, picked, start]);
  const end = useMemo(() => (seen ? advance(now, MONTHS) : null), [seen, now]);
  const rows = base && end ? SHOWN.map(([axis, key]) => ({ axis, key, points: 100 * (normalised(end)[axis] - normalised(base)[axis]), delta: col(latest(end), key) - col(latest(base), key) })) : [];
  const scale = Math.max(12, ...rows.map((r) => Math.abs(r.points)));
  return (
    <section ref={ref} aria-labelledby="land-demo" className="mx-auto max-w-[1240px] px-5 py-24 md:py-32" data-land-demo={rows.length ? "ready" : "wait"}>
      <div className="panel grid overflow-hidden bg-surface lg:grid-cols-[minmax(0,1fr)_minmax(0,1.15fr)]">
        <div className="p-6 md:p-9"><h2 id="land-demo" className="text-[clamp(1.6rem,2.8vw,2.3rem)] leading-tight">{t("land.demo")}</h2><p className="mt-3 text-base text-soft">{t("land.demoText")}</p>
          <div role="group" aria-label={t("land.demo")} className="mt-6 grid gap-2">{CHOICES.map((c) => { const on = picked.includes(c.id); return (
            <button key={c.id} type="button" aria-pressed={on} disabled={!cost[c.id].open} onClick={() => setPicked(on ? picked.filter((x) => x !== c.id) : [...picked, c.id])} className="flex min-h-11 items-center gap-3 rounded-md border px-3 text-left hover:bg-raised disabled:opacity-45 aria-pressed:border-blue aria-pressed:bg-blue/15">
              <span aria-hidden="true" className={cn("grid size-5 flex-none place-items-center rounded-sm border", on && "border-blue bg-[#2a6fe6]")}>{on ? <Check size={14} /> : null}</span><span className="flex-1">{t(c.name)}</span><span className="num text-[13px] text-soft">{f.money(cost[c.id].price)}</span></button>
          ); })}</div>
          <p className="num mt-4 text-[13px] text-soft">{t("land.demoLeft", { value: f.money(now.cash) })}</p>
        </div>
        <div className="border-t bg-bg2 p-6 md:p-9 lg:border-t-0 lg:border-l" role="status"><h3 className="text-base">{t("land.demoResult")}</h3><p className="mb-5 text-[13px] text-muted">{t("land.demoBase")}</p>
          <dl className="grid gap-3">{rows.map((r) => { const flat = Math.abs(r.points) < 0.5, good = r.points > 0; return (
            <div key={r.key} className="grid grid-cols-[7.5rem_1fr_5rem] items-center gap-3 text-[13px] md:grid-cols-[9rem_1fr_5.5rem]"><dt className="text-soft">{t("row." + r.key)}</dt>
              <dd aria-hidden="true" className="relative h-4"><span className="absolute inset-y-0 left-1/2 w-px bg-[#3a4b64]" /><span className={cn("absolute inset-y-0.5 transition-all duration-500", flat ? "bg-muted" : good ? "rounded-r-sm bg-good" : "rounded-l-sm bg-bad")} style={good ? { left: "50%", width: (r.points / scale) * 50 + "%" } : { right: "50%", width: (-r.points / scale) * 50 + "%" }} /></dd>
              <dd className={cn("num text-right font-medium", flat ? "text-soft" : good ? "text-good" : "text-bad")}>{deltaText(r.key, r.delta, f)}</dd></div>
          ); })}</dl>
        </div>
      </div>
    </section>
  );
}
