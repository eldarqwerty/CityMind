"use client";
import { useMemo, useState } from "react";
import { ArrowUpFromLine, Focus, MapPin, MessagesSquare, Power, RotateCw, Trash2, X } from "lucide-react";
import { CATALOG, isBusiness, isResource, levelFactor, MAX_LEVEL, type Kind } from "@/sim/catalog";
import { CONFIG } from "@/sim/config";
import { DEPOSIT_OF, DEPOSIT_UNITS, districtAt, marketPrice, plotsOf, plotUnder, RESOURCE_OF, type Deposit, type Plot } from "@/sim/land";
import { getLayout } from "@/sim/layout";
import { drivers, LAYERS } from "@/sim/layers";
import { canUpgrade, demolishCost, objects, upgradeCost, upgradeMonths, type CityObject } from "@/sim/placement";
import { findSites, unserved } from "@/sim/sites";
import type { CityState, Command, DistrictState } from "@/sim/types";
import { useGame } from "@/lib/game";
import { useT } from "@/lib/i18n";
import { useUI } from "@/lib/ui";
import { layerText, usePlacement } from "@/lib/view";
import { DEPOSIT_COLOR, DepositIcon } from "../DepositIcon";
import { Button, cn, Dialog, IconButton, Meter, Sparkline } from "../ui";
import { CommandEffects } from "./Effects";

export function run(command: Command) {
  const error = useGame.getState().dispatch(command);
  if (error) useGame.getState().toast("bad", "err." + error);
  return !error;
}
/** Opens the building tool with a good site already chosen. */
export function planSite(state: CityState, kind: Exclude<Kind, "road">, district?: number, site = findSites(state, kind, 1, district)[0]) {
  const ui = useUI.getState();
  ui.pickTool(kind);
  if (!site) return;
  const size = CATALOG[kind].size, cell = { x: site.x + Math.floor(size[site.rot % 2] / 2), z: site.z + Math.floor(size[1 - (site.rot % 2)] / 2) };
  ui.set({ rot: site.rot, pinned: cell, cell, section: innerWidth < 768 ? null : ui.section });
  ui.fly({ type: "focus", ...cell, distance: 30 });
}
/** Selects a plot and brings the camera to it. */
export function showPlot(p: Plot) {
  const ui = useUI.getState();
  ui.set({ selection: { type: "plot", id: p.id }, tool: null, pinned: null, section: innerWidth < 768 ? null : ui.section });
  ui.fly({ type: "focus", x: p.x + p.w / 2, z: p.z + p.d / 2, distance: 34 });
}
const priceNow = (s: CityState, d: Deposit, month = s.month) => marketPrice(s.seed, d, month, CONFIG.resources.swing);
export function MarketPrice({ state, deposit }: { state: CityState; deposit: Deposit }) {
  const { f } = useT(), v = priceNow(state, deposit);
  return <span className={cn("num text-xs", v >= 1.03 ? "text-good" : v <= 0.97 ? "text-[#fca5a5]" : "text-muted")}>{f.percent(v * 100)}</span>;
}
/** The last three years of the price of a raw material against its normal level. */
function Market({ state, deposit }: { state: CityState; deposit: Deposit }) {
  const { t } = useT(), values = useMemo(() => Array.from({ length: 37 }, (_, i) => priceNow(state, deposit, state.month - 36 + i)), [state, deposit]);
  return (
    <div className="grid grid-cols-[1fr_84px_auto] items-center gap-3 rounded-md border bg-bg2 px-3 py-2 text-[13px]" title={t("plot.marketHint")}>
      <span>{t("plot.market")}<span className="block text-xs text-muted">{t("plot.marketNormal")}</span></span><Sparkline className="h-7 w-[84px]" values={values} /><MarketPrice state={state} deposit={deposit} />
    </div>
  );
}
/** What a deposit gives for one more site: the share of a full income when many sites use the same ground. */
const sitesOn = (s: CityState, id: number) => objects(s).filter((o) => isResource(o.kind) && plotUnder(s.seed, o)?.id === id);
const shareOf = (list: CityObject[]) => Math.min(1, DEPOSIT_UNITS / Math.max(1e-6, list.reduce((a, o) => a + (o.disabled || o.progress < 1 ? 0 : levelFactor(Math.max(1, o.active))), 0)));

