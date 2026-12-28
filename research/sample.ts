/** Records one real local council session on the start city for the front page. Texts are stored as keys, so they switch language. */
import { writeFileSync } from "node:fs";
import { ask } from "../server/council/service";
import type { CouncilEvent } from "../server/council/types";
import { council } from "../i18n/en/council";
import { createCity } from "../sim/engine";

async function main() {
  const question = "council.example.1", events: CouncilEvent[] = [];
  for await (const e of ask({ kv: null, store: null, owner: "sample", locale: "en", env: {} }, council[question], createCity())) events.push(e);
  const final = events.find((e) => e.type === "final");
  if (final?.type !== "final") throw new Error("No result");
  const id = final.report.recommended ?? final.proposals[0].id, plan = final.proposals.find((p) => p.id === id)!;
  const reports = events.flatMap((e) => (e.type === "report" ? [e.report] : []));
  const votes = [...new Map(reports.map((r) => [r.agent, r])).values()].flatMap((r) => { const a = r.assessments.find((x) => x.proposal === id); return a ? [{ agent: r.agent, vote: a.vote, severe: a.severe, facts: a.facts.slice(0, 2) }] : []; });
  writeFileSync(new URL("./sample.json", import.meta.url), JSON.stringify({ question, title: plan.title, steps: plan.steps, cost: plan.cost, outcomes: final.report.outcomes, risks: final.report.risks.slice(0, 2), recommended: final.report.recommended !== null, votes }, null, 2) + "\n");
}
void main();
