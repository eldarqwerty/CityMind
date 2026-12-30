import { z } from "zod";
import { BUILDABLE, CATALOG, KINDS, MAX_LEVEL, type Kind } from "./catalog";
import { FUND_LIMITS, TAX_LIMITS } from "./config";
import { createCity, MAX_ADVANCE, MAX_PLACED } from "./engine";
import { EVENT } from "./events";
import { cellKey, depositFits, groundAt, MARGIN, plotsOf } from "./land";
import { Cell, D, DISTRICT_IDS, getLayout, W } from "./layout";
import { footprint } from "./placement";
import { POLICY } from "./policies";
import { TERMS } from "./term";
import { FUNDS, PLEDGE_IDS, ROW, TAXES, type CityState, type Command } from "./types";

const id = z.string().regex(/^[a-z0-9-]{1,32}$/);
const cellX = z.int().min(-MARGIN).max(W + MARGIN - 1), cellZ = z.int().min(-MARGIN).max(D + MARGIN - 1);
const buildable = z.enum(BUILDABLE as [Exclude<Kind, "road">, ...Exclude<Kind, "road">[]]);
const item = z.discriminatedUnion("type", [
  z.strictObject({ type: z.literal("tax"), key: z.enum(TAXES), value: z.number().min(0).max(1) }),
  z.strictObject({ type: z.literal("fund"), key: z.enum(FUNDS), value: z.number().min(0).max(100) }),
  z.strictObject({ type: z.literal("policy"), id: z.string().max(40), on: z.boolean() }),
  z.strictObject({ type: z.literal("build"), kind: buildable, x: cellX, z: cellZ, rot: z.int().min(0).max(3) }),
  z.strictObject({ type: z.literal("road"), x: cellX, z: cellZ, w: z.int().min(1).max(24), d: z.int().min(1).max(24) }),
  z.strictObject({ type: z.literal("upgrade"), id }),
  z.strictObject({ type: z.literal("power"), id, on: z.boolean() }),
  z.strictObject({ type: z.literal("demolish"), id }),
  z.strictObject({ type: z.literal("respond"), uid: z.string().max(60), option: z.string().max(40) }),
]);
export const planItemSchema = item;
export const commandSchema: z.ZodType<Command> = z.union([
  item,
  z.strictObject({ type: z.literal("advance"), months: z.int().min(1).max(MAX_ADVANCE) }),
  z.strictObject({ type: z.literal("rename"), name: z.string().trim().min(1).max(40) }),
  z.strictObject({ type: z.literal("land"), plot: z.int().min(0).max(20) }),
  z.strictObject({ type: z.literal("office"), pledges: z.array(z.enum(PLEDGE_IDS)).length(3) }),
  z.strictObject({ type: z.literal("retire") }),
  z.strictObject({ type: z.literal("plan"), title: z.string().max(120), items: z.array(item).min(1).max(12) }),
]);
export const seedSchema = z.int().min(0).max(999_999);

