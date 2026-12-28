"use client";
import { useState } from "react";
import { ArrowRight, Check, CircleSlash, LoaderCircle, Send, ThumbsDown, ThumbsUp, Minus } from "lucide-react";
import { SPECIALISTS, type Proposal, type Vote } from "@/server/council/types";
import { GOAL_ROW, LOWER } from "@/sim/scenario";
import { lastReports, useCouncil } from "@/lib/council";
import { useT } from "@/lib/i18n";
import { useRich } from "@/lib/rich";
import { deltaText } from "@/lib/view";
import { Button, cn } from "../ui";

export const EXAMPLES = ["council.example.1", "council.example.2", "council.example.3", "council.example.4"];
export function ModeBadge() {
  const mode = useCouncil((s) => s.mode), phase = useCouncil((s) => s.phase), started = phase !== "idle";
  const { t } = useT();
  return <span title={t("council.mode." + mode + ".about")} className="rounded-sm border px-1.5 py-0.5 text-xs text-soft" data-mode={mode}>{t(started ? "council.mode." + mode : "council.mode.ready")}</span>;
}
export function Composer({ autoFocus }: { autoFocus?: boolean }) {
  const { t } = useT();
  const { phase, ask } = useCouncil();
  const [text, setText] = useState("");
  const busy = phase === "running";
  const send = () => { const q = text.trim(); if (q.length > 1 && !busy) { setText(""); void ask(q); } };
  return (
    <form className="flex items-end gap-2" onSubmit={(e) => { e.preventDefault(); send(); }}>
      <textarea aria-label={t("council.question")} placeholder={t("council.placeholder")} rows={2} maxLength={500} autoFocus={autoFocus} value={text} onChange={(e) => setText(e.target.value)} onKeyDown={(e) => { if (e.key === "Enter" && !e.shiftKey) { e.preventDefault(); send(); } }} className="field max-h-32 min-h-[52px] resize-none py-2 leading-snug" />
      <Button type="submit" tone="primary" aria-label={t("council.send")} disabled={busy || text.trim().length < 2} className="size-[42px] p-0">{busy ? <LoaderCircle size={18} className="animate-spin" /> : <Send size={17} />}</Button>
    </form>
  );
}
export function Examples() {
  const { t } = useT();
  const ask = useCouncil((s) => s.ask);
  return <ul className="grid gap-1">{EXAMPLES.map((k) => <li key={k}><button type="button" onClick={() => void ask(t(k))} className="flex w-full items-start gap-2 rounded-md px-2.5 py-2 text-left text-[13px] text-soft hover:bg-[#1a2536] hover:text-ink"><ArrowRight size={14} className="mt-[3px] flex-none text-cyan" aria-hidden="true" />{t(k)}</button></li>)}</ul>;
}

const VOTE = { support: ThumbsUp, neutral: Minus, oppose: ThumbsDown };
export function VoteMark({ vote, severe }: { vote: Vote; severe?: boolean }) {
  const { t } = useT();
  const Icon = VOTE[vote];
  return <span className={cn("inline-flex items-center gap-1.5", vote === "support" ? "text-good" : vote === "oppose" ? (severe ? "text-bad" : "text-[#f0a58f]") : "text-muted")}><Icon size={14} aria-hidden="true" /><span>{t(severe ? "vote.strong" : "vote." + vote)}</span></span>;
}
export function ProposalCard({ p, compact }: { p: Proposal; compact?: boolean }) {
  const { t, f } = useT();
  const text = useRich();
  const { chosen, choose, reports, final, intent } = useCouncil();
  const votes = lastReports(reports).flatMap((r) => r.assessments.filter((a) => a.proposal === p.id).map((a) => ({ agent: r.agent, ...a })));
  const keys = [...new Set([GOAL_ROW[intent?.goal ?? "balanced"], "cash", "satisfaction", "air"] as const)].slice(0, 3);
  return (
    <li>
      <button type="button" data-proposal={p.id} aria-pressed={chosen === p.id} onClick={() => choose(p.id)} className="grid w-full gap-2 rounded-md border bg-bg2/60 p-3 text-left transition-colors hover:border-[#35475f] aria-pressed:border-blue aria-pressed:bg-blue/10">
        <span className="flex items-baseline justify-between gap-3"><b className="text-[13px] font-semibold">{text(p.title)}</b><span className={cn("num text-[13px]", p.forecast?.affordable ? "text-soft" : "text-[#fca5a5]")}>{f.money(p.cost)}</span></span>
        {final?.recommended === p.id ? <span className="flex items-center gap-1.5 text-xs text-good"><Check size={13} aria-hidden="true" />{t("council.recommended")}</span> : null}
        <span className="grid gap-0.5 text-[13px] text-soft">{p.steps.map((s, i) => <span key={i}>{text(s)}</span>)}</span>
        {p.revised ? <span className="text-xs text-cyan">{text(p.revised)}</span> : null}
        {p.forecast ? <span className="num flex flex-wrap gap-x-4 gap-y-0.5 text-xs">{keys.map((k) => { const r = p.forecast!.rows.find((x) => x.key === k)!, good = LOWER.has(k) ? r.delta < 0 : r.delta > 0; return <span key={k} className="text-muted">{t("row." + k)} <b className={cn("font-medium", Math.abs(r.delta) < 0.05 ? "text-soft" : good ? "text-good" : "text-[#fca5a5]")}>{deltaText(k, r.delta, f)}</b></span>; })}</span> : null}
        {!compact && votes.length ? <span className="flex flex-wrap gap-x-3 gap-y-0.5 border-t pt-2 text-xs">{SPECIALISTS.map((a) => { const v = votes.find((x) => x.agent === a); return v ? <span key={a} className="flex items-center gap-1 text-muted">{t("agent.short." + a)}<VoteMark vote={v.vote} severe={v.severe} /></span> : null; })}</span> : null}
      </button>
    </li>
  );
}

