"use client";
import { useMemo, useState } from "react";
import Link from "next/link";
import { Check, CircleCheck, CircleX, Sparkles, Trophy, Vote } from "lucide-react";
import { getLayout } from "@/sim/layout";
import { offers, PLEDGE, poll, progressOf, TERM, TERMS, totalScore, VOTE, type Poll } from "@/sim/term";
import type { CityState, Mayor, Pledge, PledgeId, TermResult } from "@/sim/types";
import { useGame } from "@/lib/game";
import { useT } from "@/lib/i18n";
import { useUI } from "@/lib/ui";
import { rowText } from "@/lib/view";
import { Button, cn, Dialog } from "../ui";
import { Advice, Requests } from "./Advice";
import { run } from "./Inspector";
import { Publish } from "./Publish";
import { ShareButton } from "./ShareButton";
import { Block } from "./shared";

function usePledgeValue() {
  const { f } = useT();
  return (id: PledgeId, v: number) => { const metric = PLEDGE.get(id)!.metric; return metric === null ? f.int(v) : rowText(metric, v, f); };
}
/** Three cards out of the promises that make sense for the city. */
export function PledgePicker({ state, chosen, onChange }: { state: CityState; chosen: PledgeId[]; onChange: (list: PledgeId[]) => void }) {
  const { t, f } = useT();
  const value = usePledgeValue(), list = useMemo(() => offers(state), [state]);
  return (
    <div role="group" aria-label={t("mayor.choose")} className="grid gap-1.5" data-pledges>
      {list.map((p) => {
        const on = chosen.includes(p.id), full = !on && chosen.length >= 3;
        return (
          <button key={p.id} type="button" aria-pressed={on} disabled={full} onClick={() => onChange(on ? chosen.filter((x) => x !== p.id) : [...chosen, p.id])}
            className="grid grid-cols-[1fr_auto] items-center gap-x-3 rounded-md border bg-bg2 px-3 py-2 text-left text-[13px] hover:border-[#35475f] disabled:opacity-45 aria-pressed:border-blue aria-pressed:bg-blue/12">
            <span className="font-medium">{t("pledge." + p.id)}</span><span className={cn("grid size-[18px] place-items-center justify-self-end rounded-sm border", on && "border-blue bg-blue")} aria-hidden="true">{on ? <Check size={13} /> : null}</span>
            <span className="num text-xs text-soft">{value(p.id, p.from)} → {value(p.id, p.target)}</span><span className="num text-right text-xs text-muted">{t("mayor.votes", { n: f.delta(PLEDGE.get(p.id)!.votes, 0) })}</span>
          </button>
        );
      })}
    </div>
  );
}
function TakeOffice({ state, label, onDone }: { state: CityState; label: string; onDone?: () => void }) {
  const { t } = useT();
  const [chosen, setChosen] = useState<PledgeId[]>([]);
  return (
    <div className="grid gap-3">
      <p className="text-[13px] text-soft">{t("mayor.chooseText")}</p>
      <PledgePicker state={state} chosen={chosen} onChange={setChosen} />
      <Button tone="primary" className="sticky bottom-0 z-10 disabled:border disabled:bg-[#16233a] disabled:text-soft disabled:opacity-100" data-office disabled={chosen.length !== 3} onClick={() => { if (run({ type: "office", pledges: chosen })) onDone?.(); }}><Vote size={15} />{chosen.length === 3 ? label : t("mayor.left", { n: 3 - chosen.length })}</Button>
    </div>
  );
}