const n = z.number(); // zod 4 rejects NaN and Infinity
const scalar = z.union([z.string().max(80), n]);
const record = <K extends string>(keys: readonly K[], value: z.ZodNumber) => z.strictObject(Object.fromEntries(keys.map((k) => [k, value])) as Record<K, z.ZodNumber>);
const percent = n.min(0).max(100);
const pledge = { id: z.enum(PLEDGE_IDS), from: n.min(-1e7).max(1e8), target: n.min(-1e7).max(1e8) };
const mayorSchema = z.strictObject({
  status: z.enum(["office", "elected", "over", "retired"]), term: z.int().min(1).max(TERMS), startedAt: z.int().min(0), pledges: z.array(z.strictObject(pledge)).max(3), helped: z.int().min(0).max(100),
  results: z.array(z.strictObject({
    term: z.int().min(1).max(TERMS), month: z.int().min(0), votes: percent, won: z.boolean(), score: z.int().min(0).max(100_000), helped: z.int().min(0).max(100),
    parts: record(["mood", "pledges", "requests", "debt"] as const, n.min(-200).max(200)), districts: z.array(percent).length(DISTRICT_IDS.length), pledges: z.array(z.strictObject({ ...pledge, value: n, kept: z.boolean() })).max(3),
  })).max(TERMS),
});
const stateSchema = z.strictObject({
  schema: z.literal(4), name: z.string().min(1).max(40), seed: seedSchema, month: z.int().min(0).max(12_000), cash: n.min(-1e7).max(1e7),
  taxes: record(TAXES, n.min(0).max(1)), funds: record(FUNDS, n.min(0).max(100)),
  policies: z.array(z.strictObject({ id: z.string(), startedAt: z.int().min(0) })).max(POLICY.size),
  land: z.array(z.int().min(0).max(20)).max(20),
  placed: z.array(z.strictObject({
    id: z.string().regex(/^u\d{1,6}$/), kind: z.enum(KINDS), x: cellX, z: cellZ, w: z.int().min(1).max(24), d: z.int().min(1).max(24), rot: z.int().min(0).max(3),
    district: z.int().min(0).max(DISTRICT_IDS.length - 1), startedAt: z.int().min(0), height: n.min(0).max(20), variant: z.int().min(0).max(3), seed: z.int().min(0).max(9999),
  })).max(MAX_PLACED),
  mods: z.record(id, z.strictObject({ level: z.int().min(1).max(MAX_LEVEL).optional(), disabled: z.boolean().optional(), demolished: z.boolean().optional(), upgradingSince: z.int().min(0).optional() })),
  districts: z.array(z.strictObject({
    population: n.min(0).max(1e7), income: n.min(0).max(1e5), employment: percent, housing: n.min(0).max(1e5), pollution: percent, traffic: percent, landValue: n.min(0).max(1e4), education: percent,
    healthcare: percent, energy: n.min(0).max(1e6), satisfaction: percent, infrastructure: percent, noise: percent, transit: percent, safety: percent, green: percent, jobs: n.min(0).max(1e7),
    growthHousing: n.min(0.1).max(5), growthJobs: n.min(0.1).max(5),
  })).length(DISTRICT_IDS.length),
  macro: z.strictObject({ skill: n.min(0).max(5), lag1: n.min(0).max(5), lag2: n.min(0).max(5), confidence: n.min(0).max(5), renewable: n.min(0).max(1e6), productivity: n.min(0.1).max(1e3) }),
  events: z.array(z.strictObject({ uid: z.string().max(60), id: z.string(), startedAt: z.int().min(0), months: z.int().min(1).max(60), district: z.int().min(0).max(9), response: z.string().max(40).optional() })).max(12),
  mayor: mayorSchema.nullable(),
  requests: z.array(z.strictObject({ uid: z.string().max(60), kind: buildable, district: z.int().min(0).max(DISTRICT_IDS.length - 1), startedAt: z.int().min(0), months: z.int().min(1).max(60), reward: n.min(0).max(100) })).max(4),
  news: z.array(z.strictObject({ month: z.int(), key: z.string().max(60), tone: z.enum(["good", "bad", "info"]), params: z.record(z.string().max(30), scalar).optional() })).max(60),
  decisions: z.array(z.strictObject({ month: z.int(), type: z.string().max(20), key: z.string().max(40), params: z.record(z.string().max(30), scalar).optional(), cost: n, source: z.enum(["user", "council"]) })).max(120),
  open: z.strictObject({ capital: n, emergency: n }),
  ledger: record(["incomeTax", "businessTax", "propertyTax", "other", "trade", "resources", "services", "upkeep", "policies", "administration", "energyImport", "interest", "capital", "emergency"] as const, n),
  history: z.array(z.array(n).length(ROW.length)).min(1).max(361), nextId: z.int().min(1).max(999_999),
});

