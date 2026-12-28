import { runStrategy, score, sensitivity, normalised, GOALS, type Goal, type Strategy } from "@/sim/scenario";
import type { CityState, RowKey } from "@/sim/types";

/** Long calculations run outside the interface thread. Every scenario receives its own copy of one snapshot. */
export type LabRequest = { n: number; type: "run"; source: CityState; strategies: Strategy[]; months: number } | { n: number; type: "sensitivity"; source: CityState; strategy: Strategy; months: number; key: RowKey };
export type LabResult = ReturnType<typeof run>[number];
export type Sensitivity = ReturnType<typeof sensitivity>;
export type LabResponse = { n: number; ms: number } & ({ type: "run"; results: LabResult[] } | { type: "sensitivity"; result: Sensitivity } | { type: "error" });

function run(source: CityState, strategies: Strategy[], months: number) {
  return strategies.map((s) => {
    const { state, rows, applied, pending, skipped } = runStrategy(source, s, months);
    return { id: s.id, state, rows, applied, pending, skipped, radar: normalised(state), scores: Object.fromEntries(GOALS.map((g) => [g, score(state, g)])) as Record<Goal, number> };
  });
}
self.onmessage = (e: MessageEvent<LabRequest>) => {
  const q = e.data, started = performance.now(), ms = () => Math.round(performance.now() - started);
  try {
    const answer: LabResponse = q.type === "run" ? { n: q.n, type: "run", results: run(q.source, q.strategies, q.months), ms: ms() } : { n: q.n, type: "sensitivity", result: sensitivity(q.source, q.strategy, q.months, q.key), ms: ms() };
    self.postMessage({ ...answer, ms: ms() });
  } catch { self.postMessage({ n: q.n, type: "error", ms: ms() } satisfies LabResponse); }
};
