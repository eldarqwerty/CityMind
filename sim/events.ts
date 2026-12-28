import type { Config } from "./config";
import { hash01 } from "./rng";
import { addEffects, type Effects, type FullEffects } from "./policies";
import { col, type CityState, type Row } from "./types";

export interface EventOption { id: string; cost: number; /** share of negative effects that remains */ relief: number; effects?: Effects }
export interface EventSpec {
  id: string;
  tone: "good" | "bad";
  /** probability per month at the given state, 0 when the conditions are not met */
  chance: (row: Row, state: CityState) => number;
  months: [number, number];
  effects: Effects;
  /** immediate emergency spending in $M */
  emergency: number;
  options: EventOption[];
}
const over = (v: number, from: number, to: number) => Math.min(1, Math.max(0, (v - from) / (to - from)));

export const EVENTS: EventSpec[] = [
  { id: "recession", tone: "bad", chance: (r) => (col(r, "month") < 12 ? 0 : 0.006), months: [10, 18], effects: { confidence: -0.09, officeJobs: -0.06, allJobs: -0.03 }, emergency: 0, options: [{ id: "stimulus", cost: 28, relief: 0.45 }, { id: "retraining", cost: 12, relief: 0.75, effects: { skill: 0.01 } }] },
  { id: "industrialAccident", tone: "bad", chance: (r) => 0.004 + 0.01 * over(60 - col(r, "infrastructure"), 0, 30), months: [3, 6], effects: { industryJobs: -0.08, industryEmissions: 0.35, satisfaction: -2 }, emergency: 6, options: [{ id: "cleanup", cost: 14, relief: 0.35 }, { id: "inspection", cost: 5, relief: 0.7, effects: { repair: 0.05 } }] },
  { id: "flood", tone: "bad", chance: (r) => (((col(r, "month") % 12) + 12) % 12 > 1 && col(r, "month") % 12 < 5 ? 0.012 : 0), months: [2, 4], effects: { roadCapacity: -0.14, wear: 0.9, satisfaction: -1.5 }, emergency: 9, options: [{ id: "barriers", cost: 16, relief: 0.3 }, { id: "relief", cost: 7, relief: 0.65 }] },
  { id: "heatwave", tone: "bad", chance: (r) => (col(r, "month") % 12 >= 5 && col(r, "month") % 12 <= 7 ? 0.03 : 0), months: [1, 3], effects: { energyDemand: 0.14, healthcare: -0.12, satisfaction: -1 }, emergency: 1.5, options: [{ id: "coolingCentres", cost: 4, relief: 0.4 }, { id: "greenShade", cost: 8, relief: 0.6, effects: { green: 0.05 } }] },
  { id: "migrationWave", tone: "good", chance: (r) => 0.008 * over(col(r, "satisfaction"), 52, 66), months: [5, 9], effects: { migration: 0.0035, affordability: -5 }, emergency: 0, options: [{ id: "integration", cost: 6, relief: 0.6, effects: { satisfaction: 0.6 } }, { id: "temporaryHousing", cost: 12, relief: 0.4, effects: { housing: 0.012 } }] },
  { id: "techInvestment", tone: "good", chance: (r) => 0.012 * over(col(r, "skill"), 0.95, 1.2), months: [12, 24], effects: { techJobs: 0.12, confidence: 0.03 }, emergency: 0, options: [{ id: "coInvest", cost: 18, relief: 1, effects: { techJobs: 0.1 } }] },
  { id: "energyShortage", tone: "bad", chance: (r) => 0.002 + 0.2 * over(col(r, "shortage"), 0, 6), months: [2, 5], effects: { energySupply: -0.13, confidence: -0.03 }, emergency: 2, options: [{ id: "importPower", cost: 9, relief: 0.35 }, { id: "saving", cost: 3, relief: 0.7, effects: { energyDemand: -0.05 } }] },
  { id: "housingCrisis", tone: "bad", chance: (r) => 0.09 * over(col(r, "housing"), 95, 100), months: [6, 12], effects: { affordability: -14, satisfaction: -1.5 }, emergency: 0, options: [{ id: "rentSupport", cost: 14, relief: 0.4 }, { id: "fastPermits", cost: 3, relief: 0.75, effects: { housing: 0.012 } }] },
  { id: "trafficCrisis", tone: "bad", chance: (r) => 0.07 * over(col(r, "traffic"), 48, 75), months: [3, 7], effects: { roadCapacity: -0.1, satisfaction: -1.6, noise: 6 }, emergency: 1, options: [{ id: "busLanes", cost: 7, relief: 0.45, effects: { transitCapacity: 0.06 } }, { id: "remoteWork", cost: 2, relief: 0.7, effects: { trips: -0.03 } }] },
  { id: "infrastructureFailure", tone: "bad", chance: (r) => 0.002 + 0.06 * over(64 - col(r, "infrastructure"), 0, 30), months: [2, 5], effects: { wear: 1.2, roadCapacity: -0.08, healthcare: -0.05 }, emergency: 7, options: [{ id: "emergencyRepair", cost: 13, relief: 0.25 }, { id: "patching", cost: 5, relief: 0.65 }] },
  { id: "tourismBoom", tone: "good", chance: (r) => 0.012 * over(col(r, "air"), 62, 82) * over(col(r, "satisfaction"), 50, 65), months: [4, 9], effects: { fees: 0.6, trips: 0.04, allJobs: 0.012 }, emergency: 0, options: [{ id: "festival", cost: 5, relief: 1, effects: { fees: 0.35, satisfaction: 0.8 } }] },
  { id: "employmentCrisis", tone: "bad", chance: (r) => 0.09 * over(col(r, "unemployment"), 9, 18), months: [5, 10], effects: { satisfaction: -2.2, confidence: -0.03, safety: -0.08 }, emergency: 1, options: [{ id: "publicWorks", cost: 15, relief: 0.4, effects: { allJobs: 0.02, repair: 0.05 } }, { id: "retraining", cost: 8, relief: 0.65, effects: { skill: 0.01 } }] },
];
export const EVENT = new Map(EVENTS.map((e) => [e.id, e]));

/**
 * The random draw depends only on the seed, the month and the event. Scenarios that share a seed therefore meet the
 * same external luck, whatever order they are computed in.
 */
export function rollEvents(state: CityState, row: Row, cfg: Config) {
  const started: { spec: EventSpec; months: number; district: number }[] = [];
  EVENTS.forEach((spec, i) => {
    if (state.events.some((e) => e.id === spec.id)) return;
    if (hash01(state.seed, state.month, i, 101) >= spec.chance(row, state) * cfg.events.frequency) return;
    const [a, b] = spec.months;
    started.push({
      spec, months: a + Math.floor(hash01(state.seed, state.month, i, 102) * (b - a + 1)),
      district: spec.id === "industrialAccident" ? 8 : Math.floor(hash01(state.seed, state.month, i, 103) * state.districts.length),
    });
  });
  return started.slice(0, 2);
}

export function eventEffects(state: CityState, total: FullEffects) {
  for (const e of state.events) {
    const spec = EVENT.get(e.id);
    if (!spec) continue;
    const option = spec.options.find((o) => o.id === e.response);
    for (const key in spec.effects) {
      const k = key as keyof Effects;
      total[k] += spec.effects[k]! * (option && spec.tone === "bad" ? option.relief : 1);
    }
    if (option?.effects) addEffects(total, option.effects, 1);
  }
}
