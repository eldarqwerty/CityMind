import type { Config } from "./config";
import type { CityState, RowKey } from "./types";
import { col } from "./types";

/** Multipliers and additions that programmes and events apply to the model. Neutral value is 0. */
export const EFFECTS = [
  "transitCapacity", "roadCapacity", "trips", "industryEmissions", "trafficEmissions", "industryJobs", "techJobs", "officeJobs", "allJobs",
  "productivity", "confidence", "housing", "affordability", "schools", "healthcare", "safety", "skill", "repair", "wear", "renewable", "energyDemand",
  "energySupply", "green", "landValue", "satisfaction", "taxRate", "migration", "fees", "noise",
] as const;
export type Effect = (typeof EFFECTS)[number];
export type Effects = Partial<Record<Effect, number>>;

export interface Policy {
  id: string;
  group: "economy" | "social" | "environment" | "infrastructure";
  /** one-off cost in $M */
  cost: number;
  /** $M a month while the programme runs */
  upkeep: number;
  /** months before the first effect */
  months: number;
  /** months until the full effect after the launch */
  ramp: number;
  effects: Effects;
  /** starts later than the main effects, expresses long-term consequences and risks */
  later?: { after: number; effects: Effects };
  requires?: { metric: RowKey; min?: number; max?: number }[];
  /** metrics worth watching, in the order of importance */
  watch: RowKey[];
}

export const POLICIES: Policy[] = [
  { id: "freeTransit", group: "infrastructure", cost: 14, upkeep: 2.6, months: 2, ramp: 8, effects: { transitCapacity: 0.28, trips: -0.05, satisfaction: 1.6, fees: -0.28 }, watch: ["traffic", "air", "cash"] },
  { id: "industrialExpansion", group: "economy", cost: 38, upkeep: 0.8, months: 8, ramp: 14, effects: { industryJobs: 0.24, industryEmissions: 0.12, energyDemand: 0.05, confidence: 0.03 }, later: { after: 24, effects: { satisfaction: -0.8 } }, watch: ["unemployment", "gdp", "air"] },
  { id: "affordableHousing", group: "social", cost: 46, upkeep: 1.4, months: 10, ramp: 14, effects: { housing: 0.06, affordability: 12, satisfaction: 1 }, watch: ["satisfaction", "population", "cash"] },
  { id: "startupGrants", group: "economy", cost: 16, upkeep: 1.2, months: 3, ramp: 16, effects: { techJobs: 0.2, officeJobs: 0.03, confidence: 0.04 }, requires: [{ metric: "skill", min: 0.9 }], watch: ["gdp", "unemployment", "cash"] },
  { id: "renewableTransition", group: "environment", cost: 62, upkeep: 1.1, months: 12, ramp: 24, effects: { renewable: 0.24, energySupply: 0.05 }, watch: ["renewable", "air", "cash"] },
  { id: "healthcareExpansion", group: "social", cost: 34, upkeep: 2.2, months: 8, ramp: 8, effects: { healthcare: 0.26 }, watch: ["healthcare", "satisfaction", "cash"] },
  { id: "universityDevelopment", group: "social", cost: 48, upkeep: 1.5, months: 14, ramp: 12, effects: { skill: 0.07, techJobs: 0.05 }, later: { after: 36, effects: { productivity: 0.025 } }, watch: ["education", "gdp", "cash"] },
  { id: "greenCity", group: "environment", cost: 22, upkeep: 0.9, months: 5, ramp: 12, effects: { green: 0.35, landValue: 0.04, satisfaction: 0.8 }, watch: ["air", "satisfaction", "cash"] },
  { id: "lowEmissionZones", group: "environment", cost: 9, upkeep: 0.4, months: 3, ramp: 6, effects: { trafficEmissions: -0.28, trips: -0.05, satisfaction: -0.7, confidence: -0.01 }, requires: [{ metric: "traffic", min: 10 }], watch: ["air", "traffic", "satisfaction"] },
  { id: "smartTraffic", group: "infrastructure", cost: 18, upkeep: 0.5, months: 6, ramp: 6, effects: { roadCapacity: 0.13, trafficEmissions: -0.05 }, watch: ["traffic", "gdp", "cash"] },
  { id: "roadModernization", group: "infrastructure", cost: 32, upkeep: 0.6, months: 9, ramp: 6, effects: { roadCapacity: 0.1, repair: 0.12 }, later: { after: 18, effects: { trips: 0.03 } }, watch: ["traffic", "infrastructure", "cash"] },
  { id: "waterUpgrade", group: "infrastructure", cost: 30, upkeep: 0.4, months: 10, ramp: 6, effects: { repair: 0.16, healthcare: 0.05, satisfaction: 0.4 }, watch: ["infrastructure", "healthcare", "cash"] },
  { id: "wasteReform", group: "environment", cost: 12, upkeep: 0.7, months: 4, ramp: 8, effects: { industryEmissions: -0.12, green: 0.08 }, watch: ["air", "satisfaction", "cash"] },
  { id: "downtownRedevelopment", group: "economy", cost: 52, upkeep: 0.7, months: 14, ramp: 18, effects: { officeJobs: 0.12, landValue: 0.09, affordability: -5, trips: 0.02 }, watch: ["gdp", "unemployment", "traffic"] },
  { id: "taxReduction", group: "economy", cost: 2, upkeep: 0, months: 1, ramp: 3, effects: { taxRate: -0.15, confidence: 0.05, satisfaction: 0.8 }, requires: [{ metric: "cash", min: 60 }], watch: ["revenue", "gdp", "cash"] },
  { id: "educationReform", group: "social", cost: 20, upkeep: 1.3, months: 6, ramp: 12, effects: { schools: 0.22, skill: 0.03 }, watch: ["education", "gdp", "cash"] },
  { id: "technologyPark", group: "economy", cost: 58, upkeep: 0.9, months: 16, ramp: 18, effects: { techJobs: 0.35, productivity: 0.012, energyDemand: 0.02 }, requires: [{ metric: "skill", min: 0.95 }], watch: ["gdp", "unemployment", "cash"] },
  { id: "publicSafety", group: "social", cost: 13, upkeep: 1.1, months: 3, ramp: 6, effects: { safety: 0.28, satisfaction: 0.5 }, watch: ["satisfaction", "cash"] },
  { id: "reforestation", group: "environment", cost: 10, upkeep: 0.3, months: 6, ramp: 40, effects: { green: 0.4 }, watch: ["air", "satisfaction", "cash"] },
  { id: "diversification", group: "economy", cost: 28, upkeep: 0.8, months: 9, ramp: 24, effects: { officeJobs: 0.05, techJobs: 0.08, industryEmissions: -0.05, productivity: 0.01 }, later: { after: 30, effects: { confidence: 0.03 } }, watch: ["gdp", "unemployment", "air"] },
];
export const POLICY = new Map(POLICIES.map((p) => [p.id, p]));

