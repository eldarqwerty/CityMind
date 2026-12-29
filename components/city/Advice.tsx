"use client";
import { useDeferredValue, useMemo, useState } from "react";
import { BriefcaseBusiness, ChevronDown, CircleDollarSign, Construction, GraduationCap, HeartPulse, House, Leaf, Lightbulb, Route, Shield, TriangleAlert, Trees, X, Zap } from "lucide-react";
import { alarms, remedies, weakSpots, type Remedy, type Weak, type WeakId } from "@/sim/advice";
import { CATALOG, type Kind } from "@/sim/catalog";
import { getLayout } from "@/sim/layout";
import { answered } from "@/sim/term";
import type { CityState, Request } from "@/sim/types";
import { useGame } from "@/lib/game";
import { useT } from "@/lib/i18n";
import { taxText } from "@/lib/text";
import { useUI } from "@/lib/ui";
import { Button, cn, IconButton } from "../ui";
import { planSite } from "./Inspector";
import { KIND_ICON } from "./kinds";
import { Draft } from "./shared";

const ICON: Record<WeakId, typeof House> = {
  employment: BriefcaseBusiness, healthcare: HeartPulse, education: GraduationCap, air: Leaf, traffic: Route, housing: House, safety: Shield, green: Trees, infrastructure: Construction, taxes: CircleDollarSign, energy: Zap,
};
type Buildable = Exclude<Kind, "road">;
function useDistrict(state: CityState) {
  const { t } = useT();
  return (i: number) => t("district." + getLayout(state.seed).districts[i].id);
}
function useValue() {
  const { f } = useT();
  return (w: Weak) => (w.id === "employment" || w.id === "taxes" || w.id === "housing" || w.id === "energy" ? f.percent(w.value, 1) : f.int(w.value));
}

/** One action with its price and the change of satisfaction found on a copy of the city. */
function Action({ state, remedy: r }: { state: CityState; remedy: Remedy }) {
  const { t, f } = useT();
  const [open, setOpen] = useState(false);
  const place = useDistrict(state), c = r.command;
  const title = c.type === "build" ? t("advice.build", { kind: t("kind." + c.kind) }) : c.type === "policy" ? t("advice.policy", { policy: t("policy." + c.id) }) : c.type === "fund" ? t("advice.fund", { fund: t("fund." + c.key), value: f.money(c.value) })
    : c.type === "tax" ? t("advice.tax", { tax: t("tax." + c.key), value: taxText(c.value, f) }) : "";
  const poor = state.cash < r.cost;
  return (
    <li>
      <button type="button" aria-expanded={c.type === "build" ? undefined : open} onClick={() => (c.type === "build" ? planSite(state, c.kind as Buildable, r.district, { ...c, district: r.district!, score: 0 }) : setOpen(!open))}
        className="grid w-full grid-cols-[1fr_auto] items-center gap-x-3 rounded-md border bg-bg2 px-2.5 py-2 text-left text-[13px] hover:border-blue">
        <span>{title}{r.district !== undefined ? <span className="text-soft"> · {place(r.district)}</span> : null}</span>
        <span className="num font-semibold text-good">{f.delta(Math.max(0.1, r.gain))}</span>
        <span className={cn("num text-xs", poor ? "text-warn" : "text-muted")}>{[r.cost ? f.money(r.cost) : "", Math.abs(r.monthly) >= 0.05 ? t("money.perMonth", { value: f.moneyDelta(-r.monthly) }) : ""].filter(Boolean).join(" · ")}{poor ? ` · ${t("err.funds")}` : ""}</span>
      </button>
      {open ? <div className="mt-1.5"><Draft state={state} command={c} onDone={() => setOpen(false)} /></div> : null}
    </li>
  );
}
function Item({ state, weak, open, onToggle }: { state: CityState; weak: Weak; open: boolean; onToggle: () => void }) {
  const { t, f } = useT();
  const Icon = ICON[weak.id], place = useDistrict(state), value = useValue();
  const list = useMemo(() => (open ? remedies(state, weak) : []), [open, state, weak]);
  return (
    <li className="border-t first:border-t-0" data-weak={weak.id}>
      <button type="button" aria-expanded={open} onClick={onToggle} className="flex min-h-11 w-full items-center gap-2.5 py-1.5 text-left">
        <Icon size={16} className="flex-none text-warn" aria-hidden="true" />
        <span className="min-w-0 flex-1"><span className="block text-[13px] font-medium">{t("weak." + weak.id)}<span className="num ml-1.5 font-normal text-soft">{value(weak)}</span></span><span className="num block text-xs text-muted">{t("advice.loss", { points: f.one(weak.loss) })}</span></span>
        <ChevronDown size={15} className={cn("flex-none text-muted transition-transform", open && "rotate-180")} aria-hidden="true" />
      </button>
      {open ? (
        <div className="grid gap-2 pb-3">
          {weak.id === "taxes" || weak.id === "energy" ? null : <p className="text-[13px] text-soft">{t("advice.worst", { district: place(weak.district) })}</p>}
          {list.length ? <ul className="grid gap-1.5">{list.map((r) => <Action key={JSON.stringify(r.command)} state={state} remedy={r} />)}</ul> : <p className="text-[13px] text-soft">{t("advice.nothing")}</p>}
        </div>
      ) : null}
    </li>
  );
}
/** What costs the city the most satisfaction and what helps against it. */
export function Advice({ state, limit = 4 }: { state: CityState; limit?: number }) {
  const { t } = useT();
  const shown = useDeferredValue(state), weak = useMemo(() => weakSpots(shown).slice(0, limit), [shown, limit]);
  const [open, setOpen] = useState<WeakId | "none" | null>(null), first = open ?? weak[0]?.id;
  return (
    <div className="grid gap-2" data-advice>
      <AlarmList state={shown} />
      <p className="text-[13px] text-soft">{t("advice.intro")}</p>
      <ul>{weak.map((w) => <Item key={w.id} state={shown} weak={w} open={first === w.id} onToggle={() => setOpen(first === w.id ? "none" : w.id)} />)}</ul>
    </div>
  );
}
export function useAlarms(state: CityState) {
  const { t } = useT();
  return alarms(state).map((a) => ({ id: a.id, text: a.id === "money" ? t("alarm.money", { months: a.months }) : a.id === "pledge" ? t("alarm.pledge", { pledge: t("pledge." + a.pledge), months: a.left }) : t("alarm.debt") }));
}
function AlarmList({ state }: { state: CityState }) {
  const list = useAlarms(state);
  if (!list.length) return null;
  return <ul className="grid gap-1.5">{list.map((a) => <li key={a.id} className="flex items-start gap-2 rounded-md border border-warn/50 px-2.5 py-2 text-[13px]"><TriangleAlert size={15} className="mt-0.5 flex-none text-warn" aria-hidden="true" />{a.text}</li>)}</ul>;
}