/** Checks shape, ranges and the map itself. Throws on anything that the engine could not have produced. */
export function parseState(input: unknown): CityState {
  const s = stateSchema.parse(migrate(input)) as CityState;
  const bad = (message: string) => { throw new z.ZodError([{ code: "custom", message, path: [], input: null } as never]); };
  for (const k of TAXES) if (s.taxes[k] > TAX_LIMITS[k].max) bad("tax");
  for (const k of FUNDS) if (s.funds[k] > FUND_LIMITS[k].max) bad("fund");
  if (new Set(s.policies.map((p) => p.id)).size !== s.policies.length || s.policies.some((p) => !POLICY.has(p.id) || p.startedAt > s.month)) bad("policy");
  if (s.events.some((e) => !EVENT.has(e.id))) bad("event");
  if (new Set(s.land).size !== s.land.length || s.land.some((i) => !plotsOf(s.seed)[i])) bad("land");
  const { buildings } = getLayout(s.seed);
  const known = new Map<string, Kind>(buildings.map((b) => [b.id, b.kind]));
  const taken = new Set<number>();
  const mark = (b: { id: string; x: number; z: number; w: number; d: number }) => {
    for (let z = b.z; z < b.z + b.d; z++) for (let x = b.x; x < b.x + b.w; x++) {
      if (groundAt(s, x, z) !== Cell.Land || taken.has(cellKey(x, z))) bad("overlap");
      taken.add(cellKey(x, z));
    }
  };
  for (const b of buildings) if (!s.mods[b.id]?.demolished) mark(b);
  for (const b of s.placed) {
    if (known.has(b.id) || Number(b.id.slice(1)) >= s.nextId || b.startedAt > s.month) bad("id");
    known.set(b.id, b.kind);
    if (b.kind === "road" ? Math.min(b.w, b.d) !== 1 : footprint(b.kind, b.rot).w !== b.w || footprint(b.kind, b.rot).d !== b.d || !CATALOG[b.kind]) bad("size");
    if (!depositFits(s, b.kind, b)) bad("deposit");
    if (!s.mods[b.id]?.demolished) mark(b);
  }
  if (Object.keys(s.mods).some((k) => !known.has(k))) bad("mod");
  return s;
}

/**
 * Upgrades saves of earlier formats. The first generation stored daily numbers and five project indexes.
 * Its projects have direct counterparts in the new catalogue, so the choice is carried over as finished programmes.
 */
export const LEGACY_PROJECTS = ["affordableHousing", "freeTransit", "greenCity", "renewableTransition", "healthcareExpansion"] as const;
export function migrate(input: unknown): unknown {
  if (!input || typeof input !== "object") return input;
  const v = input as Record<string, unknown>;
  if (v.schema === undefined && Array.isArray(v.chosen) && typeof v.day === "number") {
    const s = createCity();
    const ids = [...new Set(v.chosen as number[])].filter((i) => Number.isInteger(i) && i >= 0 && i < 5);
    return { ...s, month: 0, policies: ids.map((i) => ({ id: LEGACY_PROJECTS[i], startedAt: 0 })), news: [{ month: 0, key: "migrated", tone: "info", params: { count: ids.length } }, ...s.news] };
  }
  // Cities before elections go on as free play
  if (v.schema === 2) return migrate({ ...v, schema: 3, mayor: null, requests: [], ledger: { ...(v.ledger as object), trade: 0 } });
  // Cities before the land around them was for sale
  if (v.schema === 3) return { ...v, schema: 4, land: [], ledger: { ...(v.ledger as object), resources: 0 } };
  return input;
}

/** Short fingerprint used to compare the browser copy with the server copy. */
export function digest(s: CityState): string {
  const text = JSON.stringify(s, (_, v) => (v && typeof v === "object" && !Array.isArray(v) ? Object.fromEntries(Object.entries(v).toSorted(([a], [b]) => (a < b ? -1 : 1))) : v));
  let a = 0x811c9dc5, b = 5381;
  for (let i = 0; i < text.length; i++) { const c = text.charCodeAt(i); a = Math.imul(a ^ c, 16777619); b = (Math.imul(b, 33) + c) | 0; }
  return (a >>> 0).toString(36) + (b >>> 0).toString(36);
}
