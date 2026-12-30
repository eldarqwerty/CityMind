"use client";
import Link from "next/link";
import results from "@/research/results.json";
import { SPECIALISTS } from "@/server/council/types";
import { CONFIG } from "@/sim/config";
import { EVENTS } from "@/sim/events";
import { POLICIES } from "@/sim/policies";
import { useT } from "@/lib/i18n";
import { AGENT_ICON } from "../council/icons";
import { PageHeader } from "../PageHeader";
import { TableBox } from "../ui";
import { Backtest } from "./Backtest";

const PARTS = ["model", "equations", "assumptions", "council", "scenarios", "backtest", "experiment", "sources", "mayor", "land", "limits", "repeat"] as const;
const C = CONFIG;
/** The numbers are read from the configuration of the running model, so the page cannot fall behind the code. */
const EQUATIONS: { id: string; lines: string[] }[] = [
  { id: "labour", lines: [`L = ${C.labour.participation} · P`, `E = (L^−${C.labour.matching} + J^−${C.labour.matching})^(−1/${C.labour.matching})`, "u = 100 · (1 − E / L)"] },
  { id: "output", lines: [`GDP = E · ${C.output.perWorker} · A · W · skill^${C.output.skill} · (I / 72)^${C.output.infrastructure} · (1 − ${C.output.congestion} · T / 100) · (1 − ${C.output.shortage} · G)`, `A(t+1) = ${1 + C.output.trend} · A(t)`] },
  { id: "traffic", lines: [`T = 100 · (1 − exp(−${C.transport.scale} · (cars / capacity)^${C.transport.exponent}))`, `transit share ≤ ${C.transport.transitMax + C.transport.transitBase / 2}`] },
  { id: "air", lines: ["target = 100 · (1 − exp(−(0.62 · own + 0.38 · neighbours) · green))", `D(t+1) = D(t) + ${C.pollution.speed} · (target − D(t))`] },
  { id: "services", lines: [`access = 100 · (1 − exp(−${C.services.curve} · places / residents · funding^${C.services.elasticity}))`] },
  { id: "skill", lines: [`lag₁ += (learning − lag₁) / ${C.education.stage1}`, `lag₂ += (lag₁ − lag₂) / ${C.education.stage2}`, `skill += (lag₂ − skill) / ${C.education.skill}`] },
  { id: "wear", lines: [`I(t+1) = I(t) − ${C.infrastructure.wear} · (0.75 + ${C.infrastructure.congestion} · T / 100) + ${C.infrastructure.repair} · maintenance^0.7 · (100 − I) / ${100 - C.infrastructure.target}`] },
  { id: "migration", lines: [`flow = ${C.migration.pull} · (S − ${C.migration.neutral}) / 10 + 0.012 · (J / L − 0.97)`, `|flow| ≤ ${C.migration.cap}`] },
  { id: "budget", lines: ["B(t+1) = B(t) + taxes + fees − services − upkeep − programmes − emergencies", `tax = base · r · exp(−${C.tax.avoidance} · r)`] },
];
const FLOW = ["parse", "loadState", "candidates", "forecast", "agents", "critic", "rank", "approval", "apply"] as const;
const METHODS = ["rules", "single", "council"] as const;

