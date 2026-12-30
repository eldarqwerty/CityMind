import { BUILDABLE, CATALOG, type Kind } from "@/sim/catalog";
import { FUND_LIMITS, TAX_LIMITS } from "@/sim/config";
import { reduce } from "@/sim/engine";
import { districtAt } from "@/sim/land";
import { DISTRICT_IDS, getLayout } from "@/sim/layout";
import { footprint } from "@/sim/placement";
import { POLICIES, POLICY, unmet } from "@/sim/policies";
import { findSites, GOAL_ROW, LOWER, normalised, type Goal } from "@/sim/scenario";
import { FUNDS, type CityState, type Fund, type PlanItem, type RowKey } from "@/sim/types";
import { price, type Workbench } from "./tools";
import type { Delta, Ghost, Intent, Proposal, Text, Theme } from "./types";

type Buildable = Exclude<Kind, "road">;
interface Atom { key: string; themes: Theme[]; kind?: Buildable; item?: PlanItem; cost: number }

const POLICY_THEMES: Record<string, Theme[]> = {
  freeTransit: ["transport"], industrialExpansion: ["industry"], affordableHousing: ["housing"], startupGrants: ["technology"], renewableTransition: ["energy", "environment"], healthcareExpansion: ["healthcare"],
  universityDevelopment: ["education", "technology"], greenCity: ["environment"], lowEmissionZones: ["environment", "transport"], smartTraffic: ["transport", "technology"], roadModernization: ["transport", "maintenance"], waterUpgrade: ["maintenance", "healthcare"],
  wasteReform: ["environment"], downtownRedevelopment: ["housing"], taxReduction: [], educationReform: ["education"], technologyPark: ["technology"], publicSafety: ["safety"], reforestation: ["environment"], diversification: ["industry", "technology"],
};
const KIND_THEMES: Partial<Record<Kind, Theme[]>> = {
  factory: ["industry"], oilwell: ["industry"], mine: ["industry"], quarry: ["industry"], farm: ["industry"], warehouse: ["industry"], school: ["education"], university: ["education", "technology"], clinic: ["healthcare"], hospital: ["healthcare"], transit: ["transport"], house: ["housing"], apartments: ["housing"], tower: ["housing"],
  park: ["environment"], recycling: ["environment"], solar: ["energy", "environment"], powerplant: ["energy"], techpark: ["technology"], police: ["safety"], fire: ["safety"],
};
const FUND_THEMES: Record<Fund, Theme[]> = { education: ["education"], healthcare: ["healthcare"], transit: ["transport"], environment: ["environment"], maintenance: ["maintenance"], housing: ["housing"], renewable: ["energy", "environment"], grants: ["industry", "technology"] };
export const THEME_GOAL: Record<Theme, Goal> = { industry: "growth", education: "education", healthcare: "healthcare", transport: "traffic", housing: "housing", environment: "air", technology: "growth", energy: "air", safety: "balanced", maintenance: "infrastructure" };

/** Every single step the city could take now. */
export function atoms(city: CityState): Atom[] {
  const active = new Set(city.policies.map((p) => p.id));
  const list: Atom[] = POLICIES.filter((p) => !active.has(p.id) && !unmet(city, p).length).map((p) => ({ key: "policy:" + p.id, themes: POLICY_THEMES[p.id], item: { type: "policy", id: p.id, on: true }, cost: p.cost }));
  for (const kind of BUILDABLE as Buildable[]) if (kind !== "government") list.push({ key: "build:" + kind, themes: KIND_THEMES[kind] ?? [], kind, cost: CATALOG[kind].cost });
  for (const key of FUNDS) {
    const { need, max, step } = FUND_LIMITS[key], value = Math.min(max, Math.round((city.funds[key] + need * 0.3) / step) * step);
    if (value > city.funds[key]) list.push({ key: "fund:" + key, themes: FUND_THEMES[key], item: { type: "fund", key, value }, cost: 0 });
  }
  return list;
}
export const TAX_ATOMS = (city: CityState): Atom[] => (["income", "business", "property"] as const).flatMap((key) => {
  const { max, step } = TAX_LIMITS[key], value = Math.round((city.taxes[key] + step * 2) * 1e4) / 1e4;
  return value <= max ? [{ key: "tax:" + key, themes: [], item: { type: "tax" as const, key, value }, cost: 0 }] : [];
});

/** Adds a step to a plan. Building sites are chosen after the earlier steps have taken theirs. */
export function extend(city: CityState, items: PlanItem[], a: Atom, district?: number): PlanItem[] | null {
  if (a.item) return items.length < 12 ? [...items, a.item] : null;
  const rich = { ...city, cash: 1e6 }, now = items.length ? reduce(rich, { type: "plan", title: "", items }) : { ok: true as const, state: rich };
  const site = now.ok ? findSites(now.state, a.kind!, 1, district)[0] : undefined;
  return site ? [...items, { type: "build", kind: a.kind!, x: site.x, z: site.z, rot: site.rot }] : null;
}
export function harmed(rows: { key: RowKey; delta: number; base: number }[], protect: RowKey[]) {
  return protect.filter((k) => { const r = rows.find((x) => x.key === k); if (!r) return false; const worse = LOWER.has(k) ? r.delta : -r.delta; return worse > (Math.abs(r.base) > 200 ? Math.abs(r.base) * 0.01 : 0.25); });
}

