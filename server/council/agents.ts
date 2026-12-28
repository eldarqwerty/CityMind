import { POLICY } from "@/sim/policies";
import { GOAL_ROW, LOWER, withParameter, type Goal } from "@/sim/scenario";
import type { RowKey } from "@/sim/types";
import { atoms, districtText, extend, factText as rowText, harmed, search, stepText } from "./candidates";
import { toolbox, type Workbench } from "./tools";
import type { Assessment, Critique, Delta, Disagreement, FinalReport, Intent, Proposal, Ranking, Report, Specialist, Text, Vote } from "./types";

const clamp = (v: number, a = -1, b = 1) => Math.min(b, Math.max(a, v));
/** What each member looks at. `scale` is the change that the member calls large. */
const FOCUS: Record<Specialist, { inputs: RowKey[]; weigh: { key: RowKey; weight: number; scale: (base: number) => number }[] }> = {
  economy: { inputs: ["gdp", "unemployment", "skill", "industry"], weigh: [{ key: "gdp", weight: 0.55, scale: (b) => b * 0.03 }, { key: "unemployment", weight: 0.45, scale: () => 1.5 }] },
  finance: { inputs: ["cash", "revenue", "operating", "capital"], weigh: [{ key: "cash", weight: 1, scale: () => 80 }] },
  environment: { inputs: ["air", "renewable", "shortage"], weigh: [{ key: "air", weight: 0.75, scale: () => 2.5 }, { key: "renewable", weight: 0.25, scale: () => 15 }] },
  infrastructure: { inputs: ["traffic", "infrastructure", "shortage", "renewable"], weigh: [{ key: "traffic", weight: 0.5, scale: () => 3 }, { key: "infrastructure", weight: 0.35, scale: () => 3 }, { key: "shortage", weight: 0.15, scale: () => 2 }] },
  social: { inputs: ["satisfaction", "healthcare", "education", "housing"], weigh: [{ key: "satisfaction", weight: 0.4, scale: () => 1.5 }, { key: "healthcare", weight: 0.25, scale: () => 5 }, { key: "education", weight: 0.25, scale: () => 5 }, { key: "housing", weight: 0.1, scale: () => 2 }] },
};
const verdict = (score: number): Vote => (score > 0.12 ? "support" : score < -0.12 ? "oppose" : "neutral");