function Part({ id, children }: { id: (typeof PARTS)[number]; children: React.ReactNode }) {
  const { t } = useT();
  return <section id={id} aria-labelledby={id + "-title"} className="scroll-mt-20 border-t pt-8 pb-12 first:border-t-0 first:pt-0"><h2 id={id + "-title"} className="mb-3 text-xl">{t("method." + id)}</h2><div className="grid grid-cols-[minmax(0,1fr)] gap-4 [&_p]:max-w-[70ch]">{children}</div></section>;
}
export function MethodPage() {
  const { t, f } = useT();
  const text = (k: string) => t(k).split("\n").map((x) => <p key={x}>{x}</p>);
  const { summary, paired, byGoal, setup } = results, range = (r: { mean: number; low: number; high: number }) => t("exp.range", { mean: f.delta(r.mean), low: f.delta(r.low), high: f.delta(r.high) });
  return (
    <>
      <PageHeader current="methodology" />
      <main id="main" className="mx-auto grid max-w-[1180px] gap-x-14 px-5 py-10 lg:grid-cols-[200px_minmax(0,1fr)]">
        <div className="mb-10 lg:col-span-2"><h1 className="text-3xl">{t("page.methodology")}</h1><p className="mt-2 max-w-[70ch] text-base text-soft">{t("method.intro")}</p></div>
        <nav aria-label={t("method.contents")} className="mb-10 self-start lg:sticky lg:top-20"><ol className="grid gap-0.5 text-[13px] max-lg:grid-cols-2">{PARTS.map((id) => <li key={id}><a href={"#" + id} className="block rounded-sm py-1 text-soft hover:text-ink">{t("method." + id)}</a></li>)}</ol></nav>
        <div className="min-w-0">
          <Part id="model">{text("method.model.text")}<dl className="grid gap-x-8 gap-y-2 border-y py-4 text-[13px] sm:grid-cols-4">{([["step", t("method.month")], ["districts", "10"], ["policies", String(POLICIES.length)], ["events", String(EVENTS.length)]] as const).map(([k, v]) => <div key={k}><dt className="text-muted">{t("method.fact." + k)}</dt><dd className="text-lg font-medium">{v}</dd></div>)}</dl></Part>
          <Part id="equations">{text("method.equations.text")}<div className="divide-y border-y">{EQUATIONS.map((e) => <div key={e.id} className="grid gap-x-8 gap-y-2 py-4 md:grid-cols-[1fr_1.35fr]"><div><h3 className="text-sm">{t("eq." + e.id)}</h3><p className="mt-1 text-[13px] text-soft">{t("eq." + e.id + ".text")}</p></div><div>{e.lines.map((l) => <code key={l} className="block py-0.5 pl-4 -indent-4 font-mono text-[12.5px] text-[#b9d4ff]">{l}</code>)}</div></div>)}</div></Part>
          <Part id="assumptions"><h3 className="text-sm">{t("method.economy")}</h3>{text("method.economy.text")}<h3 className="text-sm">{t("method.nature")}</h3>{text("method.nature.text")}</Part>
          <Part id="council">{text("method.council.text")}
            <ol className="flex flex-wrap gap-x-1 gap-y-2 text-[13px]">{FLOW.map((n, i) => <li key={n} className="flex items-center gap-1"><span className="rounded-md border bg-bg2 px-2.5 py-1">{n === "agents" ? t("method.agents5") : n === "critic" ? t("agent.critic") : t("node." + n)}</span>{i < FLOW.length - 1 ? <span aria-hidden="true" className="text-muted">→</span> : null}</li>)}</ol>
            <dl className="divide-y border-y">{[...SPECIALISTS, "critic" as const, "orchestrator" as const].map((a) => { const I = AGENT_ICON[a]; return <div key={a} className="grid items-center gap-x-4 gap-y-0.5 py-2.5 sm:grid-cols-[17rem_1fr]"><dt className="flex items-center gap-2.5 font-medium"><I size={16} className="text-cyan" aria-hidden="true" />{t("agent." + a)}</dt><dd className="text-[13px] text-soft">{t("agent." + a + ".role")}</dd></div>; })}</dl>{text("method.council.safety")}</Part>
          <Part id="scenarios">{text("method.scenarios.text")}<Link href="/scenarios" className="w-fit text-cyan hover:underline">{t("scenarios.openPage")}</Link></Part>
          <Part id="backtest">{text("method.backtest.text")}<div className="grid gap-1 font-mono text-[12.5px] text-[#b9d4ff]"><code>MAE = (1 / n) · Σ |forecast − fact|</code><code>RMSE = √((1 / n) · Σ (forecast − fact)²)</code><code>skill = 1 − RMSE / RMSE(naive)</code></div><Backtest /></Part>
          <Part id="experiment"><p>{t("exp.text", { seeds: setup.seeds.length, questions: setup.questions.length, worlds: setup.worlds, spread: setup.spread * 100, budget: setup.budget, years: setup.months / 12 })}</p>
            <TableBox label={t("method.experiment")}><table data-experiment className="w-full min-w-[640px] text-[13px]"><thead className="text-xs text-muted"><tr><th className="py-1.5 text-left font-normal">{t("exp.method")}</th>{["goal", "score", "harmed", "debt", "empty"].map((k) => <th key={k} className="px-2 text-right font-normal">{t("exp." + k)}</th>)}</tr></thead><tbody>{METHODS.map((m) => { const r = summary[m]; return <tr key={m} className="border-t"><th scope="row" className="py-2 text-left font-normal">{t("exp." + m)}</th><td className="num px-2 text-right">{f.delta(r.goalGain)}</td><td className="num px-2 text-right">{f.delta(r.scoreGain)}</td><td className="num px-2 text-right">{f.one(r.harmed)}</td><td className="num px-2 text-right">{f.percent(r.debt * 100)}</td><td className="num px-2 text-right">{t("exp.of", { n: r.empty, all: r.cases })}</td></tr>; })}</tbody></table></TableBox>
            <p>{t("exp.finding", { goal: range(paired.single.goalGain), score: range(paired.single.scoreGain), harmed: range(paired.single.harmed) })}</p>
            <details><summary className="text-[13px] text-cyan">{t("exp.byGoal")}</summary><TableBox label={t("exp.byGoal")} className="mt-2"><table className="w-full min-w-[560px] text-[13px]"><thead className="text-xs text-muted"><tr><th className="py-1.5 text-left font-normal">{t("lab.priority")}</th>{METHODS.map((m) => <th key={m} className="px-2 text-right font-normal">{t("exp." + m)}</th>)}</tr></thead><tbody>{Object.entries(byGoal).map(([g, r]) => <tr key={g} className="border-t"><th scope="row" className="py-1.5 text-left font-normal">{t("goal." + g)}</th>{METHODS.map((m) => <td key={m} className="num px-2 text-right">{f.delta(r[m].goalGain)} / {f.delta(r[m].scoreGain)}</td>)}</tr>)}</tbody></table><p className="mt-1.5 text-xs text-muted">{t("exp.cell")}</p></TableBox></details>
            {text("exp.caveats")}</Part>
          <Part id="sources">{text("method.sources.text")}</Part>
          <Part id="mayor">{text("method.mayor.text")}<Link href="/mayors" className="w-fit text-cyan hover:underline">{t("board.open")}</Link></Part>
          <Part id="land">{text("method.land.text")}</Part>
          <Part id="limits"><ul className="grid max-w-[70ch] list-disc gap-2 pl-5 marker:text-muted">{t("method.limits.text").split("\n").map((x) => <li key={x}>{x}</li>)}</ul></Part>
          <Part id="repeat">{text("method.repeat.text")}<pre className="scroll rounded-md border bg-bg2 p-3 font-mono text-[12.5px]">{"npm test\nnpm run experiment\nnpm run test:db"}</pre></Part>
        </div>
      </main>
    </>
  );
}
