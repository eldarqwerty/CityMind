import { Annotation, Command, END, interrupt, START, StateGraph, type BaseCheckpointSaver, type LangGraphRunnableConfig } from "@langchain/langgraph";
import type { cities } from "../cities";
import type { CityState, ErrorCode } from "@/sim/types";
import type { Goal } from "@/sim/scenario";
import { critic, disagreements, finalReport, lastRound, rank, revise, specialist } from "./agents";
import { generate, makeProposal, stepText } from "./candidates";
import { intentSchema, parseIntent } from "./intent";
import type { Provider } from "./llm";
import { CHAIR, CRITIC, critiqueSchema, finalSchema, LANGUAGE, PARSER, reportSchema, ROLE } from "./prompts";
import { ALLOWED, TOOLS, Workbench } from "./tools";
import { SPECIALISTS, type CouncilEvent, type Critique, type Decision, type Disagreement, type FinalReport, type Intent, type Mode, type NodeId, type Proposal, type Report, type Specialist, type Text } from "./types";

type Store = ReturnType<typeof cities>;
export interface Run {
  thread: string; owner: string; locale: keyof typeof LANGUAGE;
  /** null when the city lives only in the browser: the approved plan is then applied there */
  store: Store | null;
  city?: CityState; llm: Provider | null;
  /** keeps finished reports, optional */
  archive?: (entry: { month: number; question: string; final: FinalReport; approved: string | null }) => Promise<void>;
}
const replace = <T,>(initial: T) => Annotation<T>({ reducer: (_, b) => b, default: () => initial });
/** The whole city never enters the checkpoint, only its version. Nodes read the city again when they need it. */
export const CouncilState = Annotation.Root({
  question: Annotation<string>(), intent: replace<Intent | null>(null), version: replace(0), month: replace(0), goal: replace<Goal>("balanced"), budget: replace(0), round: replace(0),
  proposals: replace<Proposal[]>([]), answer: replace<Text | null>(null),
  /** parallel members append their reports */
  reports: Annotation<Report[]>({ reducer: (a, b) => a.concat(b), default: () => [] }),
  failures: Annotation<Specialist[]>({ reducer: (a, b) => a.concat(b), default: () => [] }),
  conflicts: replace<Disagreement[]>([]), critique: replace<Critique | null>(null), final: replace<FinalReport | null>(null),
  decision: replace<Decision | null>(null), notice: replace<"ready" | "changed" | ErrorCode>("ready"), applied: replace<string | null>(null),
  mode: Annotation<Mode>({ reducer: (a, b) => (a === "fallback" ? a : b), default: () => "local" }),
});
type S = typeof CouncilState.State;
type Patch = Partial<typeof CouncilState.Update>;
const LIMIT = 90_000;

