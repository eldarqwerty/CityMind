"use client";
import { useEffect, useMemo, useRef, useState } from "react";
import dynamic from "next/dynamic";
import Link from "next/link";
import { ChevronDown, Layers, Lock, Plus, X } from "lucide-react";
import { CATALOG, KINDS, type Kind } from "@/sim/catalog";
import { FUND_LIMITS, TAX_LIMITS } from "@/sim/config";
import { EVENT } from "@/sim/events";
import { LAYERS, type LayerId } from "@/sim/layers";
import { plotsOf } from "@/sim/land";
import { getLayout } from "@/sim/layout";
import { objects } from "@/sim/placement";
import { POLICIES, policyProgress, unmet, type Policy } from "@/sim/policies";
import { FUNDS, TAXES, type CityState, type Fund, type Ledger, type RowKey, type Tax } from "@/sim/types";
import { metric } from "@/sim/engine";
import { useGame } from "@/lib/game";
import { useT } from "@/lib/i18n";
import { decisionText, newsText, taxText } from "@/lib/text";
import { useUI, type Section } from "@/lib/ui";
import { deltaText, LOWER_IS_BETTER, rowText, series, yearly } from "@/lib/view";
import { Button, cn, IconButton, Segmented, Slider, Sparkline } from "../ui";
import { DepositIcon, DEPOSIT_COLOR } from "../DepositIcon";
import { CommandEffects } from "./Effects";
import { MarketPrice, run, showPlot } from "./Inspector";
import { KIND_ICON } from "./kinds";
import { MayorPanel } from "./Mayor";
import { Advice, Requests } from "./Advice";
import { Block, Draft } from "./shared";
import { SettingsPanel } from "./Settings";

const TrendChart = dynamic(() => import("../ui/TrendChart"), { ssr: false, loading: () => <div className="h-[180px]" /> });

function Metrics({ state, keys }: { state: CityState; keys: RowKey[] }) {
  const { t, f } = useT();
  return (
    <ul className="grid gap-0.5">
      {keys.map((k) => {
        const change = yearly(state, k), good = LOWER_IS_BETTER.has(k) ? change < 0 : change > 0, flat = Math.abs(change) < 0.05;
        return (
          <li key={k} className="grid grid-cols-[1fr_64px_auto] items-center gap-3 py-1">
            <span className="text-[13px] text-soft">{t("row." + k)}</span>
            <Sparkline className="h-6 w-16" values={series(state, k, 36).map((p) => p[k])} />
            <span className="num min-w-[92px] text-right text-[13px] font-semibold">{rowText(k, k === "cash" ? state.cash : metric(state, k), f)}{state.month ? <span className={cn("ml-1.5 text-xs font-medium", flat ? "text-muted" : good ? "text-good" : "text-[#fca5a5]")}>{deltaText(k, change, f)}</span> : null}</span>
          </li>
        );
      })}
    </ul>
  );
}
function Trend({ state, metricKey, title, zero }: { state: CityState; metricKey: RowKey; title?: string; zero?: boolean }) {
  const { t, f } = useT();
  const data = useMemo(() => series(state, metricKey), [state, metricKey]);
  return <Block title={title ?? t("row." + metricKey)}>{data.length > 2 ? <TrendChart label={t("row." + metricKey)} data={data} zero={zero} series={[{ id: metricKey, name: t("row." + metricKey), color: "#3984ff" }]} format={(v) => rowText(metricKey, v, f)} height={150} /> : <p className="text-[13px] text-soft">{t("chart.empty")}</p>}</Block>;
}

