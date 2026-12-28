"use client";
import { create } from "zustand";
import type { CouncilEvent, Critique, Decision, Disagreement, FinalReport, Intent, Mode, NodeId, Proposal, Report, Specialist, Text } from "@/server/council/types";
import type { CityState } from "@/sim/types";
import type { Kind } from "@/sim/catalog";
import { useCloud } from "./cloud";
import { useGame } from "./game";
import { useLocale } from "./i18n";
import { useUI } from "./ui";

export type NodeStatus = "idle" | "running" | "done" | "failed";
export interface NodeState { status: NodeStatus; ms: number; runs: number }
interface Council {
  phase: "idle" | "running" | "waiting" | "done" | "error";
  question: string;
  thread: string | null;
  mode: Mode;
  intent: Intent | null;
  nodes: Partial<Record<NodeId, NodeState>>;
  round: number;
  proposals: Proposal[];
  reports: Report[];
  conflicts: Disagreement[];
  critique: Critique | null;
  final: FinalReport | null;
  answer: Text | null;
  places: { district: number; value: number }[];
  /** proposal that the user is looking at */
  chosen: string | null;
  notice: string;
  outcome: "approved" | "rejected" | null;
  error: string | null;
  /** the approved plan is applied in the browser because the server has no copy of the city */
  detached: boolean;
  ask: (question: string) => Promise<void>;
  decide: (decision: Decision) => Promise<void>;
  retry: () => Promise<void>;
  choose: (id: string | null) => void;
  reset: () => void;
}
const EMPTY = {
  phase: "idle" as const, thread: null, mode: "local" as Mode, intent: null, nodes: {}, round: 0, proposals: [], reports: [], conflicts: [], critique: null, final: null, answer: null, places: [], chosen: null, notice: "ready", outcome: null, error: null, detached: false,
};

async function* lines(response: Response): AsyncGenerator<CouncilEvent> {
  const reader = response.body!.pipeThrough(new TextDecoderStream()).getReader();
  let rest = "";
  for (;;) {
    const { value, done } = await reader.read();
    rest += value ?? "";
    const parts = rest.split("\n");
    rest = parts.pop()!;
    for (const p of parts) if (p) yield JSON.parse(p);
    if (done) { if (rest) yield JSON.parse(rest); return; }
  }
}
export const lastReports = (reports: Report[]) => { const round = Math.max(0, ...reports.map((r) => r.round)); return reports.filter((r) => r.round === round); };

export const useCouncil = create<Council>()((set, get) => {
  let running: AbortController | null = null;
  const ghosts = (id: string | null) => useUI.setState({ ghosts: (get().proposals.find((p) => p.id === id)?.ghosts ?? []).map((g) => ({ ...g, kind: g.kind as Kind })) });
  function take(e: CouncilEvent) {
    switch (e.type) {
      case "thread": set({ thread: e.id, mode: e.mode }); break;
      case "mode": set({ mode: e.mode }); break;
      case "node": set((s) => ({ round: e.round, nodes: { ...s.nodes, [e.node]: { status: e.status === "start" ? "running" : e.status, ms: e.ms ?? 0, runs: (s.nodes[e.node]?.runs ?? 0) + (e.status === "start" ? 1 : 0) } } })); break;
      case "intent": set({ intent: e.intent }); break;
      case "proposals": set({ proposals: e.proposals, round: e.round }); break;
      case "report": set((s) => ({ reports: [...s.reports, e.report] })); break;
      case "disagreements": set({ conflicts: e.list }); break;
      case "critique": set({ critique: e.critique }); break;
      case "answer": set({ answer: e.text, places: e.places ?? [] }); break;
      case "final": set({ final: e.report, proposals: e.proposals, chosen: e.report.recommended ?? e.report.ranking[0]?.proposal ?? null }); ghosts(get().chosen); break;
      case "approval": set((s) => ({ phase: "waiting", notice: e.reason, chosen: e.proposal === "edited" ? "edited" : s.chosen, nodes: { ...s.nodes, approval: { status: "running", ms: 0, runs: 1 } } })); ghosts(get().chosen); break;
      case "applied": set({ outcome: "approved" }); useGame.getState().adopt({ version: e.version, state: e.state as CityState }); ghosts(null); break;
      case "rejected": set({ outcome: "rejected" }); ghosts(null); break;
      case "error": set({ phase: "error", error: e.code }); break;
    }
  }
  async function send(data: Record<string, unknown>) {
    running?.abort();
    const control = (running = new AbortController());
    try {
      const r = await fetch("/api/v2/council", { method: "POST", signal: control.signal, headers: { "Content-Type": "application/json", "X-CityMind": "1" }, body: JSON.stringify({ ...data, locale: useLocale.getState().locale }) });
      if (!r.ok) { set({ phase: "error", error: (await r.json().catch(() => null))?.error ?? "server" }); return; }
      for await (const e of lines(r)) { if (control.signal.aborted) return; take(e); }
      if (get().phase === "running") set({ phase: "done" });
    } catch { if (!control.signal.aborted) set({ phase: "error", error: "network" }); }
  }
  return {
    ...EMPTY, question: "",
    ask: async (question) => {
      const game = useGame.getState();
      game.setSpeed(0);
      set({ ...EMPTY, question, phase: "running" });
      useUI.setState({ ghosts: [] });
      const stored = await game.settle();
      if (get().question !== question) return;
      set({ detached: !stored });
      await send({ action: "ask", question, ...(stored ? {} : { state: useGame.getState().state }) });
    },
    decide: async (decision) => {
      const s = get();
      if (s.phase !== "waiting") return;
      if (s.detached) {
        const p = decision.action === "reject" ? null : s.proposals.find((x) => x.id === decision.proposal);
        if (decision.action === "approve" && p) {
          const error = useGame.getState().dispatch({ type: "plan", title: "", items: p.items });
          if (error) { set({ notice: error }); return; }
        } else if (decision.action === "adjust") { useGame.getState().toast("info", "council.detachedEdit"); return; }
        set({ phase: "done", outcome: p ? "approved" : "rejected" });
        ghosts(null);
        return;
      }
      await useGame.getState().settle();
      set({ phase: "running", notice: "ready" });
      await send({ action: "decide", thread: s.thread, decision });
      const { outcome, final, question, mode, proposals } = get();
      if (outcome) void useCloud.getState().insert("ai_reports", { month: useGame.getState().state!.month, question, mode, approved: outcome === "approved" && decision.action === "approve" ? decision.proposal : null, payload: { final, proposals } });
    },
    retry: async () => {
      const s = get();
      if (s.thread && !s.detached && s.error === "council") { set({ phase: "running", error: null }); await send({ action: "retry", thread: s.thread }); if (get().error === "finished") await get().ask(s.question); } else await get().ask(s.question);
    },
    choose: (chosen) => { set({ chosen }); if (get().phase === "waiting") ghosts(chosen); },
    reset: () => { running?.abort(); set({ ...EMPTY, question: "" }); useUI.setState({ ghosts: [] }); },
  };
});
export type { Specialist };
