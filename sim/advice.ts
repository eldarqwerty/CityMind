import { CATALOG, type Kind } from "./catalog";
import { CONFIG, FUND_LIMITS } from "./config";
import { advance, reduce } from "./engine";
import { POLICY, unmet } from "./policies";
import { findSites } from "./sites";
import { PLEDGE, pledgeValue, progressOf, TERM } from "./term";
import { col, type CityState, type Fund, type PlanItem, type RowKey, type Tax } from "./types";

/**
 * Finds what holds the city back right now. Every item of the satisfaction formula loses some points,
 * the largest losses are the weak spots. For each of them a few possible actions are tried on a copy of the city.
 */
export const WEAK = ["employment", "healthcare", "education", "air", "traffic", "housing", "safety", "green", "infrastructure", "taxes", "energy"] as const;
export type WeakId = (typeof WEAK)[number];
type District = CityState["districts"][number];
export interface Weak {
  id: WeakId;
  /** points of satisfaction that the city loses here */
  loss: number;
  /** the district with the largest loss, weighted by residents */
  district: number;
  value: number;
}
export function weakSpots(s: CityState): Weak[] {
  const w = CONFIG.satisfaction.weights, people = s.districts.reduce((a, d) => a + d.population, 0), row = s.history.at(-1)!;
  const by = (id: WeakId, loss: (d: District) => number, value: number): Weak => {
    let total = 0, worst = 0, top = -1;
    s.districts.forEach((d, i) => {
      const x = Math.max(0, loss(d)) * d.population;
      total += x;
      if (x > top) { top = x; worst = i; }
    });
    return { id, loss: total / people, district: worst, value };
  };
  const mean = (key: "safety" | "green") => s.districts.reduce((a, d) => a + d[key] * d.population, 0) / people;
  const tax = CONFIG.satisfaction.tax * (170 * (s.taxes.income - 0.03) + 700 * (s.taxes.property - 0.009));
  return [
    // Four percent without work is a healthy labour market
    by("employment", (d) => w.employment * Math.min(100, Math.max(0, 4.2 * (96 - d.employment))), col(row, "unemployment")),
    by("healthcare", (d) => w.healthcare * (92 - d.healthcare), col(row, "healthcare")),
    by("education", (d) => w.education * (92 - d.education), col(row, "education")),
    by("air", (d) => w.air * (d.pollution - 12), col(row, "air")),
    by("traffic", (d) => w.traffic * (d.traffic - 15), col(row, "traffic")),
    by("housing", (d) => w.housing * 3.3 * (d.housing - 88), col(row, "housing")),
    by("safety", (d) => w.safety * (92 - d.safety), mean("safety")),
    by("green", (d) => w.green * (75 - d.green), mean("green")),
    by("infrastructure", (d) => w.infrastructure * (88 - d.infrastructure), col(row, "infrastructure")),
    by("taxes", () => tax, s.taxes.income * 100),
    by("energy", () => 0.14 * col(row, "shortage"), col(row, "shortage")),
  ].filter((x) => x.loss > 0.4).toSorted((a, b) => b.loss - a.loss);
}