/* ---------- Budget controls ---------- */
function Funding({ state, keys }: { state: CityState; keys: readonly Fund[] }) {
  const { t, f } = useT();
  const [draft, setDraft] = useState<Partial<Record<Fund, number>>>({});
  const changed = keys.find((k) => draft[k] !== undefined && draft[k] !== state.funds[k]);
  return (
    <div className="grid gap-2.5">
      {keys.map((k) => <Slider key={k} label={t("fund." + k)} value={draft[k] ?? state.funds[k]} min={0} max={FUND_LIMITS[k].max} step={FUND_LIMITS[k].step} text={t("money.perMonth", { value: f.money(draft[k] ?? state.funds[k]) })} onInput={(v) => setDraft({ [k]: v })} onCommit={() => {}} />)}
      {changed ? <Draft state={state} command={{ type: "fund", key: changed, value: draft[changed]! }} onDone={() => setDraft({})} /> : null}
    </div>
  );
}
function Taxes({ state }: { state: CityState }) {
  const { t, f } = useT();
  const [draft, setDraft] = useState<Partial<Record<Tax, number>>>({});
  const changed = TAXES.find((k) => draft[k] !== undefined && draft[k] !== state.taxes[k]);
  return (
    <div className="grid gap-2.5">
      {TAXES.map((k) => <Slider key={k} label={t("tax." + k)} value={draft[k] ?? state.taxes[k]} min={TAX_LIMITS[k].min} max={TAX_LIMITS[k].max} step={TAX_LIMITS[k].step} text={taxText(draft[k] ?? state.taxes[k], f)} onInput={(v) => setDraft({ [k]: Math.round(v * 1e4) / 1e4 })} onCommit={() => {}} />)}
      {changed ? <Draft state={state} command={{ type: "tax", key: changed, value: draft[changed]! }} onDone={() => setDraft({})} /> : null}
    </div>
  );
}
/* ---------- Programmes ---------- */
function PolicyRow({ state, p }: { state: CityState; p: Policy }) {
  const { t, f } = useT();
  const [open, setOpen] = useState(false);
  const active = state.policies.find((x) => x.id === p.id), missing = unmet(state, p), progress = active && policyProgress(state, active);
  return (
    <li className="border-t first:border-t-0">
      <button type="button" aria-expanded={open} onClick={() => setOpen(!open)} className="flex min-h-11 w-full items-center gap-2 px-4 py-2 text-left hover:bg-[#141d2b]">
        <span className="min-w-0 flex-1"><span className="block text-[13px] font-medium">{t("policy." + p.id)}</span><span className="num block text-xs text-soft">{progress ? (progress.launched ? t("policy.effect", { percent: f.percent(progress.share * 100) }) : t("stage.left", { n: progress.left })) : `${f.money(p.cost)} + ${t("money.perMonth", { value: f.money(p.upkeep) })}`}</span></span>
        {active ? <span className="rounded-sm bg-blue/20 px-1.5 py-0.5 text-xs text-[#8fbaff]">{t(progress!.launched ? "policy.active" : "policy.preparing")}</span> : missing.length ? <Lock size={14} className="text-muted" aria-label={t("err.requirements")} /> : null}
        <ChevronDown size={15} className={cn("flex-none text-muted transition-transform", open && "rotate-180")} aria-hidden="true" />
      </button>
      {open ? (
        <div className="sheet grid gap-3 px-4 pb-4 text-[13px]">
          <dl className="grid gap-2 [&_dd]:text-soft [&_dt]:font-medium">
            <div><dt>{t("policy.benefits")}</dt><dd>{t(`policy.${p.id}.benefit`)}</dd></div>
            <div><dt>{t("policy.risks")}</dt><dd>{t(`policy.${p.id}.risk`)}</dd></div>
            <div><dt>{t("policy.long")}</dt><dd>{t(`policy.${p.id}.long`)}</dd></div>
            <div><dt>{t("policy.timing")}</dt><dd>{t("policy.timingText", { months: p.months, ramp: p.ramp })}</dd></div>
            <div><dt>{t("policy.requirements")}</dt><dd>{p.requires ? p.requires.map((r) => t(r.min !== undefined ? "policy.min" : "policy.max", { metric: t("row." + r.metric), value: rowText(r.metric, r.min ?? r.max!, f) })).join(", ") : t("policy.noRequirements")}</dd></div>
            <div><dt>{t("policy.metrics")}</dt><dd>{p.watch.map((w) => t("row." + w)).join(", ")}</dd></div>
          </dl>
          {active ? <Button tone="danger" onClick={() => run({ type: "policy", id: p.id, on: false })}>{t("policy.stop")}</Button> : (
            <>
              <CommandEffects state={state} command={{ type: "policy", id: p.id, on: true }} months={24} /><CommandEffects state={state} command={{ type: "policy", id: p.id, on: true }} months={120} />
              {missing.length ? <p className="text-warn">{t("err.requirements")}</p> : null}
              <Button tone="primary" disabled={!!missing.length || state.cash < p.cost} onClick={() => { if (run({ type: "policy", id: p.id, on: true })) useGame.getState().toast("good", "toast.policy"); }}>{t("policy.launch", { cost: f.money(p.cost) })}</Button>
            </>
          )}
        </div>
      ) : null}
    </li>
  );
}
function PolicyList({ state, ids }: { state: CityState; ids?: string[] }) {
  const { t } = useT();
  const [group, setGroup] = useState<Policy["group"] | "all">("all");
  const list = POLICIES.filter((p) => (ids ? ids.includes(p.id) : group === "all" || p.group === group));
  return (
    <section className="border-t py-4">
      <h3 className="mb-2.5 px-4 text-sm">{t("policy.title")}</h3>
      {ids ? null : <Segmented label={t("policy.title")} className="scroll mx-4 mb-2 [scrollbar-width:none]" value={group} onChange={setGroup} options={(["all", "economy", "social", "environment", "infrastructure"] as const).map((g) => ({ value: g, label: t(g === "all" ? "ui.all" : "group." + g) }))} />}
      <ul>{list.map((p) => <PolicyRow key={p.id} state={state} p={p} />)}</ul>
    </section>
  );
}