/** Residents ask for something in their district. */
export function Requests({ state }: { state: CityState }) {
  const { t, f } = useT();
  const place = useDistrict(state);
  if (!state.requests.length) return <p className="text-[13px] text-soft">{t("request.none")}</p>;
  return (
    <ul className="grid gap-2.5" data-requests>
      {state.requests.map((r) => {
        const Icon = KIND_ICON[r.kind], started = answered(state, r), left = Math.max(0, r.startedAt + r.months - state.month);
        return (
          <li key={r.uid} className="rounded-md border bg-bg2 p-3">
            <h4 className="flex items-center gap-2 text-[13px] font-semibold"><Icon size={16} className="flex-none text-cyan" aria-hidden="true" />{t("kind." + r.kind)}, {place(r.district)}</h4>
            <p className="mt-1 text-[13px] text-soft">{t("request.why." + r.kind)}</p>
            <p className="num mt-1 text-xs text-muted">{t(state.mayor?.status === "office" ? "request.rewardVotes" : "request.reward", { money: f.money(r.reward) })}</p>
            {started ? <p className="mt-2 text-[13px] text-good">{t("request.building", { months: Math.max(1, CATALOG[started.kind].months - (state.month - started.startedAt)) })}</p> : (
              <div className="mt-2 flex items-center justify-between gap-2"><Button onClick={() => planSite(state, r.kind as Buildable, r.district)}>{t("request.show")}</Button><span className={cn("num text-xs", left < 5 ? "text-warn" : "text-soft")}>{t("request.left", { months: left })}</span></div>
            )}
          </li>
        );
      })}
    </ul>
  );
}
export function requestLine(r: Request, state: CityState, t: ReturnType<typeof useT>["t"]) {
  return t("hint.request", { kind: t("kind." + r.kind), district: t("district." + getLayout(state.seed).districts[r.district].id) });
}

/** The next useful steps without opening a panel. */
export function Hints() {
  const live = useGame((s) => s.state)!, state = useDeferredValue(live);
  const section = useUI((s) => s.section), set = useUI((s) => s.set), tool = useUI((s) => s.tool), shown = useUI((s) => s.hints);
  const { t, f } = useT();
  const weak = useMemo(() => weakSpots(state)[0], [state]), list = useAlarms(state), value = useValue();
  if (!shown || section || tool) return null;
  const rows = [
    ...list.map((a) => ({ key: a.id, icon: <TriangleAlert size={15} className="text-warn" />, text: a.text, to: a.id === "pledge" ? "mayor" as const : "economy" as const })),
    ...state.requests.filter((r) => !answered(state, r)).map((r) => { const Icon = KIND_ICON[r.kind]; return { key: r.uid, icon: <Icon size={15} className="text-cyan" />, text: requestLine(r, state, t), to: "mayor" as const }; }),
    ...(weak ? [{ key: "weak", icon: <Lightbulb size={15} className="text-warn" />, text: t("hint.weak", { name: t("weak." + weak.id), value: value(weak), points: f.one(weak.loss) }), to: "overview" as const }] : []),
  ].slice(0, 3);
  if (!rows.length) return null;
  return (
    <section aria-label={t("hint.title")} data-hints className="panel sheet absolute top-[65px] left-[calc(var(--rail,52px)+12px)] z-10 w-[268px] py-1.5 max-md:hidden">
      <div className="flex items-center justify-between pr-1 pl-3"><h2 className="text-[13px]">{t("hint.title")}</h2><IconButton label={t("hint.hide")} className="size-7" onClick={() => set({ hints: false })}><X size={14} /></IconButton></div>
      <ul>{rows.map((r) => <li key={r.key}><button type="button" onClick={() => set({ section: r.to })} className="flex min-h-9 w-full items-start gap-2.5 px-3 py-1.5 text-left text-[13px] text-soft hover:bg-[#1a2536] hover:text-ink"><span className="mt-0.5 flex-none" aria-hidden="true">{r.icon}</span>{r.text}</button></li>)}</ul>
    </section>
  );
}