/** Accept, change or reject. Nothing happens to the city before one of these buttons is pressed. */
export function DecisionBar() {
  const { t, f } = useT();
  const text = useRich();
  const { phase, proposals, chosen, decide, notice, outcome, detached } = useCouncil();
  const [editing, setEditing] = useState<string | null>(null), [skip, setSkip] = useState<number[]>([]);
  if (outcome) return <p role="status" data-outcome={outcome} className={cn("flex items-center gap-2 text-[13px]", outcome === "approved" ? "text-good" : "text-soft")}>{outcome === "approved" ? <Check size={16} /> : <CircleSlash size={16} />}{t("council.outcome." + outcome)}</p>;
  if (phase !== "waiting") return null;
  const p = proposals.find((x) => x.id === chosen);
  if (!p) return null;
  const open = editing === p.id;
  return (
    <div className="grid gap-2.5" data-decision>
      {notice !== "ready" ? <p role="alert" className="text-[13px] text-warn">{t(notice === "changed" ? "council.changed" : "err." + notice)}</p> : null}
      {open ? (
        <fieldset className="grid gap-1.5 rounded-md border p-3"><legend className="px-1 text-xs text-muted">{t("council.keepSteps")}</legend>
          {p.steps.map((s, i) => <label key={i} className="flex items-center gap-2 text-[13px]"><input type="checkbox" className="size-4 accent-[#3984ff]" checked={!skip.includes(i)} onChange={() => setSkip(skip.includes(i) ? skip.filter((x) => x !== i) : [...skip, i])} />{text(s)}</label>)}
          <div className="mt-1 flex gap-2"><Button disabled={!skip.length || skip.length === p.steps.length} onClick={() => { void decide({ action: "adjust", proposal: p.id, skip }); setEditing(null); setSkip([]); }}>{t("council.recalculate")}</Button><Button onClick={() => { setEditing(null); setSkip([]); }}>{t("ui.cancel")}</Button></div>
        </fieldset>
      ) : null}
      <div className="flex flex-wrap gap-2">
        <Button tone="primary" className="flex-1" disabled={!p.forecast?.affordable} onClick={() => void decide({ action: "approve", proposal: p.id })}>{t("council.approve", { cost: f.money(p.cost) })}</Button>
        {p.items.length > 1 && !detached ? <Button aria-expanded={open} onClick={() => { setEditing(open ? null : p.id); setSkip([]); }}>{t("council.edit")}</Button> : null}
        <Button onClick={() => void decide({ action: "reject" })}>{t("council.reject")}</Button>
      </div>
      {p.forecast?.affordable ? null : <p className="text-[13px] text-[#fca5a5]">{t("err.funds")}</p>}
    </div>
  );
}
export function Failure() {
  const { t } = useT();
  const { phase, error, retry } = useCouncil();
  if (phase !== "error") return null;
  return <div role="alert" className="grid gap-2 rounded-md border border-bad/40 p-3 text-[13px]"><p>{t(error === "network" ? "council.error.network" : error === "finished" ? "council.error.finished" : "council.error.server")}</p><Button className="w-fit" onClick={() => void retry()}>{t("council.retry")}</Button></div>;
}