/* ---------- Economy ---------- */
const INCOME: (keyof Ledger)[] = ["incomeTax", "businessTax", "propertyTax", "other", "trade", "resources"];
const COST: (keyof Ledger)[] = ["services", "upkeep", "policies", "administration", "energyImport", "interest", "capital", "emergency"];
function BudgetTable({ state }: { state: CityState }) {
  const { t, f } = useT();
  const l = state.ledger, plus = INCOME.reduce((a, k) => a + l[k], 0), minus = COST.reduce((a, k) => a + l[k], 0);
  const line = (k: keyof Ledger, sign: number) => l[k] ? <tr key={k}><th scope="row" className="py-0.5 text-left font-normal text-soft">{t("ledger." + k)}</th><td className="num text-right">{f.moneyDelta(sign * l[k])}</td></tr> : null;
  return (
    <table className="w-full text-[13px]"><caption className="sr-only">{t("economy.ledger")}</caption>
      <tbody>{INCOME.map((k) => line(k, 1))}{COST.map((k) => line(k, -1))}<tr className="border-t font-semibold"><th scope="row" className="pt-1.5 text-left">{t("economy.balance")}</th><td className={cn("num pt-1.5 text-right", plus < minus ? "text-[#fca5a5]" : "text-good")}>{f.moneyDelta(plus - minus)}</td></tr></tbody>
    </table>
  );
}
function Economy({ state }: { state: CityState }) {
  const { t } = useT();
  const [tab, setTab] = useState<"budget" | "taxes" | "funds" | "policies">("budget");
  return (
    <>
      <div className="px-4 pb-3"><Segmented label={t("section.economy")} value={tab} onChange={setTab} options={(["budget", "taxes", "funds", "policies"] as const).map((v) => ({ value: v, label: t("economy." + v) }))} /></div>
      {tab === "budget" ? <><Block title={t("economy.ledger")}><BudgetTable state={state} /></Block><Block title={t("economy.indicators")}><Metrics state={state} keys={["gdp", "industry", "unemployment", "skill"]} /></Block><Trend state={state} metricKey="cash" zero={false} /><Trend state={state} metricKey="gdp" /></>
        : tab === "taxes" ? <Block title={t("economy.taxes")}><p className="mb-3 text-[13px] text-soft">{t("economy.taxHint")}</p><Taxes state={state} /></Block>
        : tab === "funds" ? <Block title={t("economy.funds")}><p className="mb-3 text-[13px] text-soft">{t("economy.fundHint")}</p><Funding state={state} keys={FUNDS} /></Block> : <PolicyList state={state} />}
    </>
  );
}