function VoteBar({ votes }: { votes: number }) {
  const { t, f } = useT();
  return (
    <div>
      <div className="relative h-2.5 rounded-full bg-[#26344a]" role="img" aria-label={t("mayor.bar", { votes: f.percent(votes, 1) })}>
        <span className={cn("block h-full rounded-full", votes >= 50 ? "bg-good" : "bg-bad")} style={{ width: votes + "%" }} />
        <span className="absolute -top-1 left-1/2 h-[18px] w-0.5 bg-ink" />
      </div>
      <p className="num mt-1 text-center text-xs text-muted">50%</p>
    </div>
  );
}
function Parts({ parts }: { parts: Poll["parts"] }) {
  const { t, f } = useT();
  return (
    <dl className="grid grid-cols-[1fr_auto] gap-x-4 gap-y-1 text-[13px]">
      <div className="contents"><dt className="text-soft">{t("mayor.part.start")}</dt><dd className="num text-right font-medium">50</dd></div>
      {(["mood", "pledges", "requests", "debt"] as const).filter((k) => k !== "debt" || parts.debt).map((k) => <div key={k} className="contents"><dt className="text-soft">{t("mayor.part." + k)}</dt><dd className={cn("num text-right font-medium", parts[k] > 0 ? "text-good" : parts[k] < 0 ? "text-[#fca5a5]" : "text-soft")}>{f.delta(parts[k])}</dd></div>)}
    </dl>
  );
}
function PledgeRow({ p, ended }: { p: Pledge & { value: number; kept: boolean }; ended?: boolean }) {
  const { t } = useT();
  const value = usePledgeValue(), share = progressOf(p, p.value);
  return (
    <li className="text-[13px]" data-pledge={p.id}>
      <div className="flex items-start justify-between gap-3"><span className="font-medium">{t("pledge." + p.id)}</span>{p.kept ? <span className="flex flex-none items-center gap-1 text-good"><CircleCheck size={14} aria-hidden="true" />{t("mayor.kept")}</span> : ended ? <span className="flex flex-none items-center gap-1 text-[#fca5a5]"><CircleX size={14} aria-hidden="true" />{t("mayor.broken")}</span> : null}</div>
      <div className="num mt-0.5 flex justify-between text-xs text-soft"><span>{t("mayor.now", { value: value(p.id, p.value) })}</span><span>{t("mayor.goal", { value: value(p.id, p.target) })}</span></div>
      <div className="mt-1 h-1 overflow-hidden rounded-full bg-[#26344a]"><span className={cn("block h-full rounded-full", p.kept ? "bg-good" : "bg-blue")} style={{ width: share * 100 + "%" }} /></div>
    </li>
  );
}
function DistrictVotes({ state, votes }: { state: CityState; votes: number[] }) {
  const { t, f } = useT();
  const rows = getLayout(state.seed).districts.map((d, i) => ({ id: d.id, v: votes[i] })).toSorted((a, b) => b.v - a.v);
  return (
    <ul className="grid gap-x-5 gap-y-1.5 sm:grid-cols-2">
      {rows.map((r) => <li key={r.id} className="grid grid-cols-[1fr_72px_38px] items-center gap-2 text-[13px]"><span className="truncate text-soft">{t("district." + r.id)}</span><span className="h-1.5 rounded-full bg-[#26344a]" aria-hidden="true"><span className={cn("block h-full rounded-full", r.v >= 50 ? "bg-good" : "bg-bad")} style={{ width: r.v + "%" }} /></span><span className="num text-right">{f.percent(r.v)}</span></li>)}
    </ul>
  );
}
function Rules() {
  const { t, f } = useT();
  return <details className="text-[13px] text-soft"><summary className="text-ink">{t("mayor.rules")}</summary><ul className="mt-2 grid list-disc gap-1 pl-4"><li>{t("mayor.rule.mood", { neutral: VOTE.neutral, step: f.one(VOTE.mood) })}</li><li>{t("mayor.rule.pledges")}</li><li>{t("mayor.rule.requests", { one: f.one(VOTE.request), max: VOTE.requests })}</li><li>{t("mayor.rule.debt")}</li><li>{t("mayor.rule.score", VOTE.points)}</li></ul></details>;
}
export function ResultView({ state, result: r, total }: { state: CityState; result: TermResult; total: number }) {
  const { t, f } = useT();
  return (
    <div className="grid gap-5">
      <div className="grid gap-5 sm:grid-cols-[1fr_1fr]">
        <div><p className="num text-4xl font-semibold" data-votes>{f.percent(r.votes, 1)}</p><p className="mb-3 text-[13px] text-soft">{t("mayor.votesFor")}</p><VoteBar votes={r.votes} /><Parts parts={r.parts} /></div>
        <div><h3 className="mb-2 text-sm">{t("mayor.promises")}</h3><ul className="grid gap-3">{r.pledges.map((p) => <PledgeRow key={p.id} p={p} ended />)}</ul></div>
      </div>
      <div><h3 className="mb-2 text-sm">{t("mayor.byDistrict")}</h3><DistrictVotes state={state} votes={r.districts} /></div>
      <p className="num flex items-center gap-2 border-t pt-3 text-[15px] font-semibold"><Trophy size={17} className="text-warn" aria-hidden="true" />{t("mayor.score", { score: f.int(total) })}</p>
    </div>
  );
}

