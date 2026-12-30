import type { Fund, Tax } from "./types";

/**
 * Every coefficient of the monthly model. These are educational assumptions chosen to give plausible directions and
 * orders of magnitude. They are not estimated from data of a real city.
 */
export const CONFIG = {
  version: 1,
  start: { cash: 180, population: 320_000, jobs: 159_000 },
  labour: { participation: 0.5, matching: 14 },
  /** output per worker in $M a year and sector weights */
  output: { perWorker: 0.066, trend: 0.0009, skill: 0.55, infrastructure: 0.18, congestion: 0.22, shortage: 0.9, sectors: { industry: 1.12, office: 1.25, tech: 1.75, commerce: 0.78, public: 0.82 } },
  confidence: { businessTax: 5.5, grants: 0.07, congestion: 0.12, shortage: 0.9, infrastructure: 0.1, speed: 0.1 },
  tax: { wageShare: 0.55, profitShare: 0.28, avoidance: 2.2, homeValue: 0.036, workplaceValue: 0.03, feesPerCapita: 12e-6, farePerTrip: 26e-6 },
  spending: { administration: 3.3, disabledUpkeep: 0.35, interest: 0.05, energyImport: 0.035 },
  services: { healthNeed: 1, schoolNeed: 1, curve: 1.45, elasticity: 0.5 },
  education: { stage1: 14, stage2: 14, skill: 30, university: 0.16 },
  transport: { trips: 0.9, transitBase: 0.16, transitMax: 0.42, walk: 0.14, exponent: 2.2, scale: 0.62, induced: 0.35, carsPerRoadCell: 92 },
  energy: { perCapita: 0.00072, reserve: 1.06, renewablePerMillion: 0.95, renewableDecay: 0.006, importShare: 0.12 },
  pollution: { industry: 0.5, traffic: 0.44, power: 0.17, facility: 0.05, green: 0.012, base: 0.05, speed: 0.22, environment: 0.2 },
  infrastructure: { wear: 0.5, congestion: 0.5, target: 72, repair: 0.62 },
  /** places to eat and to shop near home, points of satisfaction when they serve everybody */
  trade: { comfort: 2 },
  /** how far the prices of raw materials leave the normal level */
  resources: { swing: 0.32 },
  housing: { growth: 0.0022, comfortable: 0.92, maxGrowth: 1.75, subsidy: 0.16 },
  jobs: { growth: 0.0022, maxGrowth: 1.75 },
  migration: { natural: 0.00035, pull: 0.0045, neutral: 58, cap: 0.007 },
  satisfaction: {
    speed: 0.25, tax: 1.1,
    weights: { employment: 0.18, healthcare: 0.13, education: 0.12, air: 0.16, traffic: 0.12, housing: 0.11, safety: 0.07, green: 0.05, infrastructure: 0.06 },
  },
  events: { frequency: 1 },
};
export type Config = typeof CONFIG;

export const TAX_LIMITS: Record<Tax, { min: number; max: number; start: number; step: number }> = {
  income: { min: 0, max: 0.1, start: 0.03, step: 0.0025 },
  business: { min: 0, max: 0.2, start: 0.065, step: 0.005 },
  property: { min: 0, max: 0.03, start: 0.009, step: 0.0005 },
};
/** Monthly budgets in $M. `need` is the level for the starting population that keeps the service stable. */
export const FUND_LIMITS: Record<Fund, { max: number; start: number; need: number; step: number }> = {
  education: { max: 25, start: 9, need: 9.5, step: 0.5 },
  healthcare: { max: 25, start: 8, need: 8.5, step: 0.5 },
  transit: { max: 15, start: 4.5, need: 5, step: 0.5 },
  environment: { max: 12, start: 1.5, need: 4, step: 0.25 },
  maintenance: { max: 20, start: 7, need: 7.5, step: 0.5 },
  housing: { max: 12, start: 1.5, need: 4, step: 0.25 },
  renewable: { max: 12, start: 1, need: 4, step: 0.25 },
  grants: { max: 12, start: 1, need: 4, step: 0.25 },
};