function PlotInfo({ state, p }: { state: CityState; p: Plot }) {
  const { t, f } = useT();
  const { set, fly } = useUI(), visiting = useGame((s) => s.visiting);
  const own = state.land.includes(p.id), kind = RESOURCE_OF[p.deposit], spec = CATALOG[kind], list = sitesOn(state, p.id), share = shareOf(list);
  const site = useMemo(() => (own ? findSites(state, kind, 60).find((s) => plotUnder(state.seed, { ...s, w: 2, d: 2 })?.id === p.id) : undefined), [own, state, kind, p.id]);
  const buy = () => { if (run({ type: "land", plot: p.id })) useGame.getState().toast("good", "toast.land"); };
  return (
    <>
      <Head title={t("deposit." + p.deposit)} note={`${t("side." + p.side)} · ${t(own ? "plot.own" : "plot.sale")}`} onClose={() => set({ selection: null })}><IconButton label={t("camera.focus")} onClick={() => fly({ type: "focus", x: p.x + p.w / 2, z: p.z + p.d / 2, distance: 30 })}><Focus size={17} /></IconButton></Head>
      <div className="flex items-start gap-3"><span className="grid size-10 flex-none place-items-center rounded-md text-white" style={{ background: DEPOSIT_COLOR[p.deposit] }}><DepositIcon deposit={p.deposit} size={26} /></span><p className="text-[13px] text-soft">{t(`deposit.${p.deposit}.text`)}</p></div>
      <Facts rows={[[t("plot.price"), own ? null : f.money(p.price)], [t("plot.area"), t("plot.hectares", { n: f.one(p.w * p.d * 0.04) })], [t("plot.site"), `${t("kind." + kind)}, ${f.money(spec.cost)}`], [t("fact.extraction"), f.money(spec.income)], [t("fact.pollution"), spec.pollution ? f.delta(spec.pollution) : t("plot.clean")], [t("plot.sites"), own ? t("plot.sitesOf", { n: list.length, max: DEPOSIT_UNITS }) : null]]} />
      <Market state={state} deposit={p.deposit} />
      {own ? share < 1 ? <p className="text-[13px] text-warn">{t("plot.crowded", { percent: f.percent(share * 100) })}</p> : null : <p className="text-[13px] text-soft">{t("plot.road")}</p>}
      {visiting ? null : own ? (
        <><Button tone="primary" disabled={!site} data-extract onClick={() => planSite(state, kind, undefined, site)}>{t("plot.extract", { kind: t("kind." + kind) })}</Button><p className="text-xs text-muted">{t(site ? "plot.anything" : "plot.full")}</p></>
      ) : <Button tone="primary" disabled={state.cash < p.price} data-buy onClick={buy}>{t(state.cash < p.price ? "plot.poor" : "plot.buy", { cost: f.money(p.price) })}</Button>}
    </>
  );
}
/** Extraction needs its own ground, so the panel leads to the plots that have it. */
function NeedsLand({ state, kind }: { state: CityState; kind: Kind }) {
  const { t, f } = useT();
  if (!isResource(kind)) return null;
  const all = plotsOf(state.seed).filter((p) => p.deposit === DEPOSIT_OF[kind]);
  if (all.some((p) => state.land.includes(p.id))) return null;
  return (
    <div className="grid gap-2 rounded-md border border-warn/50 bg-bg2 px-3 py-2.5 text-[13px]" data-needs-land>
      <p>{t("plot.needed", { deposit: t("deposit." + DEPOSIT_OF[kind]) })}</p>
      {all.map((p) => <Button key={p.id} onClick={() => showPlot(p)}>{t("plot.show", { side: t("side." + p.side), cost: f.money(p.price) })}</Button>)}
    </div>
  );
}

