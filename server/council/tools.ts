import { z } from "zod";
import { CATALOG, type Kind } from "@/sim/catalog";
import { CONFIG, FUND_LIMITS, type Config } from "@/sim/config";
import { advance, latest, reduce } from "@/sim/engine";
import { DISTRICT_IDS } from "@/sim/layout";
import { POLICY } from "@/sim/policies";
import { findSites, GOAL_ROW, LOWER, score, type Goal } from "@/sim/scenario";
import { col, ROW, type CityState, type DistrictState, type PlanItem, type RowKey } from "@/sim/types";
import type { Forecast, Proposal, Specialist, ToolCall } from "./types";

const WATCHED: RowKey[] = ["population", "gdp", "cash", "unemployment", "satisfaction", "air", "education", "healthcare", "traffic", "infrastructure", "renewable", "housing", "shortage"];
const CREDIT = 1e5;
const round = (v: number, d = 100) => Math.round(v * d) / d;

/** Everything that council members may read. Members never receive cookies, the owner or the storage. */
export class Workbench {
  private bases = new Map<string, { path: CityState; min: number }>();
  private forecasts = new Map<string, Forecast | null>();
  proposals: Proposal[] = [];
  constructor(readonly city: CityState) {}

  private base(months: number, cfg: Config) {
    const key = months + JSON.stringify(cfg);
    let r = this.bases.get(key);
    if (!r) this.bases.set(key, (r = { path: advance(this.city, months, cfg, false), min: 0 }));
    return r.path;
  }
  /** Runs two copies of the city, with the plan and without it. The original city does not change. */
  forecast(items: PlanItem[], months: number, goal: Goal, cfg: Config = CONFIG): Forecast | null {
    const key = JSON.stringify([items, months, goal, cfg === CONFIG ? 0 : cfg]);
    const known = this.forecasts.get(key);
    if (known !== undefined) return known;
    const direct = items.length ? reduce(this.city, { type: "plan", title: "", items }, cfg) : { ok: true as const, state: this.city };
    const affordable = direct.ok;
    // Plans above the budget are still calculated, but marked and never applied
    const started = affordable ? direct : reduce({ ...this.city, cash: this.city.cash + CREDIT }, { type: "plan", title: "", items }, cfg);
    let value: Forecast | null = null;
    if (started.ok) {
      const shift = affordable ? 0 : CREDIT, end = advance(started.state, months, cfg, false), base = this.base(months, cfg);
      const a = latest(end), b = latest(base), row = GOAL_ROW[goal];
      const path = end.history.slice(-months), ref = base.history.slice(-months), cash = path.map((r) => col(r, "cash") - shift);
      const rows = WATCHED.map((k) => { const v = col(a, k) - (k === "cash" ? shift : 0); return { key: k, base: round(col(b, k)), value: round(v), delta: round(v - col(b, k), 1000) }; });
      const change = rows.find((r) => r.key === row)!.delta, overall = score({ ...end, cash: end.cash - shift }, "balanced") - score(base, "balanced");
      value = {
        months, rows, score: round(overall), gain: goal === "balanced" ? round(overall) : LOWER.has(row) ? -change : change, minCash: round(Math.min(started.state.cash - shift, ...cash)), affordable,
        series: path.flatMap((r, i) => ((i + 1) % 3 ? [] : [{ month: r[0], cash: round(cash[i]), cashBase: round(col(ref[i], "cash")), goal: round(col(r, row)), goalBase: round(col(ref[i], row)) }])),
      };
    }
    this.forecasts.set(key, value);
    return value;
  }
}

const proposal = z.object({ proposal: z.string().max(20) });
const byId = (w: Workbench, id: string) => { const p = w.proposals.find((x) => x.id === id); if (!p) throw new Error("Unknown proposal"); return p; };
const rowsOf = (w: Workbench, id: string, keys: RowKey[]) => byId(w, id).forecast?.rows.filter((r) => keys.includes(r.key)) ?? [];

