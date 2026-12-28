import { CATALOG, type Kind } from "./catalog";
import { CONFIG, FUND_LIMITS, TAX_LIMITS, type Config } from "./config";
import { advance, latest, reduce } from "./engine";
import { at, Cell, getLayout } from "./layout";
import { checkBuild } from "./placement";
import { col, type CityState, type DistrictState, type PlanItem, type RowKey } from "./types";

/** Best free sites for a type. Services look for unserved residents, housing for clean air, industry for distance. */
export interface Site { x: number; z: number; rot: number; district: number; score: number }
export function findSites(state: CityState, kind: Exclude<Kind, "road">, count = 3, only?: number): Site[] {
  const { cells, districtOf, districts } = getLayout(state.seed);
  const spec = CATALOG[kind];
  const value = (i: number): number => {
    const d = state.districts[i];
    const crowd = Math.min(1, d.population / 40_000);
    switch (kind) {
      case "hospital": case "clinic": return (100 - d.healthcare) * (0.3 + crowd);
      case "school": return (100 - d.education) * (0.3 + crowd);
      case "police": case "fire": return (100 - d.safety) * (0.3 + crowd);
      case "transit": return (100 - d.transit) * (0.3 + crowd) + d.traffic * 0.3;
      case "park": return (100 - d.green) * (0.3 + crowd) + d.pollution * 0.3;
      case "house": case "apartments": case "tower": return 100 - d.pollution + d.satisfaction * 0.4 + (d.jobs > d.population * 0.5 ? 15 : 0);
      case "factory": case "warehouse": case "powerplant": case "recycling": return 90 - Math.min(80, d.population / 900) + d.pollution * 0.4;
      case "solar": return 70 - d.landValue * 0.25;
      default: return d.landValue * 0.35 + d.transit * 0.25 + d.education * 0.1;
    }
  };
  const values = districts.map((_, i) => value(i));
  const best: Site[] = [];
  const free = { ...state, cash: Infinity };
  const order = values.map((v, i) => [v, i] as const).filter(([, i]) => only === undefined || i === only).toSorted((a, b) => b[0] - a[0]);
  for (const [v, district] of order) {
    let found = 0;
    for (const r of districts[district].rects)
      for (let z = r.z; z < r.z + r.d && found < count; z++)
        for (let x = r.x; x < r.x + r.w && found < count; x++) {
          if (cells[at(x, z)] !== Cell.Land || districtOf[at(x, z)] !== district) continue;
          for (const rot of spec.size[0] === spec.size[1] ? [0] : [0, 1]) {
            if (checkBuild(free, kind, x, z, rot).errors.length) continue;
            const near = best.some((b) => b.district === district && Math.abs(b.x - x) < 6 && Math.abs(b.z - z) < 6);
            if (near) continue;
            best.push({ x, z, rot, district, score: Math.round(v * 10) / 10 });
            found++;
            break;
          }
        }
    if (best.length >= count) break;
  }
  return best.slice(0, count);
}

/* ---------- Strategies ---------- */
export type StrategyAction = PlanItem | { type: "site"; kind: Exclude<Kind, "road">; district?: number };
export interface Strategy {
  id: string;
  /** actions run in order as soon as there is money above the reserve */
  actions: StrategyAction[];
  reserve?: number;
}
const site = (kind: Exclude<Kind, "road">, district?: number): StrategyAction => ({ type: "site", kind, district });
const policy = (id: string): StrategyAction => ({ type: "policy", id, on: true });
const fund = (key: keyof typeof FUND_LIMITS, value: number): StrategyAction => ({ type: "fund", key, value });
const tax = (key: keyof typeof TAX_LIMITS, value: number): StrategyAction => ({ type: "tax", key, value });
export const STRATEGIES: Strategy[] = [
  { id: "baseline", actions: [] },
  { id: "industrial", actions: [policy("industrialExpansion"), site("factory"), site("warehouse"), fund("grants", 2), tax("business", 0.06), policy("roadModernization"), site("factory"), policy("diversification"), site("powerplant"), site("factory")] },
  { id: "sustainable", actions: [policy("greenCity"), policy("lowEmissionZones"), fund("environment", 2.5), site("transit"), policy("reforestation"), policy("renewableTransition"), site("park"), policy("wasteReform"), policy("freeTransit"), site("solar")] },
  { id: "social", actions: [policy("educationReform"), site("school"), policy("healthcareExpansion"), site("clinic"), policy("affordableHousing"), fund("education", 11), site("hospital"), policy("publicSafety")] },
  { id: "innovation", actions: [policy("startupGrants"), policy("educationReform"), site("techpark"), policy("universityDevelopment"), policy("technologyPark"), policy("smartTraffic"), fund("maintenance", 8.5)] },
];
export const STRATEGY = new Map(STRATEGIES.map((s) => [s.id, s]));