export function unmet(state: CityState, policy: Policy) {
  const row = state.history.at(-1)!;
  return (policy.requires ?? []).filter((r) => {
    const v = r.metric === "cash" ? state.cash : col(row, r.metric);
    return (r.min !== undefined && v < r.min) || (r.max !== undefined && v > r.max);
  });
}

export function policyProgress(state: CityState, p: { id: string; startedAt: number }) {
  const spec = POLICY.get(p.id)!;
  const age = state.month - p.startedAt;
  return { launched: age >= spec.months, share: Math.min(1, Math.max(0, (age - spec.months + 1) / spec.ramp)), left: Math.max(0, spec.months - age) };
}

export type FullEffects = Record<Effect, number>;
export function neutral(): FullEffects {
  return Object.fromEntries(EFFECTS.map((e) => [e, 0])) as FullEffects;
}
export function addEffects(total: FullEffects, effects: Effects, share: number) {
  for (const key in effects) total[key as Effect] += effects[key as Effect]! * share;
}
export function policyEffects(state: CityState, total: FullEffects, _cfg: Config) {
  for (const p of state.policies) {
    const spec = POLICY.get(p.id);
    if (!spec) continue;
    const { launched, share } = policyProgress(state, p);
    if (!launched) continue;
    addEffects(total, spec.effects, share);
    if (spec.later) {
      const late = state.month - p.startedAt - spec.months - spec.later.after;
      if (late > 0) addEffects(total, spec.later.effects, Math.min(1, late / 12));
    }
  }
}