export function buildCouncil(run: Run, checkpointer?: BaseCheckpointSaver) {
  let bench: Workbench | undefined;
  /** After a restart the calculations continue from the stored proposals and the current city. */
  async function work(s: S): Promise<Workbench> {
    if (!bench) bench = new Workbench(run.city ?? (await run.store!.read(run.owner)).state);
    bench.proposals = s.proposals;
    return bench;
  }
  const emit = (config: LangGraphRunnableConfig, event: CouncilEvent) => config.writer?.(event);
  /** Real start, finish and duration of every node go to the interface. */
  const node = (id: NodeId, fn: (s: S, config: LangGraphRunnableConfig) => Promise<Patch> | Patch) => async (s: S, config: LangGraphRunnableConfig): Promise<Patch> => {
    const started = performance.now(), round = s.round;
    emit(config, { type: "node", node: id, status: "start", round });
    await new Promise((done) => setImmediate(done));
    let timer: NodeJS.Timeout | undefined;
    try {
      const patch = await Promise.race([Promise.resolve(fn(s, config)), new Promise<never>((_, fail) => { timer = setTimeout(() => fail(new Error("timeout")), LIMIT); })]);
      emit(config, { type: "node", node: id, status: "done", round, ms: Math.round(performance.now() - started) });
      return patch;
    } catch (e) {
      emit(config, { type: "node", node: id, status: "failed", round, ms: Math.round(performance.now() - started) });
      // One silent member does not stop the council
      if ((SPECIALISTS as readonly string[]).includes(id)) return { failures: [id as Specialist] };
      throw e;
    } finally { clearTimeout(timer); }
  };
  const language = `Language of the answer: ${LANGUAGE[run.locale]}.`;
  const brief = (p: Proposal[]) => p.map((x) => ({ id: x.id, actions: x.items, cost: x.cost, upkeep: x.upkeep, affordable: x.forecast?.affordable, revised: !!x.revised }));
  const fallback = (config: LangGraphRunnableConfig): Patch => { emit(config, { type: "mode", mode: "fallback" }); return { mode: "fallback" }; };

  const member = (agent: Specialist) => node(agent, async (s, config) => {
    const w = await work(s), started = performance.now();
    let report = specialist(w, agent, s.intent!, s.goal, s.round), patch: Patch = {};
    if (run.llm && s.mode === "ai") {
      try {
        const used: Report["tools"] = [];
        const r = await run.llm.ask({
          system: ROLE[agent] + " " + language, name: "submit_report", schema: reportSchema,
          user: JSON.stringify({ question: s.question, goal: s.goal, protect: s.intent!.protect, indicators: report.inputs, proposals: brief(s.proposals), calculated: report.assessments.map(({ proposal, score, facts }) => ({ proposal, score, facts })) }),
          tools: ALLOWED[agent].map((name) => ({ name, about: TOOLS[name].about, args: TOOLS[name].args, run: (args) => { const t = performance.now(), v = (TOOLS[name].run as (w: Workbench, a: unknown) => unknown)(w, args); used.push({ name, ms: Math.round((performance.now() - t) * 10) / 10 }); return v; } })),
        });
        report = {
          ...report, source: "ai", summary: { raw: r.summary }, risks: r.risks.map((raw) => ({ raw })), recommendation: { raw: r.recommendation }, alternative: r.alternative ? { raw: r.alternative } : null, tools: [...report.tools, ...used],
          // The model gives an opinion, calculated scores and limits stay in place
          assessments: report.assessments.map((a) => ({ ...a, vote: a.severe ? a.vote : r.votes.find((v) => v.proposal === a.proposal)?.vote ?? a.vote })),
        };
      } catch { patch = fallback(config); }
    }
    report = { ...report, ms: Math.round(performance.now() - started) };
    emit(config, { type: "report", report });
    return { ...patch, reports: [report] };
  });

  const graph = new StateGraph(CouncilState)
    .addNode("parse", node("parse", async (s, config) => {
      let intent = parseIntent(s.question), patch: Patch = {};
      if (run.llm) {
        try { const r = await run.llm.ask({ system: PARSER, user: s.question, name: "set_parameters", schema: intentSchema }); intent = { ...r, kind: r.kind === "road" ? null : r.kind }; patch = { mode: "ai" }; } catch { patch = fallback(config); }
      }
      return { ...patch, intent };
    }))
    .addNode("validate", node("validate", (s, config) => {
      const intent = intentSchema.safeParse(s.intent);
      if (!intent.success) return { intent: { ...parseIntent(""), understood: false } };
      emit(config, { type: "intent", intent: s.intent! });
      return {};
    }))
    .addNode("clarify", node("clarify", (_, config) => { const answer: Text = { key: "council.answer.clarify" }; emit(config, { type: "answer", text: answer }); return { answer }; }))
    .addNode("loadState", node("loadState", async () => {
      const r = run.city ? { version: 0, state: run.city } : await run.store!.read(run.owner);
      bench = new Workbench(r.state);
      return { version: r.version, month: r.state.month };
    }), { retryPolicy: { maxAttempts: 3 } })
    .addNode("context", node("context", (s) => ({ budget: s.intent!.budget ?? 0, round: 0 })))
    .addNode("candidates", node("candidates", async (s, config) => {
      const w = await work(s), r = generate(w, s.intent!);
      if (r.answer) emit(config, { type: "answer", text: r.answer, places: r.places });
      return { proposals: r.proposals, goal: r.goal, budget: r.budget, answer: r.answer ?? null };
    }))
    .addNode("forecast", node("forecast", async (s, config) => {
      const w = await work(s);
      const proposals = s.proposals.map((p) => makeProposal(w, p.id, p.title, p.origin, p.items, s.goal, s.intent!.months)).map((p, i) => ({ ...p, revised: s.proposals[i].revised })).filter((p) => p.forecast);
      emit(config, { type: "proposals", proposals, round: s.round });
      return { proposals };
    }));
  const withAgents = SPECIALISTS.reduce((g, id) => g.addNode(id, member(id)) as unknown as typeof g, graph as unknown as StateGraph<typeof CouncilState.spec, S, Patch, string>);
  return withAgents
    .addNode("merge", node("merge", (s) => { if (!lastRound(s.reports).length) throw new Error("No reports"); return {}; }))
    .addNode("disagreements", node("disagreements", (s, config) => { const conflicts = disagreements(s.proposals, s.reports); emit(config, { type: "disagreements", list: conflicts, round: s.round }); return { conflicts }; }))
    .addNode("critic", node("critic", async (s, config) => {
      const w = await work(s);
      let critique = critic(w, s.intent!, s.goal, s.reports, s.conflicts, s.round), patch: Patch = {};
      if (run.llm && s.mode === "ai") {
        try {
          const r = await run.llm.ask({ system: CRITIC + " " + language, name: "submit_review", schema: critiqueSchema, user: JSON.stringify({ question: s.question, proposals: brief(s.proposals), calculatedIssues: critique.issues, robust: critique.robust, reports: lastRound(s.reports).map((x) => ({ agent: x.agent, summary: x.summary, risks: x.risks, votes: x.assessments.map((a) => [a.proposal, a.vote]) })) }) });
          critique = { ...critique, source: "ai", summary: { raw: r.summary }, issues: [...critique.issues, ...r.issues.filter((i) => s.proposals.some((p) => p.id === i.proposal)).map((i) => ({ proposal: i.proposal, severity: "low" as const, text: { raw: i.text } }))] };
        } catch { patch = fallback(config); }
      }
      emit(config, { type: "critique", critique });
      return { ...patch, critique };
    }))
    .addNode("revise", node("revise", async (s) => { const w = await work(s); return { proposals: revise(w, s.intent!, s.goal, s.reports, s.critique!, s.budget) ?? s.proposals, round: s.round + 1 }; }))
    .addNode("rank", node("rank", (s) => { const ranking = rank(s.proposals, s.reports, s.critique!.issues, s.intent!); return { final: finalReport(s.proposals, s.reports, s.critique!, s.conflicts, ranking, s.goal) }; }))
    .addNode("recommend", node("recommend", async (s, config) => {
      let final = s.final!, patch: Patch = {};
      if (run.llm && s.mode === "ai") {
        try {
          const r = await run.llm.ask({ system: CHAIR + " " + language, name: "submit_recommendation", schema: finalSchema, user: JSON.stringify({ question: s.question, recommended: final.recommended, ranking: final.ranking, proposals: brief(s.proposals), forecast: s.proposals.find((p) => p.id === final.ranking[0]?.proposal)?.forecast?.rows, disagreements: s.conflicts, reports: lastRound(s.reports).map((x) => ({ agent: x.agent, summary: x.summary })), review: s.critique!.summary }) });
          final = { ...final, source: "ai", summary: { raw: r.summary }, recommendation: { raw: r.recommendation } };
        } catch { patch = fallback(config); }
      }
      emit(config, { type: "final", report: final, proposals: s.proposals });
      if (!run.store) emit(config, { type: "approval", reason: "ready", proposal: final.recommended });
      return { ...patch, final };
    }))
    // The graph stops here until a person decides. No model can continue it.
    .addNode("approval", async (s: S, config: LangGraphRunnableConfig): Promise<Patch> => {
      const decision = interrupt<{ reason: string }, Decision>({ reason: s.notice });
      emit(config, { type: "node", node: "approval", status: "done", round: s.round });
      if (decision.action === "reject") { emit(config, { type: "rejected" }); await run.archive?.({ month: s.month, question: s.question, final: s.final!, approved: null }); }
      return { decision };
    })
    .addNode("adjust", node("adjust", async (s, config) => {
      const d = s.decision as Extract<Decision, { action: "adjust" }>, source = s.proposals.find((p) => p.id === d.proposal);
      if (!source) return { notice: "unknown" };
      const w = await work(s), items = source.items.filter((_, i) => !d.skip.includes(i));
      if (!items.length) return { notice: "unknown" };
      const edited: Proposal = { ...makeProposal(w, "edited", { key: "council.title.edited" }, "user", items, s.goal, s.intent!.months), revised: d.skip[0] === undefined ? undefined : { key: "council.revised.removed", params: { step: stepText(source.items[d.skip[0]], w.city) } } };
      const proposals = [...s.proposals.filter((p) => p.id !== "edited"), edited];
      emit(config, { type: "proposals", proposals, round: s.round });
      return { proposals, notice: "ready" };
    }))
    .addNode("apply", node("apply", async (s, config) => {
      const id = (s.decision as Extract<Decision, { action: "approve" }>).proposal, p = s.proposals.find((x) => x.id === id);
      if (!p) return { notice: "unknown", applied: null };
      const now = await run.store!.read(run.owner);
      // The city moved on after the analysis: show the new state and ask again
      if (now.version !== s.version) {
        const again = await run.store!.apply(run.owner, now.version, [{ id: `council-${run.thread}`, command: { type: "plan", title: "", items: p.items } }], true);
        if (!(again.ok && again.repeated)) return { notice: "changed", version: now.version, applied: null };
      }
      const r = await run.store!.apply(run.owner, now.version, [{ id: `council-${run.thread}`, command: { type: "plan", title: "", items: p.items } }]);
      if (!r.ok) return { notice: r.error === "conflict" ? "changed" : r.error, version: r.version, applied: null };
      emit(config, { type: "applied", version: r.version, state: r.state, proposal: id });
      return { applied: id, version: r.version };
    }))
    .addNode("save", node("save", async (s) => { await run.archive?.({ month: s.month, question: s.question, final: s.final!, approved: s.applied }); return {}; }), { retryPolicy: { maxAttempts: 2 } })
    .addEdge(START, "parse").addEdge("parse", "validate")
    .addConditionalEdges("validate", (s: S) => (s.intent?.understood ? "loadState" : "clarify"), ["loadState", "clarify"]).addEdge("clarify", END)
    .addEdge("loadState", "context").addEdge("context", "candidates")
    .addConditionalEdges("candidates", (s: S) => (s.proposals.length ? "forecast" : END), ["forecast", END])
    .addConditionalEdges("forecast", () => [...SPECIALISTS], [...SPECIALISTS])
    .addEdge([...SPECIALISTS], "merge").addEdge("merge", "disagreements").addEdge("disagreements", "critic")
    // At most one additional iteration
    .addConditionalEdges("critic", (s: S) => (s.critique!.needsRevision && s.round === 0 ? "revise" : "rank"), ["revise", "rank"]).addEdge("revise", "forecast")
    .addEdge("rank", "recommend")
    .addConditionalEdges("recommend", () => (run.store ? "approval" : END), ["approval", END])
    .addConditionalEdges("approval", (s: S) => (s.decision!.action === "approve" ? "apply" : s.decision!.action === "adjust" ? "adjust" : END), ["apply", "adjust", END])
    .addEdge("adjust", "approval")
    .addConditionalEdges("apply", (s: S) => (s.applied ? "save" : "approval"), ["save", "approval"]).addEdge("save", END)
    .compile({ checkpointer });
}
export { Command };