/** One specialist: reads only its own indicators through its own tools and returns a typed report. */
export function specialist(w: Workbench, agent: Specialist, intent: Intent, goal: Goal, round: number): Report {
  const started = performance.now(), tools = toolbox(w, agent), focus = FOCUS[agent];
  const metrics = tools.use("getCityMetrics", { keys: focus.inputs });
  const assessments: Assessment[] = w.proposals.map((p) => {
    let rows: Delta[], score: number, severe = false;
    const facts: Text[] = [];
    if (agent === "finance") {
      const cost = tools.use("calculateProjectCost", { proposal: p.id }), budget = tools.use("forecastBudget", { proposal: p.id })!;
      // 1 means that the plan returned its price by the horizon, 0 that only the price is lost, below 0 that it keeps losing money
      const returned = (budget.end!.delta + cost.cost) / Math.max(20, cost.cost);
      score = clamp(0.8 * clamp(returned) - (budget.minCash < 25 ? 0.4 : 0) - (budget.affordable ? 0 : 0.8));
      severe = !budget.affordable || budget.minCash < 0;
      rows = [budget.end!];
      facts.push(rowText(budget.end!), { key: "council.fact.minCash", params: { value: { money: budget.minCash } } });
    } else {
      rows = agent === "economy" ? tools.use("forecastEmployment", { proposal: p.id }) : agent === "environment" ? tools.use("calculateEnvironmentalImpact", { proposal: p.id }).rows : (tools.use("compareScenarios", { proposal: p.id }) as Delta[]);
      const parts = focus.weigh.map(({ key, weight, scale }) => { const r = rows.find((x) => x.key === key)!; return { r, v: weight * clamp(((LOWER.has(key) ? -1 : 1) * r.delta) / scale(Math.abs(r.base)), -2, 2) }; });
      score = clamp(parts.reduce((a, x) => a + x.v, 0));
      facts.push(...parts.toSorted((a, b) => Math.abs(b.v) - Math.abs(a.v)).filter((x) => Math.abs(x.v) > 0.03).slice(0, 2).map((x) => rowText(x.r)));
      severe = score < -0.5 || (agent === "economy" && rows.some((r) => r.key === "unemployment" && r.value > 13 && r.delta > 0.3)) || (agent === "environment" && rows.some((r) => r.key === "air" && r.value < 45 && r.delta < -0.5));
    }
    return { proposal: p.id, vote: verdict(score), score: Math.round(score * 100) / 100, severe, facts };
  });
  const risks: Text[] = [];
  const worst = (key: "pollution" | "traffic" | "healthcare" | "education") => tools.use("getDistrictMetrics", { key })[0];
  if (agent === "economy" && metrics.unemployment > 7) risks.push({ key: "council.risk.unemployment", params: { value: metrics.unemployment } });
  if (agent === "economy" && metrics.skill < 0.95) risks.push({ key: "council.risk.skill" });
  if (agent === "finance") { const spent = tools.use("getDecisionHistory", { limit: 12 }).filter((d) => d.month > w.city.month - 12).reduce((a, d) => a + d.cost, 0); if (spent > w.city.cash) risks.push({ key: "council.risk.spending", params: { value: { money: spent } } }); if (metrics.revenue - metrics.operating < 1) risks.push({ key: "council.risk.balance", params: { value: { money: metrics.revenue - metrics.operating } } }); }
  if (agent === "environment") { const d = worst("pollution"); if (d.value > 60) risks.push({ key: "council.risk.pollution", params: { district: districtText(d.index), value: d.value } }); }
  if (agent === "infrastructure") { const d = worst("traffic"); if (d.value > 60) risks.push({ key: "council.risk.traffic", params: { district: districtText(d.index), value: d.value } }); if (metrics.infrastructure < 66) risks.push({ key: "council.risk.wear", params: { value: metrics.infrastructure } }); }
  if (agent === "social") { const key = metrics.healthcare < metrics.education ? "healthcare" : "education", d = worst(key); risks.push({ key: "council.risk.access", params: { metric: { key: "dm." + key }, district: districtText(d.index), value: d.value } }); if (metrics.housing > 97) risks.push({ key: "council.risk.housing", params: { value: metrics.housing } }); }

  const order = assessments.toSorted((a, b) => b.score - a.score), top = order[0], low = order.at(-1);
  const title = (id: string) => w.proposals.find((p) => p.id === id)!.title;
  const summary: Text = !top ? { key: "council.agent.empty" } : top.vote === "support" ? { key: "council.agent.good", params: { name: title(top.proposal), facts: { list: top.facts } } } : low!.vote === "oppose" ? { key: "council.agent.bad", params: { name: title(low!.proposal), facts: { list: low!.facts } } } : { key: "council.agent.flat" };
  // The member may put forward its own cheapest useful step
  const main = focus.weigh[0].key, own = Object.entries(GOAL_ROW).find(([g, r]) => r === main && g !== "balanced")?.[0] as Goal | undefined;
  let alternative: Text | null = null;
  if (own && top?.vote !== "support") {
    const options = atoms(w.city).filter((a) => a.cost <= Math.max(0, w.city.cash - 15)).flatMap((a) => { const items = extend(w.city, [], a), f = items && w.forecast(items, intent.months, own); return f && f.gain > 0.1 && f.minCash > 0 ? [{ items, f }] : []; });
    const best = options.toSorted((a, b) => b.f.gain - a.f.gain)[0];
    if (best) alternative = { key: "council.agent.alternative", params: { step: stepText(best.items![0], w.city), fact: rowText(best.f.rows.find((r) => r.key === main)!) } };
  }
  return {
    agent, round, inputs: focus.inputs.map((key) => ({ key, value: metrics[key] })), assessments, summary, risks,
    recommendation: !top || top.vote !== "support" ? { key: low?.vote === "oppose" ? "council.agent.recAgainst" : "council.agent.recNeutral", params: { name: title((low ?? top)?.proposal ?? "") ?? "" } } : { key: "council.agent.recFor", params: { name: title(top.proposal) } },
    alternative, tools: tools.calls, ms: Math.round((performance.now() - started) * 10) / 10, source: "local",
  };
}

export const lastRound = (reports: Report[]) => { const round = Math.max(0, ...reports.map((r) => r.round)); return reports.filter((r) => r.round === round); };
export function disagreements(proposals: Proposal[], reports: Report[]): Disagreement[] {
  return proposals.flatMap((p) => {
    const views = lastRound(reports).map((r) => ({ agent: r.agent, a: r.assessments.find((x) => x.proposal === p.id) })).filter((x) => x.a);
    const support = views.filter((x) => x.a!.vote === "support"), oppose = views.filter((x) => x.a!.vote === "oppose");
    if (!support.length || !oppose.length) return [];
    const hard = oppose.toSorted((a, b) => a.a!.score - b.a!.score)[0];
    return [{ proposal: p.id, support: support.map((x) => x.agent), oppose: oppose.map((x) => x.agent), severe: oppose.some((x) => x.a!.severe), about: { key: "council.conflict", params: { agent: { key: "agent." + hard.agent }, facts: { list: hard.a!.facts } } } }];
  });
}

