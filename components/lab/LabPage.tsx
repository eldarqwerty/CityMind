"use client";
import { useMemo, useState, useSyncExternalStore } from "react";
import dynamic from "next/dynamic";
import { CloudUpload, Download, Pencil, Plus, RefreshCw } from "lucide-react";
import { GOALS, STRATEGIES, type Goal } from "@/sim/scenario";
import { col, type CityState, type RowKey } from "@/sim/types";
import { useCloud } from "@/lib/cloud";
import { download } from "@/lib/files";
import { digest } from "@/sim/schema";
import { MODEL_VERSION } from "@/lib/text";
import { useGame } from "@/lib/game";
import { useT } from "@/lib/i18n";
import { loadCustom, saveCustom, strategyOf, useScenarios, useSensitivity, type Custom } from "@/lib/lab";
import type { LabResult } from "@/lib/lab.worker";
import { deltaText, LOWER_IS_BETTER, rowText } from "@/lib/view";
import { PageHeader } from "../PageHeader";
import { Button, cn, IconButton, Segmented, TableBox } from "../ui";
import type { Serie } from "../ui/TrendChart";
import { StrategyEditor, useActionText } from "./StrategyEditor";

const TrendChart = dynamic(() => import("../ui/TrendChart"), { ssr: false, loading: () => <div className="h-[330px]" /> });
const RadarView = dynamic(() => import("../ui/RadarView"), { ssr: false, loading: () => <div className="h-[330px]" /> });
const Compare = dynamic(() => import("./Compare").then((m) => m.Compare), { ssr: false });
/** The same order as in TrendChart. A scenario keeps its colour while it stays on the page. */
const COLORS = ["#3984ff", "#e07b39", "#1ba784", "#c05fd1", "#b8921f"], GRAY = "#8494ab";
const HORIZONS = [1, 3, 5, 10, 20];
export const METRICS: RowKey[] = ["gdp", "cash", "unemployment", "population", "air", "education", "healthcare", "satisfaction", "infrastructure", "traffic"];
const RADAR = ["economy", "employment", "air", "traffic", "education", "healthcare", "satisfaction", "infrastructure", "finance"] as const;
const total = (r: LabResult, key: RowKey) => r.rows.slice(1).reduce((a, row) => a + col(row, key), 0);
const noop = () => () => {};

export function LabPage() {
  const { t } = useT();
  const live = useGame((s) => s.state);
  const mounted = useSyncExternalStore(noop, () => true, () => false);
  return (
    <>
      <PageHeader current="scenarios" />
      <main id="main" className="mx-auto max-w-[1240px] px-4 py-8 md:px-6">
        <h1 className="text-2xl">{t("lab.title")}</h1><p className="mt-1 max-w-[70ch] text-soft">{t("lab.intro")}</p>
        {live && mounted ? <Lab live={live} /> : <p role="status" className="py-24 text-center text-soft">{t("ui.loading")}</p>}
      </main>
    </>
  );
}