/** Runs a copy of the city month by month. The source state is never touched. */
export function runStrategy(source: CityState, strategy: Strategy, months: number, cfg: Config = CONFIG) {
  let s = source;
  const queue = [...strategy.actions];
  const applied: { month: number; action: StrategyAction; district?: number }[] = [];
  let skipped = 0;
  const districts: { month: number; districts: DistrictState[] }[] = [];
  const attempt = () => {
    while (queue.length) {
      const action = queue[0];
      let item: PlanItem;
      if (action.type === "site") {
        if (s.cash < CATALOG[action.kind].cost + (strategy.reserve ?? 25)) return;
        const found = findSites(s, action.kind, 1, action.district)[0];
        if (!found) { queue.shift(); skipped++; continue; }
        item = { type: "build", kind: action.kind, x: found.x, z: found.z, rot: found.rot };
      } else item = action;
      const r = reduce(s, item, cfg);
      if (!r.ok) {
        if (r.error === "funds" || r.error === "requirements") return;
        queue.shift(); skipped++;
        continue;
      }
      if (r.state.cash < (strategy.reserve ?? 25) && r.state.cash < s.cash) return;
      s = r.state;
      applied.push({ month: s.month, action, district: item.type === "build" ? getLayout(s.seed).districtOf[at(item.x, item.z)] : undefined });
      queue.shift();
    }
  };
  for (let i = 0; i < months; i++) {
    attempt();
    s = advance(s, 1, cfg);
    if ((i + 1) % 12 === 0) districts.push({ month: s.month, districts: s.districts });
  }
  return { state: s, rows: s.history.slice(-(months + 1)), applied, pending: queue.length, skipped, districts };
}

/* ---------- Scoring ---------- */
export const GOALS = ["balanced", "employment", "air", "traffic", "education", "healthcare", "finance", "housing", "growth", "infrastructure"] as const;
export type Goal = (typeof GOALS)[number];
/** Normalised indicators, 0..1, higher is better. */
export function normalised(s: CityState) {
  const r = latest(s), v = (k: RowKey) => col(r, k);
  const c = (x: number) => Math.min(1, Math.max(0, x));
  return {
    economy: c((v("gdp") / v("population")) * 1000 / 55), employment: c(1 - v("unemployment") / 18), air: c(v("air") / 100), traffic: c(1 - v("traffic") / 100),
    education: c(v("education") / 100), healthcare: c(v("healthcare") / 100), satisfaction: c((v("satisfaction") - 25) / 60), finance: c(0.5 + s.cash / 1400),
    infrastructure: c(v("infrastructure") / 100), housing: c((100 - v("housing")) / 18),
  };
}
const EVEN: Record<keyof ReturnType<typeof normalised>, number> = {
  economy: 0.13, employment: 0.13, air: 0.12, traffic: 0.09, education: 0.1, healthcare: 0.1, satisfaction: 0.14, finance: 0.1, infrastructure: 0.06, housing: 0.03,
};
const FOCUS: Partial<Record<Goal, keyof typeof EVEN>> = {
  employment: "employment", air: "air", traffic: "traffic", education: "education", healthcare: "healthcare", finance: "finance", housing: "housing", growth: "economy", infrastructure: "infrastructure",
};
export function score(s: CityState, goal: Goal = "balanced") {
  const n = normalised(s), focus = FOCUS[goal];
  const even = Object.entries(EVEN).reduce((a, [k, w]) => a + n[k as keyof typeof n] * w, 0);
  return Math.round(1000 * (focus ? 0.45 * even + 0.55 * n[focus] : even)) / 10;
}

/** Indicators where a smaller value is better. */
export const LOWER: ReadonlySet<RowKey> = new Set<RowKey>(["unemployment", "traffic", "housing", "operating", "capital", "emergency", "shortage"]);
/** The indicator that measures each goal directly. */
export const GOAL_ROW: Record<Goal, RowKey> = {
  balanced: "satisfaction", employment: "unemployment", air: "air", traffic: "traffic", education: "education", healthcare: "healthcare", finance: "cash", housing: "housing", growth: "gdp", infrastructure: "infrastructure",
};

/* ---------- Sensitivity ---------- */
export const PARAMETERS = [
  ["output", "perWorker"], ["output", "congestion"], ["output", "skill"], ["confidence", "businessTax"], ["transport", "carsPerRoadCell"],
  ["transport", "transitMax"], ["pollution", "industry"], ["pollution", "traffic"], ["infrastructure", "wear"], ["migration", "pull"], ["services", "elasticity"], ["events", "frequency"],
] as const;
export const parameterId = (p: (typeof PARAMETERS)[number]) => p.join(".");
export function withParameter(p: (typeof PARAMETERS)[number], factor: number): Config {
  const cfg = structuredClone(CONFIG) as unknown as Record<string, Record<string, number>>;
  cfg[p[0]][p[1]] *= factor;
  return cfg as unknown as Config;
}
/** Changes one coefficient at a time and reports how the final metric reacts, strongest first. */
export function sensitivity(source: CityState, strategy: Strategy, months: number, key: RowKey, spread = 0.2) {
  const read = (cfg: Config) => col(latest(runStrategy(source, strategy, months, cfg).state), key);
  const base = read(CONFIG);
  return {
    base,
    rows: PARAMETERS.map((p) => ({ id: parameterId(p), low: read(withParameter(p, 1 - spread)), high: read(withParameter(p, 1 + spread)) }))
      .toSorted((a, b) => Math.abs(b.high - b.low) - Math.abs(a.high - a.low)),
  };
}