type Aim = "effect" | "value" | "balance";
export interface SearchOptions { goal: Goal; budget: number; protect: RowKey[]; months: number; themes?: Theme[]; steps?: number; aim: Aim }
/** Greedy search over simulated plans: every step is kept only when the forecast improves. */
export function search(w: Workbench, o: SearchOptions, start: PlanItem[] = []): PlanItem[] | null {
  const pool = [...atoms(w.city), ...(o.goal === "finance" ? TAX_ATOMS(w.city) : [])].filter((a) => !o.themes || a.themes.some((t) => o.themes!.includes(t)));
  const worth = (items: PlanItem[]) => {
    const f = w.forecast(items, o.months, o.goal), { cost } = price(items, w.city);
    if (!f || cost > o.budget + 1e-6 || f.minCash < 0 || harmed(f.rows, o.protect).length) return -Infinity;
    const scale = Math.max(0.5, Math.abs(f.rows.find((r) => r.key === "gdp")!.base) * 0.004);
    const gain = o.goal === "growth" ? f.gain / scale : o.goal === "finance" ? f.gain / 25 : f.gain;
    return o.aim === "effect" ? gain + 0.02 * f.score : o.aim === "value" ? (gain <= 0.05 ? -Infinity : gain / (12 + cost + Math.max(0, price(items, w.city).upkeep) * 12)) : 0.35 * gain + f.score;
  };
  let items = start, best = start.length ? worth(start) : 0, shortlist = pool;
  for (let step = 0; step < (o.steps ?? 3); step++) {
    const options = shortlist.flatMap((a) => {
      if (items.some((i) => (i.type === "policy" && a.key === "policy:" + i.id) || (i.type === "fund" && a.key === "fund:" + i.key) || (i.type === "tax" && a.key === "tax:" + i.key))) return [];
      const next = a.cost <= o.budget ? extend(w.city, items, a) : null;
      return next ? [{ a, next, value: worth(next) }] : [];
    }).toSorted((x, y) => y.value - x.value);
    if (step === 0) shortlist = options.slice(0, 14).map((x) => x.a);
    if (!options[0] || options[0].value <= best + 1e-4) break;
    items = options[0].next; best = options[0].value;
  }
  return items.length > start.length ? items : null;
}

/* ---------- Texts and proposals ---------- */
export const factText = (r: Delta): Text => ({ key: "council.fact", params: { name: { key: "row." + r.key }, change: { row: r.key, value: r.delta, delta: true } } });
export const districtText = (i: number): Text => ({ key: "district." + DISTRICT_IDS[i] });
export function stepText(i: PlanItem, city: CityState): Text {
  if (i.type === "build") return { key: "council.step.build", params: { kind: { key: "kind." + i.kind }, district: districtText(districtAt(getLayout(city.seed), i.x, i.z)) } };
  if (i.type === "policy") return { key: "council.step.policy", params: { name: { key: "policy." + i.id } } };
  if (i.type === "fund") return { key: "council.step.fund", params: { name: { key: "fund." + i.key }, value: { money: i.value } } };
  if (i.type === "tax") return { key: "council.step.tax", params: { name: { key: "tax." + i.key }, value: Math.round(i.value * 1e4) / 100 } };
  return { key: "council.step.other" };
}
export function makeProposal(w: Workbench, id: string, title: Text, origin: Proposal["origin"], items: PlanItem[], goal: Goal, months: number): Proposal {
  const layout = getLayout(w.city.seed);
  const ghosts: Ghost[] = items.flatMap((i) => (i.type === "build" ? [{ kind: i.kind, x: i.x, z: i.z, ...footprint(i.kind, i.rot), rot: i.rot, district: districtAt(layout, i.x, i.z) }] : []));
  return { id, title, origin, items, steps: items.map((i) => stepText(i, w.city)), ...price(items, w.city), ghosts, forecast: w.forecast(items, months, goal) };
}