function Office({ state, mayor }: { state: CityState; mayor: Mayor }) {
  const { t, f } = useT();
  const p = useMemo(() => poll(state, mayor), [state, mayor]);
  return (
    <>
      <Block title={t("mayor.poll")}>
        <div className="mb-3 flex items-end justify-between gap-3"><p className={cn("num text-3xl leading-none font-semibold", p.votes >= 50 ? "text-good" : "text-[#fca5a5]")} data-poll>{f.percent(p.votes)}</p><p className="num text-right text-[13px] text-soft">{t("mayor.termOf", { n: mayor.term, max: TERMS })}<br />{t("mayor.electionIn", { months: p.left })}</p></div>
        <VoteBar votes={p.votes} /><Parts parts={p.parts} />
        <p className="mt-2.5 text-[13px] text-soft">{t(p.votes >= 50 ? "mayor.ahead" : "mayor.behind")}</p>
      </Block>
      <Block title={t("mayor.promises")}><ul className="grid gap-3.5">{p.pledges.map((x) => <PledgeRow key={x.id} p={x} />)}</ul></Block>
      <Block title={t("request.title")}><Requests state={state} /></Block>
      <Block title={t("advice.title")}><Advice state={state} limit={3} /></Block>
      <div className="border-t px-4 py-4"><Rules /></div>
    </>
  );
}
/** After an election: the next term, the table of mayors or play without elections. */
function After({ state, mayor, onDone }: { state: CityState; mayor: Mayor; onDone?: () => void }) {
  const { t } = useT();
  return (
    <div className="grid gap-5">
      {mayor.status === "elected" ? <section><h3 className="mb-1 text-sm">{t("mayor.next")}</h3><TakeOffice state={state} label={t("mayor.second")} onDone={onDone} /></section> : null}
      <section><h3 className="mb-2 text-sm">{t("board.publish")}</h3><Publish /></section>
      <div className="flex flex-wrap gap-2"><ShareButton /><Button onClick={() => { if (run({ type: "retire" })) onDone?.(); }}>{t("mayor.retire")}</Button>{mayor.status === "over" ? <Button onClick={() => { onDone?.(); useUI.getState().set({ section: "settings" }); }}>{t("save.newCity")}</Button> : null}</div>
    </div>
  );
}
export function MayorPanel({ state }: { state: CityState }) {
  const { t, f } = useT();
  const m = state.mayor;
  if (m?.status === "office") return <Office state={state} mayor={m} />;
  const last = m?.results.at(-1);
  if (m && last && m.status !== "retired") return <div className="grid gap-5 px-4 pb-5"><p className="font-medium">{t(last.won ? (m.status === "over" ? "mayor.finished" : "mayor.won") : "mayor.lost")}</p><p className="num text-[13px] text-soft">{t("mayor.votesLine", { votes: f.percent(last.votes, 1), score: f.int(totalScore(m)) })}</p><After state={state} mayor={m} /></div>;
  return (
    <>
      {m ? <Block title={t("mayor.retired")}><p className="num mb-3 text-[13px] text-soft">{t("mayor.score", { score: f.int(totalScore(m)) })}</p><Publish /></Block> : (
        <Block title={t("mayor.become")}><p className="mb-3 text-[13px] text-soft">{t("mayor.intro")}</p>{state.month ? <p className="mb-3 text-[13px] text-warn">{t("mayor.late")}</p> : null}<TakeOffice state={state} label={t("mayor.start")} /></Block>
      )}
      <Block title={t("request.title")}><Requests state={state} /></Block>
      <div className="flex flex-wrap gap-2 border-t px-4 py-4"><ShareButton /><Link href="/mayors" className="btn btn-quiet"><Trophy size={15} aria-hidden="true" />{t("page.mayors")}</Link></div>
      <div className="border-t px-4 py-4"><Rules /></div>
    </>
  );
}