function Facts({ rows }: { rows: [string, string | null][] }) {
  return <dl className="grid grid-cols-[1fr_auto] gap-x-4 gap-y-1.5 text-[13px]">{rows.map(([k, v]) => (v === null ? null : <div key={k} className="contents"><dt className="text-soft">{k}</dt><dd className="num text-right font-medium">{v}</dd></div>))}</dl>;
}
function useKindFacts(kind: Kind, level = 1): [string, string | null][] {
  const { t, f } = useT();
  const s = CATALOG[kind], k = levelFactor(level);
  return [
    [t("fact.housing"), s.housing ? f.int(s.housing * k) : null], [t("fact.jobs"), s.jobs ? f.int(s.jobs * k) : null],
    [t(kind === "transit" ? "fact.trips" : "fact.capacity"), s.capacity ? f.int(s.capacity * k) : null],
    [t(isResource(kind) ? "fact.extraction" : "fact.income"), s.income ? f.money(s.income * k) : null], [t("fact.visits"), s.trips ? f.int(s.trips * k) : null],
    [t("fact.upkeep"), s.upkeep ? f.money(s.upkeep * k) : null],
    [t(s.energy < 0 ? "fact.generation" : "fact.energy"), s.energy ? f.one(Math.abs(s.energy) * k) + " MW" : null],
    [t("fact.pollution"), s.pollution ? f.delta(s.pollution * k) : null], [t("fact.radius"), s.radius ? t("fact.metres", { n: f.int(s.radius * 20) }) : null],
  ];
}
function Head({ title, note, onClose, children }: { title: string; note: string; onClose: () => void; children?: React.ReactNode }) {
  const { t } = useT();
  return <div className="flex items-start gap-1"><div className="mr-auto min-w-0"><h2 className="text-base leading-snug">{title}</h2><p className="text-[13px] text-soft">{note}</p></div>{children}<IconButton label={t("ui.close")} onClick={onClose} className="-mr-1.5"><X size={17} /></IconButton></div>;
}