type Idea = { kind: Exclude<Kind, "road"> } | { policy: string } | { fund: Fund } | { tax: Tax };
const IDEAS: Record<WeakId, Idea[]> = {
  employment: [{ kind: "factory" }, { kind: "warehouse" }, { kind: "shops" }, { policy: "startupGrants" }, { policy: "industrialExpansion" }],
  healthcare: [{ kind: "clinic" }, { kind: "hospital" }, { fund: "healthcare" }, { policy: "healthcareExpansion" }],
  education: [{ kind: "school" }, { fund: "education" }, { policy: "educationReform" }],
  air: [{ kind: "recycling" }, { fund: "environment" }, { policy: "lowEmissionZones" }, { policy: "greenCity" }],
  traffic: [{ kind: "transit" }, { fund: "transit" }, { policy: "smartTraffic" }, { policy: "freeTransit" }],
  housing: [{ kind: "house" }, { kind: "apartments" }, { fund: "housing" }, { policy: "affordableHousing" }],
  safety: [{ kind: "police" }, { kind: "fire" }, { policy: "publicSafety" }],
  green: [{ kind: "park" }, { policy: "reforestation" }],
  infrastructure: [{ fund: "maintenance" }, { policy: "roadModernization" }],
  taxes: [{ tax: "income" }],
  energy: [{ kind: "solar" }, { fund: "renewable" }],
};
export interface Remedy {
  command: PlanItem;
  cost: number;
  /** extra spending per month, negative when the action earns money */
  monthly: number;
  /** change of satisfaction after two years */
  gain: number;
  district?: number;
}
export const HORIZON = 24;
/** Tries the ideas on a copy and keeps those that help, the best for the money first. */
export function remedies(s: CityState, weak: Weak, limit = 2): Remedy[] {
  const rich = { ...s, cash: Math.max(s.cash, 1e4) };
  const end = (c: CityState) => col(advance(c, HORIZON, CONFIG, false).history.at(-1)!, "satisfaction");
  const base = end(rich), out: Remedy[] = [];
  for (const idea of IDEAS[weak.id]) {
    let command: PlanItem | null = null, cost = 0, monthly = 0, district: number | undefined;
    if ("kind" in idea) {
      const spec = CATALOG[idea.kind], site = findSites(s, idea.kind, 1, weak.district)[0] ?? findSites(s, idea.kind, 1)[0];
      if (site) { command = { type: "build", kind: idea.kind, x: site.x, z: site.z, rot: site.rot }; cost = spec.cost; monthly = spec.upkeep - spec.income; district = site.district; }
    } else if ("policy" in idea) {
      const p = POLICY.get(idea.policy)!;
      if (!s.policies.some((x) => x.id === p.id) && !unmet(s, p).length) { command = { type: "policy", id: p.id, on: true }; cost = p.cost; monthly = p.upkeep; }
    } else if ("fund" in idea) {
      const lim = FUND_LIMITS[idea.fund], now = s.funds[idea.fund];
      const value = Math.min(lim.max, Math.round((now * 1.2) / lim.step + 1) * lim.step);
      if (value > now) { command = { type: "fund", key: idea.fund, value }; monthly = value - now; }
    } else if (s.taxes[idea.tax] > 0.03) {
      command = { type: "tax", key: idea.tax, value: 0.03 };
      monthly = s.ledger.incomeTax * (1 - 0.03 / s.taxes[idea.tax]);
    }
    if (!command) continue;
    const r = reduce(rich, command);
    if (!r.ok) continue;
    const gain = end(r.state) - base;
    if (gain >= 0.05) out.push({ command, cost, monthly, gain, district });
  }
  const price = (r: Remedy) => r.cost + Math.max(0, r.monthly) * HORIZON + 4;
  return out.toSorted((a, b) => b.gain / price(b) - a.gain / price(a)).slice(0, limit);
}

/** Things that cannot wait. */
export type Alarm = { id: "debt" } | { id: "money"; months: number } | { id: "pledge"; pledge: string; left: number };
export function alarms(s: CityState): Alarm[] {
  const out: Alarm[] = [], h = s.history.slice(-3);
  const flow = h.reduce((a, r) => a + col(r, "revenue") - col(r, "operating"), 0) / h.length;
  if (s.cash < 0) out.push({ id: "debt" });
  else if (s.month > 2 && flow < 0 && s.cash / -flow < 18) out.push({ id: "money", months: Math.ceil(s.cash / -flow) });
  const m = s.mayor;
  if (m?.status === "office" && s.month - m.startedAt >= 12) {
    const left = m.startedAt + TERM - s.month, passed = 1 - left / TERM;
    const late = m.pledges
      .map((p) => ({ id: p.id, gap: passed - progressOf(p, pledgeValue(s, p.id)) }))
      .filter((x) => x.gap > 0.3)
      .toSorted((a, b) => b.gap * PLEDGE.get(b.id)!.votes - a.gap * PLEDGE.get(a.id)!.votes)[0];
    if (late) out.push({ id: "pledge", pledge: late.id, left });
  }
  return out;
}
export const METRIC_OF: Partial<Record<WeakId, RowKey>> = {
  employment: "unemployment", healthcare: "healthcare", education: "education", air: "air", traffic: "traffic", housing: "housing", infrastructure: "infrastructure", energy: "shortage",
};