function Lab({ live }: { live: CityState }) {
  const { t, f } = useT();
  const action = useActionText();
  const user = useCloud((s) => s.user), insert = useCloud((s) => s.insert), toast = useGame((s) => s.toast);
  // The snapshot is fixed, so the running city does not shift the comparison
  const [source, setSource] = useState(live), [years, setYears] = useState(10), [custom, setCustom] = useState<Custom[]>(loadCustom);
  const [slots, setSlots] = useState<(string | null)[]>(["industrial", "sustainable", "social", "innovation", null]);
  const [metric, setMetric] = useState<RowKey>("gdp"), [goal, setGoal] = useState<Goal>("balanced"), [editing, setEditing] = useState<Custom | null>(null);
  const chosen = ["baseline", ...slots.filter((x) => x !== null)];
  const strategies = chosen.flatMap((id) => { const s = strategyOf(id, custom); return s ? [{ id: s.id, actions: s.actions, reserve: s.reserve }] : []; });
  const { results, months, ms, failed } = useScenarios(source, strategies, years * 12);
  const name = (id: string) => custom.find((c) => c.id === id)?.name ?? t("strategy." + id);
  const color = (id: string) => (id === "baseline" ? GRAY : COLORS[Math.max(0, slots.indexOf(id))]);
  const toggle = (id: string) => setSlots((s) => { if (s.includes(id)) return s.map((x) => (x === id ? null : x)); const free = s.indexOf(null); return free < 0 ? s : s.map((x, i) => (i === free ? id : x)); });
  const shown = results.filter((r) => chosen.includes(r.id) && (r.id === "baseline" || custom.some((c) => c.id === r.id) || STRATEGIES.some((s) => s.id === r.id)));
  const base = shown.find((r) => r.id === "baseline");
  const series: Serie[] = shown.map((r) => ({ id: r.id, name: name(r.id), color: color(r.id), dashed: r.id === "baseline" }));
  const lines = useMemo(() => { const step = months > 120 ? 3 : 1; return (results[0]?.rows ?? []).flatMap((row, i, all) => (i % step === 0 || i === all.length - 1 ? [{ month: row[0], ...Object.fromEntries(results.map((r) => [r.id, col(r.rows[i], metric)])) } as { month: number } & Record<string, number>] : [])); }, [results, metric, months]);
  const radar = RADAR.map((k) => ({ name: t("axis." + k), ...Object.fromEntries(shown.map((r) => [r.id, r.radar[k] * 100])) }));
  const ranking = shown.toSorted((a, b) => b.scores[goal] - a.scores[goal]), top = ranking[0];
  const save = (list: Custom[]) => { setCustom(list); saveCustom(list); };
  const last = (r: LabResult, key: RowKey) => col(r.rows.at(-1)!, key);
  const exportCsv = () => download("citymind-scenarios.csv", ["scenario,months," + METRICS.join(","), ...shown.map((r) => [r.id, months, ...METRICS.map((k) => last(r, k))].join(","))].join("\r\n") + "\r\n", "text/csv;charset=utf-8");
  const snapshot = async () => {
    const payload = { start: { name: source.name, seed: source.seed, month: source.month, digest: digest(source) }, strategies, results: shown.map((r) => ({ id: r.id, scores: r.scores, final: r.rows.at(-1), applied: r.applied })) };
    const ok = await insert("scenario_snapshots", { title: `${source.name}, ${f.date(source.month)}`, model_version: MODEL_VERSION, months, payload });
    toast(ok ? "good" : "bad", ok ? "toast.saved" : "account.error");
  };
  const Swatch = (id: string) => <svg width="14" height="4" className="flex-none" aria-hidden="true"><line x1="0" x2="14" y1="2" y2="2" stroke={color(id)} strokeWidth="3" strokeDasharray={id === "baseline" ? "4 3" : undefined} /></svg>;
  return (
    <>
      <div className="mt-6 flex flex-wrap items-center gap-x-4 gap-y-3 border-y py-3">
        <div className="flex flex-wrap items-center gap-1.5" role="group" aria-label={t("lab.choose")}>
          {[...STRATEGIES.filter((s) => s.id !== "baseline"), ...custom].map((s) => {
            const on = slots.includes(s.id), own = custom.find((c) => c.id === s.id);
            return <span key={s.id} className={cn("flex items-center rounded-md border", on ? "border-[#3a4c67] bg-[#18233a]" : "text-soft")}><button type="button" aria-pressed={on} disabled={!on && !slots.includes(null)} onClick={() => toggle(s.id)} className="flex min-h-8 items-center gap-2 px-2.5 text-[13px] disabled:opacity-50">{on ? Swatch(s.id) : null}{name(s.id)}</button>{own ? <IconButton label={t("lab.edit", { name: own.name })} className="size-8" onClick={() => setEditing(own)}><Pencil size={14} /></IconButton> : null}</span>;
          })}
          <Button disabled={custom.length >= 8} onClick={() => setEditing({ id: "own-" + crypto.randomUUID().slice(0, 8), name: "", actions: [], reserve: 25 })}><Plus size={15} />{t("lab.create")}</Button>
        </div>
        <Segmented className="ml-auto max-sm:ml-0 max-sm:w-full" label={t("lab.horizon")} value={years} onChange={setYears} options={HORIZONS.map((y) => ({ value: y, label: t("lab.years", { n: y }) }))} />
      </div>
      <p className="mt-2 flex flex-wrap items-center gap-x-3 text-[13px] text-muted" data-lab={shown.length ? "ready" : "busy"} data-months={months}>
        {t("lab.snapshot", { city: source.name, date: f.date(source.month) })}
        {source !== live ? <button type="button" className="flex items-center gap-1 text-cyan hover:underline" onClick={() => setSource(live)}><RefreshCw size={13} aria-hidden="true" />{t("lab.refresh")}</button> : null}
        {ms ? <span className="num">{t("lab.time", { n: f.int(ms) })}</span> : null}
      </p>
      {failed ? <p role="alert" className="py-10 text-bad">{t("lab.failed")}</p> : null}
      {!shown.length || !base || !top ? (failed ? null : <p role="status" className="py-24 text-center text-soft">{t("lab.busy")}</p>) : (
        <>
          <section className="mt-8 grid gap-x-10 gap-y-8 lg:grid-cols-[minmax(0,1.55fr)_minmax(0,1fr)]">
            <div>
              <div className="mb-3 flex items-center justify-between gap-3"><h2 className="text-base">{t("lab.trends")}</h2><select aria-label={t("lab.metric")} className="field w-auto" value={metric} onChange={(e) => setMetric(e.target.value as RowKey)}>{METRICS.map((k) => <option key={k} value={k}>{t("row." + k)}</option>)}</select></div>
              <TrendChart height={330} label={t("row." + metric)} data={lines} series={series} format={(v) => rowText(metric, v, f)} />
            </div>
            <div><h2 className="mb-3 text-base">{t("lab.profile")}</h2><RadarView label={t("lab.profile")} data={radar} series={series} /><p className="text-xs text-muted">{t("lab.profileNote")}</p></div>
          </section>

          <section className="mt-10">
            <div className="mb-2 flex flex-wrap items-center gap-3"><h2 className="text-base">{t("lab.ranking")}</h2><select aria-label={t("lab.priority")} className="field w-auto" value={goal} onChange={(e) => setGoal(e.target.value as Goal)}>{GOALS.map((g) => <option key={g} value={g}>{t("goal." + g)}</option>)}</select></div>
            <ol data-ranking className="divide-y border-y">{ranking.map((r, i) => (
              <li key={r.id} className="grid grid-cols-[1.5rem_minmax(0,1fr)_3.5rem] sm:grid-cols-[1.5rem_minmax(0,14rem)_1fr_3.5rem] items-center gap-3 py-2"><span className="num text-muted">{i + 1}</span><span className="flex items-center gap-2">{Swatch(r.id)}<span className={i === 0 ? "font-semibold" : ""}>{name(r.id)}</span></span><span className="h-1.5 max-sm:order-last max-sm:col-span-2 max-sm:col-start-2 overflow-hidden rounded-xs bg-[#1a2536]"><span className="block h-full rounded-xs" style={{ width: r.scores[goal] + "%", background: color(r.id) }} /></span><b className="num text-right font-medium">{f.one(r.scores[goal])}</b></li>
            ))}</ol>
            <p className="mt-2 text-[13px] text-soft">{top.id === "baseline" ? t("lab.verdictBase") : t("lab.verdict", { name: name(top.id), diff: f.delta(top.scores[goal] - base.scores[goal]) })} {t("lab.scoreNote")}</p>
          </section>

          <section className="mt-10">
            <div className="mb-2 flex items-center justify-between gap-3"><h2 className="text-base">{t("lab.table", { n: months / 12 })}</h2><div className="flex gap-2">{user ? <Button onClick={snapshot}><CloudUpload size={15} />{t("lab.snapshotSave")}</Button> : null}<Button onClick={exportCsv}><Download size={15} />CSV</Button></div></div>
            <TableBox label={t("lab.title")}><table data-results className="w-full min-w-[760px] text-[13px]"><thead className="text-xs text-muted"><tr><th className="py-2 text-left font-normal">{t("lab.metric")}</th>{shown.map((r) => <th key={r.id} className="px-2 py-2 text-right font-normal"><span className="inline-flex items-center gap-1.5">{Swatch(r.id)}{name(r.id)}</span></th>)}</tr></thead>
              <tbody>{METRICS.map((k) => <tr key={k} className="border-t"><th scope="row" className="py-2 pr-3 text-left font-normal">{t("row." + k)}</th>{shown.map((r) => { const d = last(r, k) - last(base, k), good = LOWER_IS_BETTER.has(k) ? d < 0 : d > 0, flat = deltaText(k, d, f).replace(/[^1-9]/g, "") === ""; return <td key={r.id} className="num px-2 text-right">{rowText(k, last(r, k), f)}{r === base ? null : <span className={cn("block text-xs", flat ? "text-muted" : good ? "text-good" : "text-[#fca5a5]")}>{deltaText(k, d, f)}</span>}</td>; })}</tr>)}</tbody></table></TableBox>
          </section>

          <section className="mt-10">
            <h2 className="mb-2 text-base">{t("lab.costs")}</h2>
            <TableBox label={t("lab.title")}><table data-costs className="w-full min-w-[760px] text-[13px]"><thead className="text-xs text-muted"><tr>{["scenario", "spent", "running", "income", "budget", "score", "price"].map((k, i) => <th key={k} className={cn("px-2 py-2 font-normal", i ? "text-right" : "pl-0 text-left")}>{t("cost." + k)}</th>)}</tr></thead>
              <tbody>{shown.filter((r) => r !== base).map((r) => {
                const spent = total(r, "capital") - total(base, "capital"), running = total(r, "operating") - total(base, "operating"), income = total(r, "revenue") - total(base, "revenue"), budget = last(r, "cash") - last(base, "cash"), diff = r.scores.balanced - base.scores.balanced;
                return <tr key={r.id} className="border-t"><th scope="row" className="py-2 pr-3 text-left font-normal"><span className="flex items-center gap-2">{Swatch(r.id)}{name(r.id)}</span></th><td className="num px-2 text-right">{f.money(spent)}</td><td className="num px-2 text-right">{f.moneyDelta(running)}</td><td className="num px-2 text-right">{f.moneyDelta(income)}</td><td className={cn("num px-2 text-right", budget < 0 ? "text-[#fca5a5]" : "text-good")}>{f.moneyDelta(budget)}</td><td className={cn("num px-2 text-right", diff < 0 ? "text-[#fca5a5]" : "text-good")}>{f.delta(diff)}</td><td className="num px-2 text-right">{diff > 0.05 && budget < 0 ? f.money(-budget / diff) : diff > 0.05 ? t("cost.free") : t("cost.none")}</td></tr>;
              })}</tbody></table></TableBox>
            <p className="mt-2 max-w-[80ch] text-[13px] text-soft">{t("cost.note")}</p>
          </section>

          <section className="mt-10"><h2 className="mb-3 text-base">{t("lab.maps")}</h2><Compare before={{ id: "now", name: t("lab.now"), state: source }} options={shown.map((r) => ({ id: r.id, name: name(r.id), state: r.state }))} /></section>

          <section className="mt-10"><h2 className="mb-2 text-base">{t("lab.steps")}</h2>
            <div className="divide-y border-y">{shown.filter((r) => r !== base).map((r) => <details key={r.id} className="py-2.5"><summary className="flex flex-wrap items-center gap-x-3 text-[13px]"><span className="flex items-center gap-2">{Swatch(r.id)}{name(r.id)}</span><span className="text-muted">{t("lab.launched", { done: r.applied.length, all: r.applied.length + r.pending + r.skipped })}</span></summary><ol className="mt-2 grid gap-1 text-[13px]">{r.applied.map((a, i) => <li key={i} className="flex gap-4"><span className="num w-20 flex-none text-muted">{f.date(a.month)}</span><span>{action(a.action, a.district)}</span></li>)}</ol>{r.pending ? <p className="mt-1.5 text-xs text-soft">{t("lab.pending", { n: r.pending })}</p> : null}</details>)}</div>
          </section>
          <SensitivityView source={source} years={years} options={chosen.map((id) => ({ id, name: name(id) }))} find={(id) => strategyOf(id, custom)!} />
        </>
      )}
      {editing ? <StrategyEditor initial={editing} onClose={() => setEditing(null)} onSave={(c) => { save(custom.some((x) => x.id === c.id) ? custom.map((x) => (x.id === c.id ? c : x)) : [...custom, c]); if (!slots.includes(c.id)) toggle(c.id); setEditing(null); }} onDelete={custom.some((c) => c.id === editing.id) ? () => { save(custom.filter((c) => c.id !== editing.id)); setSlots(slots.map((x) => (x === editing.id ? null : x))); setEditing(null); } : undefined} /> : null}
    </>
  );
}