function Placement({ state, tool }: { state: CityState; tool: Kind }) {
  const { t, f } = useT();
  const { rot, pinned, roadStart, set, pickTool } = useUI();
  const p = usePlacement(), spec = CATALOG[tool], facts = useKindFacts(tool);
  const [sites, setSites] = useState<{ tool: Kind; list: ReturnType<typeof findSites> } | null>(null);
  const command: Command | null = !p || !pinned ? null : tool === "road" ? { type: "road", x: p.ghost.x, z: p.ghost.z, w: p.ghost.w, d: p.ghost.d } : { type: "build", kind: tool, x: p.ghost.x, z: p.ghost.z, rot: p.ghost.rot };
  const confirm = () => { if (command && run(command)) { useGame.getState().toast("good", "toast.started"); set({ pinned: null, roadStart: null, cell: null }); } };
  const horizon = Math.ceil((spec.months + 12) / 12) * 12;
  return (
    <>
      <Head title={t("kind." + tool)} note={t("category." + spec.category)} onClose={() => pickTool(null)} />
      <Facts rows={[[t("fact.cost"), f.money(p?.cost ?? spec.cost)], [t("fact.months"), t("span.months", { n: spec.months })], ...facts]} />
      <NeedsLand state={state} kind={tool} />
      <p role="status" className="rounded-md border bg-bg2 px-3 py-2 text-[13px]">
        {p && (pinned || p.errors.length) ? p.ok ? <span className="text-good">{t("place.ok")}</span> : <span className="text-[#fca5a5]">{p.errors.map((e) => t("err." + e)).join(". ")}</span>
          : <span className="text-soft">{t(tool === "road" ? (roadStart ? "place.roadEnd" : "place.roadStart") : "place.choose")}</span>}
      </p>
      {isBusiness(tool) && p && pinned ? (() => {
        const district = districtAt(getLayout(state.seed), p.ghost.x + 1, p.ghost.z + 1), share = unserved(state, tool, district);
        return share < 1 ? <p className="text-[13px] text-warn">{t("place.customers", { percent: f.percent(share * 100) })}</p> : <p className="text-[13px] text-soft">{t("place.customersFull")}</p>;
      })() : null}
      {tool !== "road" ? (
        <div>
          <Button className="w-full" onClick={() => setSites({ tool, list: findSites(state, tool, 3) })}><MapPin size={15} />{t("place.suggest")}</Button>
          {sites?.tool === tool ? (
            <ul className="mt-2 grid gap-1">
              {sites.list.map((s) => <li key={s.x + "," + s.z}><button type="button" className="flex min-h-8 w-full items-center justify-between rounded-sm px-2.5 text-left text-[13px] hover:bg-[#1a2536]" onClick={() => {
                const w = CATALOG[tool].size[s.rot % 2], d = CATALOG[tool].size[1 - (s.rot % 2)], cell = { x: s.x + Math.floor(w / 2), z: s.z + Math.floor(d / 2) };
                set({ rot: s.rot, pinned: cell, cell }); useUI.getState().fly({ type: "focus", x: cell.x, z: cell.z, distance: 30 });
              }}>{t("district." + getLayout(state.seed).districts[s.district].id)}<span className="num text-muted">{s.x}, {s.z}</span></button></li>)}
              {!sites.list.length ? <li className="text-[13px] text-soft">{t("place.noSites")}</li> : null}
            </ul>
          ) : null}
        </div>
      ) : null}
      {command && p?.ok ? <CommandEffects state={state} command={command} months={horizon} /> : null}
      <div className="flex gap-2">
        {tool !== "road" ? <Button aria-keyshortcuts="R" onClick={() => set({ rot: (rot + 1) % 4 })}><RotateCw size={15} />{t("place.rotate")}</Button> : null}
        <Button tone="primary" className="flex-1" disabled={!command || !p?.ok} aria-keyshortcuts="Enter" data-confirm onClick={confirm}>{t("place.confirm", { cost: f.money(p?.cost ?? spec.cost) })}</Button>
      </div>
      {tool !== "road" ? <Button onClick={() => { set({ assistant: true, draft: t("place.ask", { kind: t("kind." + tool) }) }); pickTool(null); }}><MessagesSquare size={15} />{t("place.council")}</Button> : null}
    </>
  );
}

