/**
 * Compares three ways to give advice on the same cities: fixed rules, one goal-seeking agent and the whole council.
 * npm run experiment            writes research/results.json
 * The advice is based on the standard model. It is judged in worlds with other coefficients, so nobody has perfect foresight.
 */
import { spawn } from "node:child_process";
import { writeFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { ask } from "../server/council/service";
import { harmed, search } from "../server/council/candidates";
import { price, Workbench } from "../server/council/tools";
import { CONFIG, type Config } from "../sim/config";
import { advance, createCity, latest, reduce } from "../sim/engine";
import { hash01 } from "../sim/rng";
import { GOAL_ROW, normalised, PARAMETERS, score, type Goal } from "../sim/scenario";
import { col, type CityState, type PlanItem, type RowKey } from "../sim/types";

const SETUP = { model: CONFIG.version, seeds: [101, 202, 303, 404, 505, 606, 707, 808], warmup: 24, months: 60, budget: 80, worlds: 4, spread: 0.2, shards: 4 };
const QUESTIONS = {
  employment: "How can I reduce unemployment?", air: "How can I improve air quality?", traffic: "How can I reduce traffic?",
  education: "How can I improve education?", healthcare: "How can I improve healthcare?",
} satisfies Partial<Record<Goal, string>>;
type Studied = keyof typeof QUESTIONS;
const GOALS = Object.keys(QUESTIONS) as Studied[];

/** A fixed table that never looks at a forecast. */
const RULES: Record<Studied, PlanItem[]> = {
  employment: [{ type: "policy", id: "startupGrants", on: true }, { type: "fund", key: "grants", value: 2 }, { type: "policy", id: "diversification", on: true }],
  air: [{ type: "policy", id: "lowEmissionZones", on: true }, { type: "policy", id: "greenCity", on: true }, { type: "policy", id: "reforestation", on: true }],
  traffic: [{ type: "policy", id: "freeTransit", on: true }, { type: "policy", id: "smartTraffic", on: true }, { type: "policy", id: "roadModernization", on: true }],
  education: [{ type: "policy", id: "educationReform", on: true }, { type: "fund", key: "education", value: 11 }],
  healthcare: [{ type: "policy", id: "healthcareExpansion", on: true }, { type: "fund", key: "healthcare", value: 11 }],
};
const METHODS = ["rules", "single", "council"] as const;
type MethodId = (typeof METHODS)[number];
interface Case { seed: number; goal: Studied; method: MethodId; steps: number; cost: number; goalGain: number; scoreGain: number; harmed: number; debt: number; ms: number }

/** Another plausible world: every studied coefficient moves by up to 20%. */
function world(seed: number, n: number): Config {
  const cfg = structuredClone(CONFIG) as unknown as Record<string, Record<string, number>>;
  PARAMETERS.forEach(([a, b], i) => { cfg[a][b] *= 1 + SETUP.spread * (2 * hash01(seed, 9000 + n, i) - 1); });
  return cfg as unknown as Config;
}
const WATCH: RowKey[] = ["gdp", "unemployment", "satisfaction", "air", "education", "healthcare", "traffic", "infrastructure"];

/** Average outcome against the same city without advice in the same world. */
function judge(city: CityState, goal: Studied, items: PlanItem[]) {
  let goalGain = 0, scoreGain = 0, bad = 0, debt = 0;
  for (let n = 0; n < SETUP.worlds; n++) {
    const cfg = world(city.seed, n);
    let start = city;
    if (items.length) {
      const done = reduce(city, { type: "plan", title: "", items }, cfg);
      if (!done.ok) throw new Error("The plan was not accepted: " + done.error);
      start = done.state;
    }
    const a = advance(start, SETUP.months, cfg), b = advance(city, SETUP.months, cfg);
    goalGain += 100 * (normalised(a)[goal] - normalised(b)[goal]);
    scoreGain += score(a) - score(b);
    const rows = WATCH.map((key) => ({ key, base: col(latest(b), key), delta: col(latest(a), key) - col(latest(b), key) }));
    bad += harmed(rows, WATCH.filter((k) => k !== GOAL_ROW[goal])).length;
    debt += Math.min(...a.history.slice(-SETUP.months).map((r) => col(r, "cash"))) < 0 ? 1 : 0;
  }
  return { goalGain: goalGain / SETUP.worlds, scoreGain: scoreGain / SETUP.worlds, harmed: bad / SETUP.worlds, debt: debt / SETUP.worlds };
}
/** Takes the steps of a table in order while the money lasts. */
function fit(city: CityState, items: PlanItem[], budget: number): PlanItem[] {
  let plan: PlanItem[] = [];
  for (const i of items) {
    const next = [...plan, i];
    if (price(next, city).cost <= budget && reduce(city, { type: "plan", title: "", items: next }).ok) plan = next;
  }
  return plan;
}
async function council(city: CityState, goal: Studied): Promise<PlanItem[]> {
  const context = { kv: null, store: null, owner: "experiment", locale: "en" as const, env: {} };
  let items: PlanItem[] = [];
  for await (const e of ask(context, `I have $${SETUP.budget} million. ${QUESTIONS[goal]}`, city)) {
    if (e.type === "error") throw new Error("The council failed");
    if (e.type === "final") items = e.proposals.find((p) => p.id === e.report.recommended)?.items ?? [];
  }
  return items;
}

async function shard(k: number): Promise<Case[]> {
  const out: Case[] = [];
  const all = SETUP.seeds.flatMap((seed) => GOALS.map((goal) => ({ seed, goal })));
  for (const { seed, goal } of all.filter((_, i) => i % SETUP.shards === k)) {
    const city = advance(createCity(seed), SETUP.warmup), room = Math.min(SETUP.budget, Math.max(0, city.cash - 15));
    for (const method of METHODS) {
      const started = performance.now();
      const items = method === "rules" ? fit(city, RULES[goal], room)
        : method === "single" ? search(new Workbench(city), { goal, budget: room, protect: [], months: SETUP.months, aim: "effect" }) ?? []
        : await council(city, goal);
      const ms = performance.now() - started;
      out.push({ seed, goal, method, steps: items.length, cost: price(items, city).cost, ...judge(city, goal, items), ms });
    }
  }
  return out;
}

const mean = (v: number[]) => v.reduce((a, b) => a + b, 0) / v.length;
const r2 = (v: number) => Math.round(v * 100) / 100;
type Field = "goalGain" | "scoreGain" | "harmed";
/** 95% interval of the paired difference. Whole cities are resampled because questions about one city are not independent. */
function interval(cases: Case[], field: Field, a: MethodId, b: MethodId) {
  const differences = SETUP.seeds.map((seed) => {
    const of = (m: MethodId) => mean(cases.filter((c) => c.seed === seed && c.method === m).map((c) => c[field]));
    return of(a) - of(b);
  });
  const draws = Array.from({ length: 4000 }, (_, i) => mean(differences.map((_, j) => differences[Math.floor(hash01(1, i, j) * differences.length)]))).toSorted((x, y) => x - y);
  return { mean: r2(mean(differences)), low: r2(draws[100]), high: r2(draws[3899]) };
}
function summarise(c: Case[]) {
  const of = (key: "cost" | "goalGain" | "scoreGain" | "harmed" | "debt" | "ms") => r2(mean(c.map((x) => x[key])));
  return { cases: c.length, empty: c.filter((x) => !x.steps).length, cost: of("cost"), goalGain: of("goalGain"), scoreGain: of("scoreGain"), harmed: of("harmed"), debt: of("debt"), ms: Math.round(of("ms")) };
}
const each = <K extends string, V>(keys: readonly K[], fn: (k: K) => V) => Object.fromEntries(keys.map((k) => [k, fn(k)])) as Record<K, V>;

async function main() {
  const file = fileURLToPath(import.meta.url), started = performance.now();
  const parts = await Promise.all(Array.from({ length: SETUP.shards }, (_, k) => new Promise<Case[]>((done, fail) => {
    const child = spawn(process.execPath, [...process.execArgv, file, "--shard", String(k)], { stdio: ["ignore", "pipe", "inherit"] });
    let text = "";
    child.stdout.on("data", (d) => { text += d; });
    child.on("close", (code) => { if (code) fail(new Error("Shard " + k)); else done(JSON.parse(text)); });
  })));
  const cases = parts.flat();
  const summary = each(METHODS, (m) => summarise(cases.filter((c) => c.method === m)));
  const paired = each(["rules", "single"] as const, (other) => each(["goalGain", "scoreGain", "harmed"] as const, (f) => interval(cases, f, "council", other)));
  const byGoal = each(GOALS, (g) => each(METHODS, (m) => { const { goalGain, scoreGain, harmed: h } = summarise(cases.filter((c) => c.goal === g && c.method === m)); return { goalGain, scoreGain, harmed: h }; }));
  writeFileSync(new URL("./results.json", import.meta.url), JSON.stringify({ setup: { ...SETUP, questions: Object.values(QUESTIONS), mode: "local rules without a language model" }, summary, paired, byGoal }, null, 2) + "\n");
  console.table(summary);
  console.log(JSON.stringify(paired));
  console.log("seconds", Math.round((performance.now() - started) / 1000));
}
const at = process.argv.indexOf("--shard");
if (at > 0) void shard(Number(process.argv[at + 1])).then((r) => process.stdout.write(JSON.stringify(r)));
else void main();