export interface Candidates { proposals: Proposal[]; goal: Goal; budget: number; answer?: Text; places?: { district: number; value: number }[] }
/** Turns a verified intent into plans that can be simulated. */
export function generate(w: Workbench, intent: Intent): Candidates {
  const { city } = w, months = intent.months, room = Math.max(0, city.cash - 15), budget = Math.min(room, intent.budget ?? room);
  const list: Proposal[] = [];
  const add = (title: Text, origin: Proposal["origin"], items: PlanItem[] | null, goal: Goal) => {
    if (!items?.length || list.some((p) => JSON.stringify(p.items) === JSON.stringify(items))) return;
    const p = makeProposal(w, "p" + (list.length + 1), title, origin, items, goal, months);
    if (p.forecast) list.push(p);
  };
  let goal = intent.goal;
  if (intent.type === "status") goal = (Object.entries({ employment: 0, air: 0, traffic: 0, education: 0, healthcare: 0, infrastructure: 0 }).map(([g]) => [g, normalised(city)[g as "air"]] as const).toSorted((a, b) => a[1] - b[1])[0][0]) as Goal;
  const themeGoal = (themes: Theme[]) => (goal === "balanced" && themes[0] ? THEME_GOAL[themes[0]] : goal);

  if (intent.type === "where" && intent.kind) {
    const kind = intent.kind as Buildable, need = kind === "school" || kind === "university" ? "education" : kind === "clinic" || kind === "hospital" ? "healthcare" : kind === "police" || kind === "fire" ? "safety" : kind === "park" ? "green" : kind === "transit" ? "transit" : null;
    goal = themeGoal(KIND_THEMES[kind] ?? []);
    const places: { district: number; value: number }[] = [];
    // Residents without good access count more than a low percentage in an almost empty district
    const missing = (i: number) => Math.round((city.districts[i].population * (100 - city.districts[i][need!])) / 100);
    const sites = need ? city.districts.map((_, i) => i).toSorted((a, b) => missing(b) - missing(a)).flatMap((i) => findSites(city, kind, 1, i)) : findSites(city, kind, 30).filter((s, i, all) => all.findIndex((x) => x.district === s.district) === i);
    for (const s of sites.slice(0, 3)) {
      places.push({ district: s.district, value: need ? missing(s.district) : s.score });
      add({ key: "council.title.place", params: { district: districtText(s.district) } }, "request", [{ type: "build", kind, x: s.x, z: s.z, rot: s.rot }], goal);
    }
    const first = places[0];
    return {
      proposals: list, goal, budget, places,
      answer: first ? { key: need ? "council.answer.where" : "council.answer.whereSite", params: { kind: { key: "kind." + kind }, district: districtText(first.district), value: need ? first.value : 0, ...(need ? { metric: { key: "dm." + need } } : {}) } } : { key: "council.answer.noSite", params: { kind: { key: "kind." + kind } } },
    };
  }
  if (intent.type === "whatIf" && (intent.kind || intent.policy)) {
    const themes = intent.kind ? KIND_THEMES[intent.kind as Kind] ?? [] : POLICY_THEMES[intent.policy!];
    goal = themeGoal(themes);
    let items: PlanItem[] = [];
    if (intent.policy) items = [{ type: "policy", id: intent.policy, on: true }];
    else for (let i = 0; i < intent.count; i++) { const next = extend(city, items, { key: "", themes: [], kind: intent.kind as Buildable, cost: 0 }); if (!next) break; items = next; }
    if (intent.policy && city.policies.some((p) => p.id === intent.policy)) return { proposals: [], goal, budget, answer: { key: "council.answer.alreadyActive", params: { name: { key: "policy." + intent.policy } } } };
    if (intent.policy && unmet(city, POLICY.get(intent.policy)!).length) return { proposals: [], goal, budget, answer: { key: "council.answer.requirements", params: { name: { key: "policy." + intent.policy } } } };
    add({ key: "council.title.request" }, "request", items, goal);
    if (list[0] && price(items, city).cost > room) {
      let small = items;
      while (small.length > 1 && price(small, city).cost > room) small = small.slice(0, -1);
      if (price(small, city).cost <= room) add({ key: "council.title.smaller" }, "search", small, goal);
    }
    const spend = Math.min(room, Math.max(20, price(items, city).cost));
    add({ key: "council.title.sameMoney" }, "search", search(w, { goal, budget: spend, protect: intent.protect, months, aim: "effect" }), goal);
    const even = search(w, { goal: "balanced", budget: spend, protect: intent.protect, months, aim: "balance" });
    // An alternative that harms the subject of the question would not be an answer
    if (even && (w.forecast(even, months, goal)?.gain ?? -1) > 0) add({ key: "council.title.balance" }, "search", even, goal);
    const f = list[0]?.forecast;
    return { proposals: list, goal, budget, ...(f ? { answer: { key: "council.answer.whatIf", params: { months: months / 12, facts: { list: f.rows.filter((r) => ["population", "cash", GOAL_ROW[goal], "satisfaction"].includes(r.key)).map(factText) } } } } : {}) };
  }
  if (intent.type === "compare") {
    for (const t of intent.themes.slice(0, 4)) add({ key: "council.title.theme", params: { theme: { key: "theme." + t } } }, "request", search(w, { goal: THEME_GOAL[t], budget, protect: intent.protect, months, themes: [t], aim: "effect", steps: 3 }), "balanced");
    return { proposals: list, goal: "balanced", budget };
  }
  const common = { goal, budget, protect: intent.protect, months };
  add({ key: "council.title.effect" }, "search", search(w, { ...common, aim: "effect" }), goal);
  add({ key: "council.title.value" }, "search", search(w, { ...common, aim: "value", steps: 2 }), goal);
  add({ key: "council.title.balance" }, "search", search(w, { ...common, aim: "balance" }), goal);
  return { proposals: list, goal, budget, ...(list.length ? {} : { answer: { key: "council.answer.nothing" } }) };
}