/* ---------- Topics share one structure and differ in data ---------- */
const TOPICS: Partial<Record<Section, { rows: RowKey[]; trend: RowKey; layers: LayerId[]; funds: Fund[]; policies: string[]; kinds: Kind[] }>> = {
  population: { rows: ["population", "employed", "unemployment", "housing", "satisfaction", "skill"], trend: "population", layers: ["density", "income", "landValue", "satisfaction"], funds: ["housing"], policies: ["affordableHousing", "publicSafety"], kinds: ["house", "apartments", "tower"] },
  transport: { rows: ["traffic", "infrastructure"], trend: "traffic", layers: ["traffic", "transit", "noise"], funds: ["transit", "maintenance"], policies: ["freeTransit", "smartTraffic", "roadModernization", "lowEmissionZones"], kinds: ["transit", "road"] },
  environment: { rows: ["air", "renewable", "shortage"], trend: "air", layers: ["airPollution", "noise", "energy"], funds: ["environment", "renewable"], policies: ["greenCity", "renewableTransition", "wasteReform", "reforestation", "lowEmissionZones"], kinds: ["park", "solar", "recycling"] },
  services: { rows: ["education", "healthcare", "satisfaction", "infrastructure"], trend: "healthcare", layers: ["healthcare", "education"], funds: ["education", "healthcare"], policies: ["healthcareExpansion", "educationReform", "universityDevelopment", "waterUpgrade", "publicSafety"], kinds: ["school", "clinic", "hospital", "university", "police", "fire"] },
};
function Topic({ state, id }: { state: CityState; id: Section }) {
  const { t, f } = useT();
  const topic = TOPICS[id]!, layer = useUI((s) => s.layer), set = useUI((s) => s.set), pickTool = useUI((s) => s.pickTool);
  return (
    <>
      <Block title={t("topic.now")}><Metrics state={state} keys={topic.rows} /></Block>
      <Block title={t("topic.map")}><div className="flex flex-wrap gap-1.5">{topic.layers.map((l) => <button key={l} type="button" aria-pressed={layer === l} onClick={() => set({ layer: layer === l ? null : l })} className="btn btn-quiet aria-pressed:border-blue aria-pressed:text-[#8fbaff]"><Layers size={14} aria-hidden="true" />{t("layer." + l)}</button>)}</div></Block>
      {id === "population" ? <Districts state={state} /> : null}
      <Trend state={state} metricKey={topic.trend} />
      <Block title={t("economy.funds")}><Funding state={state} keys={topic.funds} /></Block>
      <Block title={t("topic.build")}><ul className="grid gap-0.5">{topic.kinds.map((k) => { const Icon = KIND_ICON[k]; return <li key={k}><button type="button" onClick={() => pickTool(k)} className="flex min-h-9 w-full items-center gap-2.5 rounded-sm px-2 text-left text-[13px] hover:bg-[#1a2536]"><Icon size={16} className="text-cyan" aria-hidden="true" /><span className="flex-1">{t("kind." + k)}</span><span className="num text-soft">{f.money(CATALOG[k].cost)}</span><Plus size={14} className="text-muted" aria-hidden="true" /></button></li>; })}</ul></Block>
      <PolicyList state={state} ids={topic.policies} />
    </>
  );
}
function Districts({ state }: { state: CityState }) {
  const { t, f } = useT();
  const { set, fly } = useUI(), { districts } = getLayout(state.seed);
  return (
    <Block title={t("topic.districts")}>
      <table className="w-full text-[13px]">
        <thead className="text-xs text-muted"><tr><th className="pb-1 text-left font-normal">{t("topic.district")}</th><th className="pb-1 text-right font-normal">{t("dm.population")}</th><th className="pb-1 text-right font-normal">{t("dm.jobs")}</th></tr></thead>
        <tbody>{districts.map((d, i) => <tr key={d.id} className="border-t"><th scope="row" className="py-1.5 text-left font-normal"><button type="button" className="text-left hover:text-cyan" onClick={() => { set({ selection: { type: "district", id: i } }); fly({ type: "focus", x: d.x, z: d.z, distance: 42 }); }}>{t("district." + d.id)}</button></th><td className="num text-right">{f.int(state.districts[i].population)}</td><td className="num text-right">{f.int(state.districts[i].jobs)}</td></tr>)}</tbody>
      </table>
    </Block>
  );
}

