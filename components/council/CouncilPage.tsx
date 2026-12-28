"use client";
import { useEffect, useState } from "react";
import dynamic from "next/dynamic";
import Link from "next/link";
import { Map } from "lucide-react";
import { SPECIALISTS, type AgentId, type Specialist } from "@/server/council/types";
import type { Archived } from "@/server/council/service";
import { lastReports, useCouncil } from "@/lib/council";
import { api, useGame } from "@/lib/game";
import { useT } from "@/lib/i18n";
import { useRich } from "@/lib/rich";
import { rowText } from "@/lib/view";
import { PageHeader } from "../PageHeader";
import { cn, Segmented, TableBox } from "../ui";
import { Composer, DecisionBar, Examples, Failure, ModeBadge, ProposalCard, VoteMark } from "./parts";
import { AGENT_ICON } from "./icons";

const CouncilGraph = dynamic(() => import("./CouncilGraph"), { ssr: false });
const TrendChart = dynamic(() => import("../ui/TrendChart"), { ssr: false, loading: () => <div className="h-[200px]" /> });
const AGENTS: AgentId[] = [...SPECIALISTS, "critic", "orchestrator"];

function Part({ name, children }: { name: string; children: React.ReactNode }) {
  const { t } = useT();
  return <section><h3 className="mb-1 text-xs font-medium text-muted">{t(name)}</h3>{children}</section>;
}
function AgentPanel({ agent, onAgent }: { agent: AgentId; onAgent: (a: AgentId) => void }) {
  const { t, f } = useT();
  const text = useRich();
  const { reports, critique, final, proposals, nodes } = useCouncil();
  const rounds = reports.filter((r) => r.agent === agent), [round, setRound] = useState(0);
  const report = rounds.find((r) => r.round === round) ?? rounds.at(-1);
  const Icon = AGENT_ICON[agent], title = (id: string) => { const p = proposals.find((x) => x.id === id); return p ? text(p.title) : id; };
  const wait = <p className="text-[13px] text-soft">{t("agent.idle")}</p>;
  return (
    <aside aria-label={t("agent." + agent)} data-agent-panel={agent} className="flex flex-col gap-4 border-l bg-bg2 p-4 max-lg:border-t max-lg:border-l-0">
      <div className="scroll flex gap-0.5 lg:hidden" role="group" aria-label={t("council.members")}>{AGENTS.map((a) => { const I = AGENT_ICON[a]; return <button key={a} type="button" aria-pressed={a === agent} aria-label={t("agent." + a)} onClick={() => onAgent(a)} className="icon-btn"><I size={17} /></button>; })}</div>
      <div className="flex items-start gap-3"><Icon size={22} className="mt-0.5 flex-none text-cyan" aria-hidden="true" /><div><h2 className="text-base">{t("agent." + agent)}</h2><p className="text-[13px] text-soft">{t("agent." + agent + ".role")}</p></div></div>
      {agent === "critic" ? critique ? (
        <>
          <Part name="agent.summary"><p className="text-[13px]">{text(critique.summary)}</p></Part>
          <Part name="agent.risks">{critique.issues.length ? <ul className="grid gap-1.5 text-[13px]">{critique.issues.map((i, k) => <li key={k} className={cn("border-l-2 pl-2.5", i.severity === "high" ? "border-l-warn" : "border-l-line")}><span className="block text-xs text-muted">{title(i.proposal)}</span>{text(i.text)}</li>)}</ul> : <p className="text-[13px] text-soft">{t("critic.none")}</p>}</Part>
          {critique.robust ? <Part name="critic.robust"><p className="text-[13px]">{t(critique.robust.holds ? "critic.holds" : "critic.breaks", { low: f.two(critique.robust.low), high: f.two(critique.robust.high) })}</p></Part> : null}
          <p className="num text-xs text-muted">{t("agent.time", { n: f.int(nodes.critic?.ms ?? critique.ms) })}</p>
        </>
      ) : wait : agent === "orchestrator" ? final ? (
        <><Part name="agent.summary"><p className="text-[13px]">{text(final.summary)}</p></Part><Part name="agent.recommendation"><p className="text-[13px]">{text(final.recommendation)}</p></Part><Part name="council.ranking"><ol className="grid gap-1 text-[13px]">{final.ranking.map((r, i) => <li key={r.proposal} className="flex justify-between gap-3"><span>{i + 1}. {title(r.proposal)}</span><span className="num text-soft">{f.two(r.total)}</span></li>)}</ol></Part></>
      ) : wait : report ? (
        <>
          {rounds.length > 1 ? <Segmented label={t("council.round")} value={report.round} onChange={setRound} options={rounds.map((r) => ({ value: r.round, label: t("council.roundN", { n: r.round + 1 }) }))} /> : null}
          <Part name="agent.inputs"><dl className="grid grid-cols-[1fr_auto] gap-y-0.5 text-[13px]">{report.inputs.map((i) => <div key={i.key} className="contents"><dt className="text-soft">{t("row." + i.key)}</dt><dd className="num text-right">{rowText(i.key, i.value, f)}</dd></div>)}</dl></Part>
          <Part name="agent.summary"><p className="text-[13px]">{text(report.summary)}</p></Part>
          <Part name="agent.votes"><ul className="grid gap-1 text-[13px]">{report.assessments.map((a) => <li key={a.proposal}><span className="flex justify-between gap-3"><span>{title(a.proposal)}</span><VoteMark vote={a.vote} severe={a.severe} /></span><span className="block text-xs text-muted">{a.facts.map(text).join(", ")}</span></li>)}</ul></Part>
          {report.risks.length ? <Part name="agent.risks"><ul className="grid gap-1 text-[13px]">{report.risks.map((r, i) => <li key={i}>{text(r)}</li>)}</ul></Part> : null}
          <Part name="agent.recommendation"><p className="text-[13px]">{text(report.recommendation)}</p></Part>
          {report.alternative ? <Part name="agent.alternative"><p className="text-[13px]">{text(report.alternative)}</p></Part> : null}
          <Part name="agent.tools"><p className="text-xs text-soft">{[...new Set(report.tools.map((c) => c.name))].map((n) => `${n} × ${report.tools.filter((c) => c.name === n).length}`).join(", ")}</p></Part>
          <p className="num text-xs text-muted">{t("agent.time", { n: f.int(report.ms) })}. {t(report.source === "ai" ? "council.mode.ai" : "council.mode.local")}</p>
        </>
      ) : wait}
    </aside>
  );
}