function SensitivityView({ source, years, options, find }: { source: CityState; years: number; options: { id: string; name: string }[]; find: (id: string) => NonNullable<ReturnType<typeof strategyOf>> }) {
  const { t, f } = useT();
  const [picked, setId] = useState("industrial"), [key, setKey] = useState<RowKey>("gdp"), { busy, result, failed, run, clear } = useSensitivity();
  const id = options.some((o) => o.id === picked) ? picked : options[0].id;
  const wide = result ? Math.max(1e-9, ...result.rows.flatMap((r) => [Math.abs(r.low - result.base), Math.abs(r.high - result.base)])) : 1;
  return (
    <section className="mt-10 pb-10"><h2 className="text-base">{t("sens.title")}</h2><p className="mt-1 max-w-[75ch] text-[13px] text-soft">{t("sens.intro")}</p>
      <div className="mt-3 flex flex-wrap gap-2"><select aria-label={t("cost.scenario")} className="field w-auto" value={id} onChange={(e) => { setId(e.target.value); clear(); }}>{options.map((o) => <option key={o.id} value={o.id}>{o.name}</option>)}</select><select aria-label={t("lab.metric")} className="field w-auto" value={key} onChange={(e) => { setKey(e.target.value as RowKey); clear(); }}>{METRICS.map((k) => <option key={k} value={k}>{t("row." + k)}</option>)}</select><Button tone="primary" disabled={busy} onClick={() => run(source, find(id), years * 12, key)}>{t(busy ? "lab.busy" : "sens.run")}</Button></div>
      {failed ? <p role="alert" className="mt-3 text-bad">{t("lab.failed")}</p> : null}
      {result ? (
        <TableBox label={t("lab.title")} className="mt-5"><table data-sensitivity className="w-full min-w-[680px] text-[13px]"><thead className="text-xs text-muted"><tr><th className="py-1.5 text-left font-normal">{t("sens.parameter")}</th><th className="px-2 text-right font-normal">−20%</th><th className="w-[46%] px-2 text-center font-normal">{t("sens.base", { value: rowText(key, result.base, f) })}</th><th className="px-2 text-right font-normal">+20%</th></tr></thead>
          <tbody>{result.rows.map((r) => <tr key={r.id} className="border-t"><th scope="row" className="py-1.5 pr-3 text-left font-normal">{t("param." + r.id)}</th><td className="num px-2 text-right text-soft">{deltaText(key, r.low - result.base, f)}</td><td className="px-2"><svg viewBox="-100 0 200 12" preserveAspectRatio="none" className="h-3 w-full" aria-hidden="true">{([[r.low, "#e07b39"], [r.high, "#3984ff"]] as const).map(([v, c], i) => { const w = ((v - result.base) / wide) * 98; return <rect key={c} x={Math.min(0, w)} y={i ? 6.5 : 0} width={Math.abs(w)} height={5} fill={c} />; })}<line x1="0" x2="0" y1="0" y2="12" stroke="#8494ab" strokeWidth="0.6" /></svg></td><td className="num px-2 text-right text-soft">{deltaText(key, r.high - result.base, f)}</td></tr>)}</tbody></table>
          <p className="mt-2 flex gap-5 text-xs text-soft"><span className="flex items-center gap-1.5"><svg width="12" height="6" aria-hidden="true"><rect width="12" height="6" fill="#e07b39" /></svg>−20%</span><span className="flex items-center gap-1.5"><svg width="12" height="6" aria-hidden="true"><rect width="12" height="6" fill="#3984ff" /></svg>+20%</span></p></TableBox>
      ) : null}
    </section>
  );
}