interface Tool<A extends z.ZodType, R> { about: string; args: A; run: (w: Workbench, args: z.infer<A>) => R }
const tool = <A extends z.ZodType, R>(t: Tool<A, R>) => t;
/** The nine instruments of the council. Every one is a pure calculation over a copy of the city. */
export const TOOLS = {
  getCityMetrics: tool({ about: "Latest city-wide indicators", args: z.object({ keys: z.array(z.enum(ROW)).min(1).max(12) }), run: (w, a) => Object.fromEntries(a.keys.map((k) => [k, round(k === "cash" ? w.city.cash : col(latest(w.city), k))])) }),
  getDistrictMetrics: tool({
    about: "One indicator for every district, worst first", args: z.object({ key: z.enum(["population", "employment", "pollution", "traffic", "education", "healthcare", "satisfaction", "infrastructure", "transit", "safety", "green", "landValue", "energy", "jobs"]) }),
    run: (w, a) => { const bad = ["pollution", "traffic"].includes(a.key) ? -1 : 1; return w.city.districts.map((d, i) => ({ district: DISTRICT_IDS[i], index: i, value: round(d[a.key as keyof DistrictState], 10) })).toSorted((x, y) => bad * (x.value - y.value)); },
  }),
  calculateProjectCost: tool({ about: "One-off cost and monthly upkeep of a proposal", args: proposal, run: (w, a) => { const p = byId(w, a.proposal); return { cost: p.cost, upkeep: p.upkeep, cashNow: round(w.city.cash) }; } }),
  compareScenarios: tool({ about: "All indicators with the proposal and without it at the horizon", args: proposal, run: (w, a) => rowsOf(w, a.proposal, WATCHED) }),
  forecastBudget: tool({ about: "Budget path of a proposal", args: proposal, run: (w, a) => { const f = byId(w, a.proposal).forecast; return f && { minCash: f.minCash, affordable: f.affordable, end: f.rows.find((r) => r.key === "cash") }; } }),
  forecastEmployment: tool({ about: "Unemployment and GDP with the proposal and without it", args: proposal, run: (w, a) => rowsOf(w, a.proposal, ["unemployment", "gdp", "population"]) }),
  calculateEnvironmentalImpact: tool({ about: "Air, clean energy and direct emissions of new objects", args: proposal, run: (w, a) => ({ rows: rowsOf(w, a.proposal, ["air", "renewable"]), directPollution: byId(w, a.proposal).items.reduce((s, i) => s + (i.type === "build" ? CATALOG[i.kind].pollution : 0), 0) }) }),
  getDecisionHistory: tool({ about: "Recent decisions of the city", args: z.object({ limit: z.int().min(1).max(20) }), run: (w, a) => w.city.decisions.slice(0, a.limit).map(({ month, type, key, cost }) => ({ month, type, key, cost })) }),
  findSuitableLocations: tool({ about: "Best free sites for an object type", args: z.object({ kind: z.string(), count: z.int().min(1).max(5) }), run: (w, a) => { if (!(a.kind in CATALOG) || a.kind === "road") throw new Error("Unknown type"); return findSites(w.city, a.kind as Exclude<Kind, "road">, a.count).map((s) => ({ ...s, district: DISTRICT_IDS[s.district] })); } }),
};
export type ToolName = keyof typeof TOOLS;
/** Each member works only with the instruments of its own field. */
export const ALLOWED: Record<Specialist, ToolName[]> = {
  economy: ["getCityMetrics", "forecastEmployment", "compareScenarios"], finance: ["getCityMetrics", "calculateProjectCost", "forecastBudget", "getDecisionHistory"],
  environment: ["getCityMetrics", "getDistrictMetrics", "calculateEnvironmentalImpact"], infrastructure: ["getCityMetrics", "getDistrictMetrics", "compareScenarios", "findSuitableLocations"], social: ["getCityMetrics", "getDistrictMetrics", "compareScenarios"],
};
export function toolbox(w: Workbench, agent: Specialist) {
  const calls: ToolCall[] = [];
  return {
    calls,
    use<N extends ToolName>(name: N, args: z.input<(typeof TOOLS)[N]["args"]>) {
      if (!ALLOWED[agent].includes(name)) throw new Error("Tool is not allowed");
      const t = performance.now(), spec = TOOLS[name] as Tool<z.ZodType, unknown>;
      const value = spec.run(w, spec.args.parse(args)) as ReturnType<(typeof TOOLS)[N]["run"]>;
      calls.push({ name, ms: round(performance.now() - t, 10) });
      return value;
    },
  };
}

/** One-off price and monthly upkeep of a list of actions. */
export function price(items: PlanItem[], city: CityState) {
  let cost = 0, upkeep = 0;
  for (const i of items) {
    if (i.type === "build") { cost += CATALOG[i.kind].cost; upkeep += CATALOG[i.kind].upkeep; }
    else if (i.type === "policy" && i.on) { const p = POLICY.get(i.id)!; cost += p.cost; upkeep += p.upkeep; }
    else if (i.type === "fund") upkeep += i.value - city.funds[i.key];
  }
  return { cost: round(cost), upkeep: round(upkeep) };
}
export { FUND_LIMITS };
