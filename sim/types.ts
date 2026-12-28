import type { Kind } from "./catalog";

export const TAXES = ["income", "business", "property"] as const;
export type Tax = (typeof TAXES)[number];
export const FUNDS = ["education", "healthcare", "transit", "environment", "maintenance", "housing", "renewable", "grants"] as const;
export type Fund = (typeof FUNDS)[number];

/** An object built by the player. Generated buildings are derived from the seed and never stored. */
export interface Placed {
  id: string; kind: Kind; x: number; z: number; w: number; d: number; rot: number;
  district: number; startedAt: number; height: number; variant: number; seed: number;
}
export interface Mod { level?: number; disabled?: boolean; demolished?: boolean; upgradingSince?: number }

/** Twelve characteristics of a district plus two technical growth factors. */
export interface DistrictState {
  population: number; income: number; employment: number; housing: number; pollution: number; traffic: number;
  landValue: number; education: number; healthcare: number; energy: number; satisfaction: number; infrastructure: number;
  noise: number; transit: number; safety: number; green: number; jobs: number;
  growthHousing: number; growthJobs: number;
}
export interface Ledger {
  incomeTax: number; businessTax: number; propertyTax: number; other: number;
  services: number; upkeep: number; policies: number; administration: number; energyImport: number; interest: number;
  capital: number; emergency: number;
}
export interface PolicyState { id: string; startedAt: number }
export interface ActiveEvent { uid: string; id: string; startedAt: number; months: number; district: number; response?: string }
export interface News { month: number; key: string; tone: "good" | "bad" | "info"; params?: Record<string, string | number> }
export interface Decision { month: number; type: string; key: string; params?: Record<string, string | number>; cost: number; source: "user" | "council" }

export const ROW = [
  "month", "population", "gdp", "cash", "revenue", "operating", "capital", "emergency", "unemployment", "satisfaction", "air",
  "education", "healthcare", "traffic", "infrastructure", "renewable", "employed", "skill", "housing", "industry", "shortage",
] as const;
export type RowKey = (typeof ROW)[number];
/** One month of history, numbers in the order of ROW. */
export type Row = number[];
export const col = (row: Row, key: RowKey) => row[ROW.indexOf(key)];

export interface CityState {
  schema: 2;
  name: string;
  seed: number;
  /** months since January 2027 */
  month: number;
  cash: number;
  taxes: Record<Tax, number>;
  funds: Record<Fund, number>;
  policies: PolicyState[];
  placed: Placed[];
  mods: Record<string, Mod>;
  districts: DistrictState[];
  macro: { skill: number; lag1: number; lag2: number; confidence: number; renewable: number; productivity: number };
  events: ActiveEvent[];
  news: News[];
  decisions: Decision[];
  /** capital and emergency spending since the last closed month, already taken from cash */
  open: { capital: number; emergency: number };
  ledger: Ledger;
  history: Row[];
  nextId: number;
}

export type Command =
  | { type: "advance"; months: number }
  | { type: "tax"; key: Tax; value: number }
  | { type: "fund"; key: Fund; value: number }
  | { type: "policy"; id: string; on: boolean }
  | { type: "build"; kind: Exclude<Kind, "road">; x: number; z: number; rot: number }
  | { type: "road"; x: number; z: number; w: number; d: number }
  | { type: "upgrade"; id: string }
  | { type: "power"; id: string; on: boolean }
  | { type: "demolish"; id: string }
  | { type: "respond"; uid: string; option: string }
  | { type: "rename"; name: string }
  /** a package accepted from the council: everything is applied or nothing */
  | { type: "plan"; title: string; items: Exclude<Command, { type: "plan" } | { type: "advance" } | { type: "rename" }>[] };
export type PlanItem = Extract<Command, { type: "plan" }>["items"][number];

export type ErrorCode =
  | "bounds" | "water" | "road" | "occupied" | "protected" | "noRoad" | "funds" | "range" | "unknown" | "alreadyActive" | "notActive"
  | "requirements" | "maxLevel" | "construction" | "demolished" | "roadShape" | "limit";
export type Result = { ok: true; state: CityState } | { ok: false; error: ErrorCode };