function BuildingInfo({ state, o }: { state: CityState; o: CityObject }) {
  const { t, f } = useT();
  const { set, fly } = useUI();
  const [asking, setAsking] = useState(false), visiting = useGame((s) => s.visiting);
  const facts = useKindFacts(o.kind, Math.max(1, o.active));
  const spec = CATALOG[o.kind], stage = o.progress < 1 ? "building" : o.monthsLeft ? "upgrading" : o.disabled ? "disabled" : "working";
  const total = o.progress < 1 ? spec.months : upgradeMonths(o.kind), cost = upgradeCost(o.kind, o.level);
  const d = state.districts[o.district], plot = plotUnder(state.seed, o), share = plot && isResource(o.kind) ? shareOf(sitesOn(state, plot.id)) : 1;
  return (
    <>
      <Head title={t("kind." + o.kind)} note={`${t("district." + getLayout(state.seed).districts[o.district].id)} · ${t("fact.level", { n: o.level })}`} onClose={() => set({ selection: null })}>
        <IconButton label={t("camera.focus")} onClick={() => fly({ type: "focus", x: o.x + o.w / 2, z: o.z + o.d / 2, distance: 22 })}><Focus size={17} /></IconButton>
      </Head>
      <div>
        <div className="flex justify-between text-[13px]"><span className={stage === "disabled" ? "text-warn" : stage === "working" ? "text-good" : "text-cyan"}>{t("stage." + stage)}</span>{o.monthsLeft ? <span className="num text-soft">{t("stage.left", { n: o.monthsLeft })}</span> : null}</div>
        {o.monthsLeft ? <div role="progressbar" aria-label={t("stage." + stage)} aria-valuenow={Math.round((1 - o.monthsLeft / total) * 100)} className="mt-1.5 h-1 overflow-hidden rounded-full bg-[#26344a]"><div className="h-full bg-cyan" style={{ width: (1 - o.monthsLeft / total) * 100 + "%" }} /></div> : null}
      </div>
      <Facts rows={facts} />
      {isResource(o.kind) ? <><Facts rows={[[t("plot.incomeNow"), f.money(stage === "working" || stage === "upgrading" ? spec.income * levelFactor(Math.max(1, o.active)) * share * priceNow(state, DEPOSIT_OF[o.kind]) : 0)]]} /><Market state={state} deposit={DEPOSIT_OF[o.kind]} />{share < 1 ? <p className="text-[13px] text-warn">{t("plot.crowded", { percent: f.percent(share * 100) })}</p> : null}</> : null}
      <div className="grid gap-2 border-t pt-3"><h3 className="text-[13px]">{t("inspect.around")}</h3><Meter label={t("dm.satisfaction")} value={d.satisfaction} text={f.int(d.satisfaction)} good /><Meter label={t("dm.pollution")} value={d.pollution} text={f.int(d.pollution)} good={false} /><Meter label={t("dm.traffic")} value={d.traffic} text={f.int(d.traffic)} good={false} /></div>
      {visiting ? null : <>
      {canUpgrade(o) ? <CommandEffects state={state} command={{ type: "upgrade", id: o.id }} months={24} /> : null}
      <div className="grid gap-2">
        {canUpgrade(o) ? <Button tone="primary" disabled={state.cash < cost} onClick={() => run({ type: "upgrade", id: o.id })}><ArrowUpFromLine size={15} />{t("inspect.upgrade", { level: o.level + 1, cost: f.money(cost) })}</Button> : o.level >= MAX_LEVEL ? <p className="text-[13px] text-soft">{t("err.maxLevel")}</p> : null}
        <div className="flex gap-2">
          {o.kind !== "road" && o.kind !== "park" ? <Button className="flex-1" onClick={() => run({ type: "power", id: o.id, on: o.disabled })}><Power size={15} />{t(o.disabled ? "inspect.enable" : "inspect.disable")}</Button> : null}
          <Button tone="danger" className="flex-1" onClick={() => setAsking(true)}><Trash2 size={15} />{t("inspect.demolish")}</Button>
        </div>
      </div>
      <Dialog open={asking} onClose={() => setAsking(false)} title={t("inspect.demolishTitle", { kind: t("kind." + o.kind) })}>
        <p className="text-soft">{t("inspect.demolishText", { cost: f.money(demolishCost(o.kind, o.base)) })}</p>
        <div className="mt-5 flex justify-end gap-2"><Button onClick={() => setAsking(false)}>{t("ui.cancel")}</Button><Button tone="danger" onClick={() => { setAsking(false); if (run({ type: "demolish", id: o.id })) set({ selection: null }); }}>{t("inspect.demolish")}</Button></div>
      </Dialog>
      </>}
    </>
  );
}