/* ---------- Overview, construction, history ---------- */
function Events({ state }: { state: CityState }) {
  const { t, f } = useT();
  const { districts } = getLayout(state.seed);
  if (!state.events.length) return <p className="text-[13px] text-soft">{t("events.none")}</p>;
  return (
    <ul className="grid gap-3">
      {state.events.map((e) => {
        const spec = EVENT.get(e.id)!, left = e.startedAt + e.months - state.month;
        return (
          <li key={e.uid} data-event={e.id} className={cn("border-l-2 pl-3", spec.tone === "bad" ? "border-l-warn" : "border-l-good")}>
            <h4 className="text-[13px] font-semibold">{t("event." + e.id)}</h4><p className="text-xs text-muted">{t("district." + districts[e.district].id)} · {t("stage.left", { n: Math.max(0, left) })}</p>
            <p className="mt-1 text-[13px] text-soft">{t(`event.${e.id}.text`)}</p>
            {e.response ? <p className="mt-1.5 text-[13px] text-good">{t("events.chosen", { option: t("option." + e.response) })}</p> : (
              <div className="mt-2 flex flex-wrap gap-1.5">{spec.options.map((o) => <Button key={o.id} disabled={state.cash < o.cost} onClick={() => run({ type: "respond", uid: e.uid, option: o.id })}>{t("option." + o.id)}<span className="num text-soft">{f.money(o.cost)}</span></Button>)}</div>
            )}
          </li>
        );
      })}
    </ul>
  );
}
function Overview({ state }: { state: CityState }) {
  const { t, f } = useT();
  return (
    <>
      <Block title={t("advice.title")}><Advice state={state} /></Block>
      {state.requests.length ? <Block title={t("request.title")}><Requests state={state} /></Block> : null}
      <Block title={t("overview.metrics")}><Metrics state={state} keys={["gdp", "unemployment", "satisfaction", "air", "education", "healthcare", "traffic", "infrastructure"]} /></Block>
      <Block title={t("overview.events")}><Events state={state} /></Block>
      <Block title={t("overview.news")}><ol className="grid gap-2">{state.news.slice(0, 8).map((n, i) => <li key={i} className="grid grid-cols-[66px_1fr] gap-2 text-[13px]"><span className="num text-xs leading-5 text-muted">{f.date(n.month)}</span><span className={n.tone === "bad" ? "text-[#fca5a5]" : "text-soft"}>{newsText(n, t, f)}</span></li>)}</ol></Block>
    </>
  );
}
function ConstructionPanel({ state }: { state: CityState }) {
  const { t, f } = useT();
  const { pickTool, set, fly, tool } = useUI();
  const running = useMemo(() => objects(state).filter((o) => o.monthsLeft > 0), [state]);
  return (
    <>
      <Block title={t("build.running")}>
        {running.length ? <ul className="grid gap-1">{running.map((o) => <li key={o.id}><button type="button" className="grid w-full grid-cols-[1fr_auto] rounded-sm px-2 py-1.5 text-left text-[13px] hover:bg-[#1a2536]" onClick={() => { set({ selection: { type: "building", id: o.id } }); fly({ type: "focus", x: o.x + o.w / 2, z: o.z + o.d / 2, distance: 26 }); }}><span>{t("kind." + o.kind)}</span><span className="num text-soft">{t("stage.left", { n: o.monthsLeft })}</span></button></li>)}</ul> : <p className="text-[13px] text-soft">{t("build.none")}</p>}
      </Block>
      <Block title={t("plot.title")}>
        <p className="mb-2 text-[13px] text-soft">{t("plot.intro")}</p>
        <ul className="grid gap-0.5" data-plots>{plotsOf(state.seed).toSorted((a, b) => a.price - b.price).map((p) => {
          const own = state.land.includes(p.id);
          return <li key={p.id}><button type="button" data-plot-row={p.id} onClick={() => showPlot(p)} className="flex min-h-10 w-full items-center gap-2.5 rounded-sm px-2 text-left text-[13px] hover:bg-[#1a2536]"><span className="grid size-6 flex-none place-items-center rounded-sm text-white" style={{ background: DEPOSIT_COLOR[p.deposit] }}><DepositIcon deposit={p.deposit} size={16} /></span><span className="min-w-0 flex-1">{t("deposit." + p.deposit)}<span className="block text-xs text-muted">{t("side." + p.side)}</span></span><MarketPrice state={state} deposit={p.deposit} /><span className={cn("num w-14 text-right", own ? "text-good" : "text-soft")}>{own ? t("plot.own") : f.money(p.price)}</span></button></li>;
        })}</ul>
      </Block>
      {(["resources", "housing", "business", "services", "infrastructure"] as const).map((c) => (
        <Block key={c} title={t("category." + c)}>
          <ul className="grid gap-0.5">{KINDS.filter((k) => CATALOG[k].category === c).map((k) => { const Icon = KIND_ICON[k]; return <li key={k}><button type="button" aria-pressed={tool === k} onClick={() => pickTool(k)} className="flex min-h-9 w-full items-center gap-2.5 rounded-sm px-2 text-left text-[13px] hover:bg-[#1a2536] aria-pressed:bg-blue/15"><Icon size={16} className="text-cyan" aria-hidden="true" /><span className="flex-1">{t("kind." + k)}</span><span className="num text-xs text-muted">{t("span.months", { n: CATALOG[k].months })}</span><span className="num w-14 text-right text-soft">{f.money(CATALOG[k].cost)}</span></button></li>; })}</ul>
        </Block>
      ))}
    </>
  );
}
function HistoryPanel({ state }: { state: CityState }) {
  const { t, f } = useT();
  return (
    <>
      <Trend state={state} metricKey="satisfaction" />
      <Block title={t("history.decisions")}>
        {state.decisions.length ? <ol className="grid gap-2">{state.decisions.slice(0, 60).map((d, i) => <li key={i} className="grid grid-cols-[66px_1fr_auto] gap-2 text-[13px]"><span className="num text-xs leading-5 text-muted">{f.date(d.month)}</span><span>{decisionText(d, t, f)}{d.source === "council" ? <span className="block text-xs text-cyan">{t("history.council")}</span> : null}</span><span className="num text-soft">{d.cost ? f.money(d.cost) : ""}</span></li>)}</ol> : <p className="text-[13px] text-soft">{t("history.none")}</p>}
      </Block>
    </>
  );
}
function LinkPanel({ id }: { id: "council" | "scenarios" }) {
  const { t } = useT();
  const set = useUI((s) => s.set);
  return (
    <div className="grid gap-3 px-4 pb-4">
      <p className="text-[13px] text-soft">{t(`${id}.intro`)}</p>
      {id === "council" ? <Button tone="primary" onClick={() => set({ assistant: true, section: null })}>{t("assistant.open")}</Button> : null}
      <Link href={"/" + id} className={cn("btn", id === "council" ? "btn-quiet" : "btn-primary")}>{t(`${id}.openPage`)}</Link>
    </div>
  );
}