const FREE = "cm2:free", SEEN = "cm2:seen";
const read = (key: string) => { try { return localStorage.getItem(key); } catch { return null; } };
const write = (key: string, value: string) => { try { localStorage.setItem(key, value); } catch { /* the window opens again next time */ } };
/** A new city begins with a choice, an election ends with its result. */
export function MayorDialogs() {
  const state = useGame((s) => s.state)!, entering = useUI((s) => s.entering);
  const { t } = useT();
  const [step, setStep] = useState<"choice" | "pledges">("choice");
  const name = `${state.seed}/${state.name}`, m = state.mayor, last = m?.results.at(-1), result = `${name}/${m?.results.length}/${last?.score}`;
  const [free, setFree] = useState(() => read(FREE)), [seen, setSeen] = useState(() => read(SEEN));
  const fresh = !entering && state.month === 0 && !m && !state.decisions.length && free !== name;
  const voted = !!last && (m!.status === "elected" || m!.status === "over") && seen !== result;
  const play = () => { write(FREE, name); setFree(name); setStep("choice"); }, close = () => { write(SEEN, result); setSeen(result); };
  return (
    <>
      <Dialog open={fresh} onClose={play} title={t(step === "choice" ? "start.title" : "mayor.choose")}>
        {step === "choice" ? (
          <div className="grid gap-2.5" data-start>
            <p className="mb-1 text-soft">{t("start.text")}</p>
            <button type="button" onClick={() => setStep("pledges")} className="flex items-start gap-3 rounded-lg border border-blue/60 bg-blue/12 p-3.5 text-left hover:border-blue"><Vote size={20} className="mt-0.5 flex-none text-cyan" aria-hidden="true" /><span><b className="block font-semibold">{t("mayor.become")}</b><span className="text-[13px] text-soft">{t("start.mayor", { years: TERM / 12 })}</span></span></button>
            <button type="button" onClick={play} className="flex items-start gap-3 rounded-lg border bg-bg2 p-3.5 text-left hover:border-[#35475f]"><Sparkles size={20} className="mt-0.5 flex-none text-soft" aria-hidden="true" /><span><b className="block font-semibold">{t("start.freeTitle")}</b><span className="text-[13px] text-soft">{t("start.free")}</span></span></button>
          </div>
        ) : <TakeOffice state={state} label={t("mayor.start")} onDone={() => { setStep("choice"); useUI.getState().set({ section: innerWidth < 768 ? null : "mayor" }); }} />}
      </Dialog>
      <Dialog wide open={voted} onClose={close} title={last ? t(last.won ? (m!.status === "over" ? "mayor.finished" : "mayor.won") : "mayor.lost") : ""}>
        {last && m ? <div className="grid gap-6" data-election={last.won ? "won" : "lost"}><p className="-mt-2 text-soft">{t(last.won ? (m.status === "over" ? "mayor.finishedText" : "mayor.wonText") : "mayor.lostText")}</p><ResultView state={state} result={last} total={totalScore(m)} /><After state={state} mayor={m} onDone={close} /></div> : null}
      </Dialog>
    </>
  );
}