const DISTRICT_ROWS: { key: keyof DistrictState; good: boolean }[] = [
  { key: "satisfaction", good: true }, { key: "employment", good: true }, { key: "education", good: true }, { key: "healthcare", good: true }, { key: "infrastructure", good: true },
  { key: "transit", good: true }, { key: "safety", good: true }, { key: "green", good: true }, { key: "traffic", good: false }, { key: "pollution", good: false }, { key: "noise", good: false },
];
const HELP: Partial<Record<keyof DistrictState, Kind>> = { education: "school", healthcare: "clinic", transit: "transit", safety: "police", green: "park", pollution: "recycling" };
export function why(state: CityState, layer: keyof typeof LAYERS, i: number, t: ReturnType<typeof useT>["t"], f: ReturnType<typeof useT>["f"]) {
  return drivers(layer, i, state.districts).filter((d) => Math.abs(d.delta) > 0.03).map((d) => t(d.delta > 0 ? "why.above" : "why.below", { name: t("dm." + d.key), percent: f.percent(Math.abs(d.delta) * 100) }));
}
function DistrictInfo({ state, id }: { state: CityState; id: number }) {
  const { t, f } = useT();
  const { set, fly, layer } = useUI(), visiting = useGame((s) => s.visiting);
  const place = getLayout(state.seed).districts[id], d = state.districts[id];
  const count = useMemo(() => objects(state).filter((o) => o.district === id && o.kind !== "road").length, [state, id]);
  const weak = DISTRICT_ROWS.filter((r) => HELP[r.key]).toSorted((a, b) => (a.good ? d[a.key] : 100 - d[a.key]) - (b.good ? d[b.key] : 100 - d[b.key]))[0];
  const reasons = layer ? why(state, layer, id, t, f) : [];
  return (
    <>
      <Head title={t("district." + place.id)} note={t("inspect.buildings", { count })} onClose={() => set({ selection: null })}><IconButton label={t("camera.focus")} onClick={() => fly({ type: "focus", x: place.x, z: place.z, distance: 40 })}><Focus size={17} /></IconButton></Head>
      <Facts rows={[[t("dm.population"), f.int(d.population)], [t("dm.housing"), f.int(d.housing)], [t("dm.jobs"), f.int(d.jobs)], [t("dm.income"), layerText("income", d.income, f)], [t("dm.landValue"), f.int(d.landValue)], [t("dm.energy"), f.int(d.energy) + " MW"]]} />
      {layer && reasons.length ? <div className="rounded-md border bg-bg2 px-3 py-2 text-[13px]"><h3 className="mb-1 text-[13px]">{t("why.title", { name: t("layer." + layer) })}</h3><ul className="grid gap-0.5 text-soft">{reasons.map((r) => <li key={r}>{r}</li>)}</ul></div> : null}
      <div className="grid gap-2.5 border-t pt-3">{DISTRICT_ROWS.map((r) => <Meter key={r.key} label={t("dm." + r.key)} value={d[r.key]} text={f.int(d[r.key])} good={r.good} />)}</div>
      {visiting ? null : <Button className="h-auto min-h-9 whitespace-normal py-2 text-center" onClick={() => planSite(state, HELP[weak.key] as Exclude<Kind, "road">, id)}>
        {t("inspect.help", { metric: t("dm." + weak.key), kind: t("kind." + HELP[weak.key]) })}
      </Button>}
    </>
  );
}

export function Inspector() {
  const state = useGame((s) => s.state)!;
  const tool = useUI((s) => s.tool), selection = useUI((s) => s.selection);
  const { t } = useT();
  const object = useMemo(() => (selection?.type === "building" ? objects(state).find((o) => o.id === selection.id) : undefined), [state, selection]);
  const content = tool ? <Placement state={state} tool={tool} /> : object ? <BuildingInfo key={object.id} state={state} o={object} /> : selection?.type === "plot" ? <PlotInfo key={selection.id} state={state} p={plotsOf(state.seed)[selection.id]} /> : selection?.type === "district" ? <DistrictInfo state={state} id={selection.id} /> : null;
  if (!content) return null;
  return <aside aria-label={t("inspect.label")} data-inspector className="panel sheet scroll absolute z-10 flex flex-col gap-3.5 p-4 md:top-[65px] md:right-3 md:max-h-[calc(100svh-150px)] md:w-[312px] max-md:inset-x-2 max-md:bottom-[64px] max-md:max-h-[48svh]">{content}</aside>;
}