function ReportView() {
  const { t, f } = useT();
  const text = useRich();
  const c = useCouncil(), final = c.final, p = c.proposals.find((x) => x.id === c.chosen);
  if (!final) return c.answer ? <section className="mx-auto max-w-3xl px-5 py-10"><p className="text-lg">{text(c.answer)}</p></section> : null;
  const list = (items: Parameters<typeof text>[0][]) => <ul className="grid gap-1 text-soft">{items.map((x, i) => <li key={i}>{text(x)}</li>)}</ul>;
  const agents = lastReports(c.reports);
  return (
    <section id="report" aria-label={t("report.title")} data-report className="scroll-mt-14 mx-auto grid max-w-[1180px] gap-x-12 gap-y-10 px-5 py-10 lg:grid-cols-[minmax(0,1fr)_380px]">
      <div className="grid content-start gap-8">
        <div><h2 className="text-xl">{t("report.summary")}</h2>{c.answer ? <p className="mt-2 text-[15px]">{text(c.answer)}</p> : null}<p className="mt-2 max-w-[68ch] text-[15px] leading-relaxed">{text(final.summary)}</p></div>
        {p?.forecast ? <div><h3 className="mb-2 text-sm">{t("report.path", { name: text(p.title) })}</h3><TrendChart label={t("row.cash")} height={200} zero data={p.forecast.series.map(({ month, cash, cashBase }) => ({ month, cash, cashBase }))} series={[{ id: "cash", name: t("report.withPlan"), color: "#3984ff" }, { id: "cashBase", name: t("report.withoutPlan"), color: "#8494ab", dashed: true }]} format={(v) => f.money(v)} /></div> : null}
        <div className="grid gap-x-10 gap-y-7 sm:grid-cols-2 [&_h3]:mb-1.5 [&_h3]:text-sm">
          <div><h3>{t("report.outcomes")}</h3>{list(final.outcomes)}</div><div><h3>{t("report.financial")}</h3>{list(final.financial)}</div>
          <div><h3>{t("report.environmental")}</h3>{list(final.environmental)}</div><div><h3>{t("report.risks")}</h3>{final.risks.length ? list(final.risks) : <p className="text-soft">{t("critic.none")}</p>}</div>
        </div>
        <div><h3 className="mb-2 text-sm">{t("report.disagreements")}</h3>
          <TableBox label={t("report.title")}><table className="w-full min-w-[520px] text-[13px]"><thead className="text-xs text-muted"><tr><th className="py-1.5 text-left font-normal">{t("report.option")}</th>{agents.map((r) => <th key={r.agent} className="px-2 py-1.5 text-left font-normal">{t("agent.short." + r.agent)}</th>)}</tr></thead>
            <tbody>{c.proposals.map((x) => <tr key={x.id} className="border-t"><th scope="row" className="py-2 pr-3 text-left font-normal">{text(x.title)}</th>{agents.map((r) => { const a = r.assessments.find((y) => y.proposal === x.id); return <td key={r.agent} className="px-2">{a ? <VoteMark vote={a.vote} severe={a.severe} /> : null}</td>; })}</tr>)}</tbody></table></TableBox>
          {c.conflicts.length ? <ul className="mt-2 grid gap-1 text-[13px] text-soft">{c.conflicts.map((x) => <li key={x.proposal}>{text(c.proposals.find((y) => y.id === x.proposal)?.title ?? { raw: x.proposal })}. {text(x.about)}</li>)}</ul> : null}
        </div>
      </div>
      <div className="grid content-start gap-3 lg:sticky lg:top-20"><h2 className="text-base">{t("report.recommendation")}</h2><p className="text-[13px]">{text(final.recommendation)}</p><ul className="grid gap-2">{final.ranking.map((r) => c.proposals.find((x) => x.id === r.proposal)).concat(c.proposals.filter((x) => x.id === "edited")).map((x) => x && <ProposalCard key={x.id} p={x} />)}</ul><DecisionBar /></div>
    </section>
  );
}
function Archive() {
  const { t, f } = useT();
  const text = useRich();
  const outcome = useCouncil((s) => s.outcome), [list, setList] = useState<Archived[]>([]);
  useEffect(() => { api<{ reports: Archived[] }>("council").then((r) => setList(r.reports)).catch(() => {}); }, [outcome]);
  if (!list.length) return null;
  return <section className="mx-auto max-w-[1180px] px-5 pb-16"><h2 className="mb-3 text-base">{t("report.archive")}</h2><ul className="divide-y border-y">{list.map((r) => <li key={r.at}><details className="py-2.5"><summary className="flex flex-wrap gap-x-4 text-[13px]"><span className="num text-muted">{f.date(r.month)}</span><span className="flex-1">{r.question}</span><span className={r.approved ? "text-good" : "text-soft"}>{t(r.approved ? "council.outcome.approved" : "council.outcome.rejected")}</span></summary><p className="mt-2 max-w-[68ch] text-[13px] text-soft">{text(r.final.summary)} {text(r.final.recommendation)}</p></details></li>)}</ul></section>;
}