export function SectionPanel() {
  const state = useGame((s) => s.state)!;
  const section = useUI((s) => s.section), set = useUI((s) => s.set);
  const { t } = useT();
  const heading = useRef<HTMLHeadingElement>(null);
  useEffect(() => { heading.current?.focus({ preventScroll: true }); }, [section]);
  if (!section) return null;
  return (
    <section key={section} aria-labelledby="section-title" data-section={section} className="sheet scroll absolute z-10 bg-[#0b1018]/94 backdrop-blur-xl md:top-[53px] md:bottom-0 md:left-[var(--rail,52px)] md:w-[356px] md:border-r max-md:inset-x-0 max-md:bottom-[58px] max-md:max-h-[62svh] max-md:rounded-t-lg max-md:border-t">
      <div className="sticky top-0 z-10 flex items-center justify-between bg-[#0b1018] px-4 py-2.5"><h2 ref={heading} id="section-title" tabIndex={-1} className="text-base outline-none">{t("section." + section)}</h2><IconButton label={t("ui.close")} className="-mr-2" onClick={() => set({ section: null })}><X size={17} /></IconButton></div>
      {section === "overview" ? <Overview state={state} /> : section === "mayor" ? <MayorPanel state={state} /> : section === "construction" ? <ConstructionPanel state={state} /> : section === "economy" ? <Economy state={state} /> : section === "history" ? <HistoryPanel state={state} />
        : section === "settings" ? <SettingsPanel /> : section === "council" || section === "scenarios" ? <LinkPanel id={section} /> : <Topic state={state} id={section} />}
    </section>
  );
}
export { LAYERS };
