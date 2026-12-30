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
  incomeTax: number; businessTax: number; propertyTax: number; other: number; trade: number; resources: number;
  services: number; upkeep: number; policies: number; administration: number; energyImport: number; interest: number;
  capital: number; emergency: number;
}
export interface PolicyState { id: string; startedAt: number }
export interface ActiveEvent { uid: string; id: string; startedAt: number; months: number; district: number; response?: string }
export interface News { month: number; key: string; tone: "good" | "bad" | "info"; params?: Record<string, string | number> }
export interface Decision { month: number; type: string; key: string; params?: Record<string, string | number>; cost: number; source: "user" | "council" }

/** A wish of a district: build one of these objects there in time. The reward is a grant and the thanks of the voters. */
export interface Request { uid: string; kind: Kind; district: number; startedAt: number; months: number; reward: number }
export const PLEDGE_IDS = ["jobs", "roads", "air", "schools", "health", "energy", "growth", "output", "reserve", "streets", "trade"] as const;
export type PledgeId = (typeof PLEDGE_IDS)[number];
export interface Pledge { id: PledgeId; from: number; target: number }
export interface TermResult {
  term: number; month: number; votes: number; won: boolean; score: number; helped: number;
  parts: { mood: number; pledges: number; requests: number; debt: number };
  /** share of votes in every district */
  districts: number[];
  pledges: (Pledge & { value: number; kept: boolean })[];
}
/** office: the clock runs until the election; elected: waits for the promises of the next term; over: the career ended; retired: free play goes on */
export interface Mayor { status: "office" | "elected" | "over" | "retired"; term: number; startedAt: number; pledges: Pledge[]; helped: number; results: TermResult[] }

export const ROW = [
  "month", "population", "gdp", "cash", "revenue", "operating", "capital", "emergency", "unemployment", "satisfaction", "air",
  "education", "healthcare", "traffic", "infrastructure", "renewable", "employed", "skill", "housing", "industry", "shortage",
] as const;
export type RowKey = (typeof ROW)[number];
/** One month of history, numbers in the order of ROW. */
export type Row = number[];
export const col = (row: Row, key: RowKey) => row[ROW.indexOf(key)];

export interface CityState {
  schema: 4;
  name: string;
  seed: number;
  /** months since January 2027 */
  month: number;
  cash: number;
  taxes: Record<Tax, number>;
  funds: Record<Fund, number>;
  policies: PolicyState[];
  /** bought plots around the city, their numbers in the order of purchase */
  land: number[];
  placed: Placed[];
  mods: Record<string, Mod>;
  districts: DistrictState[];
  macro: { skill: number; lag1: number; lag2: number; confidence: number; renewable: number; productivity: number };
  events: ActiveEvent[];
  /** null: free play without elections */
  mayor: Mayor | null;
  requests: Request[];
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
  /** buys a plot next to the city, the access road is part of the price */
  | { type: "land"; plot: number }
  /** begins a term with three promises */
  | { type: "office"; pledges: PledgeId[] }
  /** goes on without elections */
  | { type: "retire" }
  /** a package accepted from the council: everything is applied or nothing */
  | { type: "plan"; title: string; items: Exclude<Command, { type: "plan" } | { type: "advance" } | { type: "rename" } | { type: "land" } | { type: "office" } | { type: "retire" }>[] };
export type PlanItem = Extract<Command, { type: "plan" }>["items"][number];

export type ErrorCode =
  | "bounds" | "water" | "road" | "occupied" | "protected" | "noRoad" | "funds" | "range" | "unknown" | "alreadyActive" | "notActive"
  | "requirements" | "term" | "maxLevel" | "construction" | "demolished" | "roadShape" | "limit" | "notOwned" | "deposit";
export type Result = { ok: true; state: CityState } | { ok: false; error: ErrorCode };