export function CouncilPage() {
  const { t } = useT();
  const c = useCouncil(), loaded = useGame((s) => !!s.state), [agent, setAgent] = useState<AgentId>("economy");
  return (
    <>
      <PageHeader current="council" />
      <main id="main">
        <div className="grid border-b lg:min-h-[max(560px,calc(100svh-53px))] lg:grid-cols-[310px_minmax(0,1fr)_330px]">
          <div className="flex flex-col gap-4 border-r p-4 max-lg:border-r-0 max-lg:border-b">
            <div><h1 className="text-xl">{t("section.council")}</h1><p className="mt-1 text-[13px] text-soft">{t("council.intro")}</p></div>
            <div className="flex items-center gap-2"><ModeBadge /></div>
            {c.phase === "idle" ? <Examples /> : <div className="grid gap-3"><p className="rounded-md bg-[#1b2940] px-3 py-2 text-[13px]">{c.question}</p>{c.phase === "running" ? <p role="status" className="text-[13px] text-soft">{t(c.nodes.critic ? "council.progress.review" : c.nodes.forecast ? "council.progress.agents" : "council.progress.search", { count: SPECIALISTS.filter((a: Specialist) => c.nodes[a]?.status === "done").length })}</p> : null}<Failure />{c.final ? <a href="#report" className="btn btn-primary w-full">{t("council.readReport")}</a> : null}</div>}
            <div className="mt-auto grid gap-3">{loaded ? <Composer /> : null}<Link href="/city" className="flex items-center gap-2 text-[13px] text-cyan hover:underline"><Map size={15} aria-hidden="true" />{t("council.toCity")}</Link></div>
          </div>
          <div className="relative min-h-[380px]" data-graph><CouncilGraph agent={agent} onAgent={setAgent} /></div>
          <AgentPanel agent={agent} onAgent={setAgent} />
        </div>
        <ReportView />
        <Archive />
      </main>
    </>
  );
}
