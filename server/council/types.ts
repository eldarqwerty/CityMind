import type { Goal } from "@/sim/scenario";
import type { ErrorCode, PlanItem, RowKey } from "@/sim/types";

/** Text that switches language together with the interface. Values keep their type and are formatted by the reader. */
export type TextParam = string | number | Text | { row: RowKey; value: number; delta?: boolean } | { money: number } | { list: Text[] };
export type Text = { key: string; params?: Record<string, TextParam> } | { raw: string };

export const SPECIALISTS = ["economy", "finance", "environment", "infrastructure", "social"] as const;
export type Specialist = (typeof SPECIALISTS)[number];
export type AgentId = Specialist | "critic" | "orchestrator";
export const NODES = ["parse", "validate", "clarify", "loadState", "context", "candidates", "forecast", ...SPECIALISTS, "merge", "disagreements", "critic", "revise", "rank", "recommend", "approval", "adjust", "apply", "save"] as const;
export type NodeId = (typeof NODES)[number];

export const THEMES = ["industry", "education", "healthcare", "transport", "housing", "environment", "technology", "energy", "safety", "maintenance"] as const;
export type Theme = (typeof THEMES)[number];
export interface Intent {
  type: "improve" | "whatIf" | "where" | "compare" | "status";
  goal: Goal;
  /** indicators that must not get worse */
  protect: RowKey[];
  /** spending limit in $M */
  budget: number | null;
  kind: string | null;
  count: number;
  policy: string | null;
  themes: Theme[];
  /** forecast horizon in months */
  months: number;
  understood: boolean;
}

export interface Delta { key: RowKey; base: number; value: number; delta: number }
export interface Forecast {
  months: number;
  rows: Delta[];
  /** change of the overall score of the city, points */
  score: number;
  /** progress towards the goal, positive is better */
  gain: number;
  minCash: number;
  affordable: boolean;
  /** every third month: month, budget and goal indicator with the plan and without it */
  series: { month: number; cash: number; cashBase: number; goal: number; goalBase: number }[];
}
export interface Ghost { kind: string; x: number; z: number; w: number; d: number; rot: number; district: number }
export interface Proposal {
  id: string;
  title: Text;
  origin: "search" | "request" | "revision" | "user";
  items: PlanItem[];
  steps: Text[];
  cost: number;
  upkeep: number;
  ghosts: Ghost[];
  forecast: Forecast | null;
  revised?: Text;
}
export type Vote = "support" | "neutral" | "oppose";
export interface Assessment { proposal: string; vote: Vote; score: number; severe: boolean; facts: Text[] }
export interface ToolCall { name: string; ms: number }
export interface Report {
  agent: Specialist;
  round: number;
  inputs: { key: RowKey; value: number }[];
  assessments: Assessment[];
  summary: Text;
  risks: Text[];
  recommendation: Text;
  alternative: Text | null;
  tools: ToolCall[];
  ms: number;
  source: "local" | "ai";
}
export interface Disagreement { proposal: string; support: Specialist[]; oppose: Specialist[]; severe: boolean; about: Text }
export interface Critique {
  round: number;
  issues: { proposal: string; severity: "low" | "high"; text: Text }[];
  /** whether the main effect keeps its sign when key coefficients change by 20% */
  robust: { proposal: string; holds: boolean; low: number; high: number } | null;
  summary: Text;
  needsRevision: boolean;
  ms: number;
  source: "local" | "ai";
}
export interface Ranking { proposal: string; total: number; goal: number; overall: number; votes: number; penalty: number }
export interface FinalReport {
  /** id of the recommended proposal, null means that keeping the current plan is better */
  recommended: string | null;
  summary: Text;
  outcomes: Text[];
  financial: Text[];
  environmental: Text[];
  risks: Text[];
  recommendation: Text;
  ranking: Ranking[];
  source: "local" | "ai";
}
export type Decision = { action: "approve"; proposal: string } | { action: "reject" } | { action: "adjust"; proposal: string; skip: number[] };
export type Mode = "local" | "ai" | "fallback";

export type CouncilEvent =
  | { type: "thread"; id: string; mode: Mode }
  | { type: "node"; node: NodeId; status: "start" | "done" | "failed"; round: number; ms?: number }
  | { type: "intent"; intent: Intent }
  | { type: "proposals"; proposals: Proposal[]; round: number }
  | { type: "report"; report: Report }
  | { type: "disagreements"; list: Disagreement[]; round: number }
  | { type: "critique"; critique: Critique }
  | { type: "final"; report: FinalReport; proposals: Proposal[] }
  | { type: "answer"; text: Text; places?: { district: number; value: number }[] }
  | { type: "approval"; reason: "ready" | "changed" | ErrorCode; proposal: string | null }
  | { type: "applied"; version: number; state: unknown; proposal: string }
  | { type: "rejected" }
  | { type: "mode"; mode: Mode }
  | { type: "error"; code: string };