/** Looks for weak points instead of advantages: limits, reserve, late effects and dependence on assumptions. */
export function critic(w: Workbench, intent: Intent, goal: Goal, reports: Report[], conflicts: Disagreement[], round: number): Critique {
  const started = performance.now(), issues: Critique["issues"] = [];
  const lead = rank(w.proposals, reports, [], intent)[0]?.proposal;
  for (const p of w.proposals) {
    const f = p.forecast!, push = (severity: "low" | "high", text: Text) => issues.push({ proposal: p.id, severity, text });
    for (const k of harmed(f.rows, intent.protect)) push("high", { key: "council.issue.protect", params: { fact: rowText(f.rows.find((r) => r.key === k)!) } });
    if (!f.affordable) push("high", { key: "council.issue.unaffordable", params: { cost: { money: p.cost }, cash: { money: w.city.cash } } });
    else if (f.minCash < 0) push("high", { key: "council.issue.debt", params: { value: { money: f.minCash } } });
    else if (f.minCash < 25) push("low", { key: "council.issue.reserve", params: { value: { money: f.minCash } } });
    if (f.gain <= 0.05 && intent.type === "improve") push("high", { key: "council.issue.noGain" });
    const slow = p.items.find((i) => i.type === "policy" && POLICY.get(i.id)!.months + POLICY.get(i.id)!.ramp > f.months * 0.6);
    if (slow?.type === "policy") push("low", { key: "council.issue.slow", params: { name: { key: "policy." + slow.id } } });
    if (conflicts.some((c) => c.proposal === p.id && c.severe)) push("high", { key: "council.issue.conflict" });
  }
  const main = w.proposals.find((p) => p.id === lead);
  let robust: Critique["robust"] = null;
  if (main?.forecast && main.forecast.gain) {
    const gains = ([["output", "perWorker"], ["transport", "carsPerRoadCell"], ["pollution", "industry"], ["services", "elasticity"]] as const).flatMap((p) => [0.8, 1.2].map((k) => w.forecast(main.items, main.forecast!.months, goal, withParameter(p, k))?.gain ?? 0));
    robust = { proposal: main.id, holds: gains.every((g) => Math.sign(g) === Math.sign(main.forecast!.gain)), low: Math.min(...gains), high: Math.max(...gains) };
    if (!robust.holds) issues.push({ proposal: main.id, severity: "low", text: { key: "council.issue.fragile" } });
  }
  const serious = issues.some((i) => i.severity === "high" && i.proposal === lead);
  return { round, issues, robust, needsRevision: serious, summary: { key: serious ? "council.critic.revise" : issues.length ? "council.critic.notes" : "council.critic.clean", params: { count: issues.length } }, ms: Math.round((performance.now() - started) * 10) / 10, source: "local" };
}

/** One additional iteration: the plan gets a compensating step or loses the one that causes the conflict. */
export function revise(w: Workbench, intent: Intent, goal: Goal, reports: Report[], critique: Critique, budget: number): Proposal[] | null {
  const bad = new Set(critique.issues.filter((i) => i.severity === "high").map((i) => i.proposal));
  let changed = false;
  const list = w.proposals.map((p): Proposal => {
    if (!bad.has(p.id) || p.origin === "request" && !p.forecast!.affordable) return p;
    const against = lastRound(reports).filter((r) => r.assessments.some((a) => a.proposal === p.id && a.severe)).map((r) => r.agent);
    const pain = against[0] && against[0] !== "finance" ? FOCUS[against[0]].weigh[0].key : harmed(p.forecast!.rows, intent.protect)[0];
    const value = (key: RowKey, rows: Delta[]) => (LOWER.has(key) ? -1 : 1) * rows.find((r) => r.key === key)!.delta;
    const options: { items: Proposal["items"]; note: Text; score: number }[] = [];
    const keep = p.forecast!.gain * 0.7;
    if (pain) {
      const own = Object.entries(GOAL_ROW).find(([, r]) => r === pain)?.[0] as Goal;
      const more = search(w, { goal: own, budget, protect: [], months: intent.months, aim: "effect", steps: 1 }, p.items), f = more && w.forecast(more, intent.months, goal);
      if (more && f && f.gain >= keep && value(pain, f.rows) > value(pain, p.forecast!.rows)) options.push({ items: more, note: { key: "council.revised.added", params: { step: stepText(more.at(-1)!, w.city) } }, score: value(pain, f.rows) + 0.2 });
    }
    if (p.items.length > 1) for (const [i, item] of p.items.entries()) {
      const less = p.items.filter((_, k) => k !== i), f = w.forecast(less, intent.months, goal);
      if (f && f.gain >= keep && f.minCash >= p.forecast!.minCash) options.push({ items: less, note: { key: "council.revised.removed", params: { step: stepText(item, w.city) } }, score: pain ? value(pain, f.rows) : f.minCash / 100 });
    }
    const best = options.toSorted((a, b) => b.score - a.score)[0];
    if (!best) return p;
    changed = true;
    return { ...p, items: best.items, origin: "revision", revised: best.note };
  });
  return changed ? list : null;
}

export function rank(proposals: Proposal[], reports: Report[], issues: Critique["issues"], intent: Pick<Intent, "type">): Ranking[] {
  // Sites come in order of need, a nearly equal effect must not overrule it
  const need = intent.type === "where" ? 0.03 : 0;
  const views = lastRound(reports), top = Math.max(0.01, ...proposals.map((p) => Math.abs(p.forecast!.gain))), wide = Math.max(1, ...proposals.map((p) => Math.abs(p.forecast!.score)));
  return proposals.map((p, i): Ranking => {
    const votes = views.flatMap((r) => r.assessments.filter((a) => a.proposal === p.id).map((a) => (a.vote === "support" ? 1 : a.vote === "oppose" ? (a.severe ? -1.6 : -1) : 0) as number));
    const goal = p.forecast!.gain / top, overall = p.forecast!.score / wide, mean = votes.length ? votes.reduce((a, b) => a + b, 0) / votes.length : 0;
    const penalty = (p.forecast!.affordable ? 0 : 1) + 0.35 * issues.filter((i) => i.proposal === p.id && i.severity === "high").length + 0.05 * issues.filter((i) => i.proposal === p.id && i.severity === "low").length;
    const weight = intent.type === "compare" ? [0, 0.7, 0.3] : [0.45, 0.3, 0.25];
    const r2 = (v: number) => Math.round(v * 100) / 100;
    return { proposal: p.id, goal: r2(goal), overall: r2(overall), votes: r2(mean), penalty: r2(penalty), total: r2(weight[0] * goal + weight[1] * overall + weight[2] * mean - penalty + need * (proposals.length - i)) };
  }).toSorted((a, b) => b.total - a.total);
}

const SCALE: Partial<Record<RowKey, number>> = { gdp: 150, cash: 40, population: 4000, unemployment: 1, satisfaction: 1, air: 1.5, education: 3, healthcare: 3, traffic: 2, infrastructure: 2, renewable: 10, housing: 1.5, shortage: 1 };
export function finalReport(proposals: Proposal[], reports: Report[], critique: Critique, conflicts: Disagreement[], ranking: Ranking[], goal: Goal): FinalReport {
  const first = ranking[0], p = proposals.find((x) => x.id === first?.proposal), good = !!p && first.total > 0.05 && p.forecast!.affordable;
  const base = { ranking, source: "local" as const, risks: [...new Map([...critique.issues.filter((i) => i.proposal === p?.id).map((i) => i.text), ...lastRound(reports).flatMap((r) => r.risks)].map((t) => [JSON.stringify(t), t])).values()].slice(0, 6) };
  if (!p) return { ...base, recommended: null, summary: { key: "council.answer.nothing" }, outcomes: [], financial: [], environmental: [], recommendation: { key: "council.final.keep" } };
  const f = p.forecast!, row = (k: RowKey) => f.rows.find((r) => r.key === k)!;
  const against = conflicts.find((c) => c.proposal === p.id);
  return {
    ...base, recommended: good ? p.id : null,
    summary: { key: good ? "council.final.summary" : "council.final.weak", params: { name: p.title, steps: { list: p.steps }, fact: rowText(row(GOAL_ROW[goal])), months: Math.round(f.months / 12) } },
    outcomes: f.rows.filter((r) => Math.abs(r.delta) / (SCALE[r.key] ?? 1) > 0.15).toSorted((a, b) => Math.abs(b.delta) / (SCALE[b.key] ?? 1) - Math.abs(a.delta) / (SCALE[a.key] ?? 1)).slice(0, 6).map(rowText),
    financial: [{ key: "council.final.cost", params: { cost: { money: p.cost }, upkeep: { money: p.upkeep } } }, { key: "council.fact.minCash", params: { value: { money: f.minCash } } }, rowText(row("cash"))],
    environmental: [rowText(row("air")), rowText(row("renewable"))],
    recommendation: !good ? { key: "council.final.keep" } : against ? { key: "council.final.withDoubt", params: { name: p.title, doubt: against.about } } : { key: "council.final.agree", params: { name: p.title } },
  };
}
