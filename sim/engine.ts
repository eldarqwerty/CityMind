import { CATALOG, demolishCost, isBusiness, isResource, levelFactor, upgradeCost, type Business, type Kind, type Resource, type Sector } from "./catalog";
import { CONFIG, FUND_LIMITS, TAX_LIMITS, type Config } from "./config";
import { EVENT, eventEffects, rollEvents } from "./events";
import { accessRoads, cellKey, DEPOSIT_OF, DEPOSIT_UNITS, districtAt, groundAt, marketPrice, plotsOf, plotUnder } from "./land";
import { Cell, DEFAULT_SEED, DISTRICT_IDS, getLayout, type DistrictId } from "./layout";
import { canUpgrade, checkBuild, checkRect, footprint, objects, occupancy, roadCost, roadTest, upgradeMonths, type CityObject } from "./placement";
import { neutral, POLICIES, POLICY, policyEffects, unmet, type FullEffects } from "./policies";
import { hash01 } from "./rng";
import { civic, takeOffice } from "./term";
import {
  col, FUNDS, ROW, TAXES, type CityState, type Command, type Decision, type DistrictState, type Ledger, type News, type Result, type Row,
} from "./types";

const clamp = (v: number, lo = 0, hi = 100) => Math.min(hi, Math.max(lo, v));
/** Stored numbers are rounded, so saves stay small and platforms with different last digits agree. */
const r4 = (v: number) => Math.round(v * 1e4) / 1e4;
const sum = (list: number[]) => list.reduce((a, b) => a + b, 0);
const N = DISTRICT_IDS.length;
const SECTORS: Sector[] = ["industry", "office", "tech", "commerce", "public"];

/** Structural differences between districts: household wealth and centrality for land value. */
const PROFILE: Record<DistrictId, { wealth: number; central: number }> = {
  northgate: { wealth: 1.05, central: 0.8 }, university: { wealth: 0.95, central: 1.05 }, innovation: { wealth: 1.3, central: 1 },
  oldtown: { wealth: 1.05, central: 1.25 }, downtown: { wealth: 1.45, central: 1.6 }, harbor: { wealth: 0.75, central: 0.75 },
  greenbank: { wealth: 1, central: 1.05 }, arts: { wealth: 1.15, central: 1.2 }, ironworks: { wealth: 0.65, central: 0.5 }, southfield: { wealth: 0.88, central: 0.75 },
};

/* ---------- Inputs collected from the map ---------- */
interface Facility { capacity: number; x: number; z: number; radius: number; district: number }
interface Inputs {
  housing: number[]; jobs: number[][]; energy: number; supply: number; solar: number; plantShare: number; upkeep: number;
  parks: number[]; health: Facility[]; schools: Facility[]; university: number; safety: Facility[]; trips: number[]; shops: { district: number; kind: Business; size: number }[]; sites: { plot: number; kind: Resource; size: number }[]; transit: Facility[]; recycling: Facility[];
  sources: { x: number; z: number; value: number }[]; roads: number[]; newRoads: number;
}
type Need = "housing" | "jobs" | "health" | "schools" | "safety" | "transit";
interface Base { scale: Record<Need, number>; contract: number }

function raw(list: CityObject[], seed: number, scale: Base["scale"] | null, contract: number, cfg: Config): Inputs {
  const layout = getLayout(seed);
  const zero = () => Array<number>(N).fill(0);
  const v: Inputs = {
    housing: zero(), jobs: SECTORS.map(zero), energy: 0, supply: contract, solar: 0, plantShare: 0, upkeep: 0, parks: zero(), health: [], schools: [],
    university: 0, trips: zero(), shops: [], sites: [], safety: [], transit: [], recycling: [], sources: [], roads: layout.districts.map((d) => d.roads), newRoads: 0,
  };
  for (const o of list) {
    const spec = CATALOG[o.kind], d = o.district;
    if (!o.active) continue;
    const area = o.kind === "road" ? o.w * o.d : 1;
    if (o.disabled) { v.upkeep += spec.upkeep * area * cfg.spending.disabledUpkeep; continue; }
    const f = levelFactor(o.active);
    const k = (need: Need) => f * (o.base && scale ? scale[need] : 1);
    v.upkeep += spec.upkeep * area * (1 + 0.35 * (o.active - 1));
    v.housing[d] += spec.housing * k("housing");
    if (spec.jobs) v.jobs[SECTORS.indexOf(spec.sector)][d] += spec.jobs * k("jobs");
    if (spec.energy > 0) v.energy += spec.energy * f;
    else if (o.kind === "solar") v.solar -= spec.energy * f;
    else if (spec.energy < 0) { v.supply -= spec.energy * f; v.plantShare++; }
    const at = { x: o.x + o.w / 2, z: o.z + o.d / 2 };
    const site = (need: Need): Facility => ({ ...at, district: d, radius: spec.radius * Math.sqrt(f), capacity: spec.capacity * k(need) });
    if (isBusiness(o.kind)) { v.shops.push({ district: d, kind: o.kind, size: f }); v.trips[d] += spec.trips * f; }
    if (isResource(o.kind)) { v.sites.push({ plot: plotUnder(seed, o)!.id, kind: o.kind, size: f }); v.trips[d] += spec.trips * f; }
    if (o.kind === "clinic" || o.kind === "hospital") v.health.push(site("health"));
    else if (o.kind === "school") v.schools.push(site("schools"));
    else if (o.kind === "university") v.university += f;
    else if (o.kind === "police" || o.kind === "fire") v.safety.push(site("safety"));
    else if (o.kind === "transit") v.transit.push(site("transit"));
    else if (o.kind === "recycling") v.recycling.push({ ...site("safety"), capacity: -spec.pollution * f });
    else if (o.kind === "park") v.parks[d] += 9;
    else if (o.kind === "road") { v.roads[d] += area; v.newRoads += area; }
    if (spec.pollution > 0) v.sources.push({ ...at, value: spec.pollution * f });
  }
  return v;
}

const bases = new Map<number, Base>();
/** Generated buildings are scaled once so that every seed starts with a comparable economy. */
function baseOf(seed: number): Base {
  let base = bases.get(seed);
  if (!base) {
    const cfg = CONFIG;
    const v = raw(objects({ seed, land: [], placed: [], mods: {}, month: 0 }), seed, null, 0, cfg);
    const total = (list: Facility[]) => sum(list.map((f) => f.capacity));
    const pop = cfg.start.population;
    const demand = pop * cfg.energy.perCapita + v.energy;
    base = {
      scale: {
        housing: (pop * 1.075) / sum(v.housing), jobs: cfg.start.jobs / sum(v.jobs.map(sum)), health: (pop * 0.94) / total(v.health),
        schools: (pop * 0.92) / total(v.schools), safety: (pop * 1.05) / total(v.safety), transit: (pop * 0.5) / total(v.transit),
      },
      contract: demand * cfg.energy.reserve - v.supply,
    };
    if (bases.size > 16) bases.clear();
    bases.set(seed, base);
  }
  return base;
}
const inputsCache = new WeakMap<object, WeakMap<object, { until: number; from: number; value: Inputs }>>();
function inputs(state: CityState, cfg: Config): Inputs {
  let inner = inputsCache.get(state.placed);
  if (!inner) inputsCache.set(state.placed, (inner = new WeakMap()));
  const hit = inner.get(state.mods);
  if (hit && state.month >= hit.from && state.month < hit.until) return hit.value;
  const list = objects(state), base = baseOf(state.seed);
  const waiting = list.filter((o) => o.monthsLeft > 0).map((o) => state.month + o.monthsLeft);
  const value = raw(list, state.seed, base.scale, base.contract, cfg);
  inner.set(state.mods, { from: state.month, until: waiting.length ? Math.min(...waiting) : Infinity, value });
  return value;
}

/* ---------- Monthly transition ---------- */
const kernel = (dist: number, radius: number) => Math.exp(-((dist / radius) ** 2));
/** Spreads limited capacity over districts by distance and population. Returns places per resident. */
function spread(list: Facility[], pop: number[], centres: { x: number; z: number }[]) {
  const got = Array<number>(N).fill(0);
  for (const f of list) {
    const w = centres.map((c, d) => pop[d] * (d === f.district ? 1 : kernel(Math.hypot(c.x - f.x, c.z - f.z), f.radius)));
    const total = sum(w) || 1;
    w.forEach((v, d) => (got[d] += (f.capacity * v) / total));
  }
  return got.map((v, d) => v / Math.max(1, pop[d]));
}
const access = (ratio: number, cfg: Config) => 100 * (1 - Math.exp(-cfg.services.curve * ratio));

interface Mode { warm: boolean; events: boolean }
function transition(prev: CityState, cfg: Config, mode: Mode): CityState {
  const s: CityState = { ...prev, month: prev.month + (mode.warm ? 0 : 1) };
  const fx: FullEffects = neutral();
  policyEffects(s, fx, cfg);
  eventEffects(prev, fx);
  const v = inputs(s, cfg);
  const layout = getLayout(s.seed);
  const old = prev.districts, lastRow: Row | undefined = prev.history.at(-1);
  const pop = old.map((d) => d.population), P = sum(pop);
  const scaleP = P / cfg.start.population;
  // Public services are labour-intensive: their real cost follows wages in the rest of the economy
  const wageLevel = prev.macro.productivity;
  const level = (key: keyof typeof FUND_LIMITS) => s.funds[key] / (FUND_LIMITS[key].need * scaleP * wageLevel);
  const el = cfg.services.elasticity;
  const news: News[] = [];

  // Infrastructure wears out with traffic and is restored by maintenance
  const infra = old.map((d) => {
    const wear = cfg.infrastructure.wear * (1 + fx.wear) * (0.75 + (cfg.infrastructure.congestion * d.traffic) / 100);
    const repair = cfg.infrastructure.repair * (level("maintenance") ** 0.7) * (1 + fx.repair) * clamp((100 - d.infrastructure) / (100 - cfg.infrastructure.target), 0, 2);
    return clamp(d.infrastructure - wear + repair, 5, 98);
  });
  const infraAvg = sum(infra.map((q, d) => q * pop[d])) / P;

  // Services with limited capacity, funding and distance
  const health = spread(v.health, pop, layout.districts).map((x) => access(x * clamp(level("healthcare") ** el, 0.2, 1.35) * (1 + fx.healthcare) / cfg.services.healthNeed, cfg));
  const school = spread(v.schools, pop, layout.districts).map((x) => access(x * clamp(level("education") ** el, 0.2, 1.35) * (1 + fx.schools) / cfg.services.schoolNeed, cfg));
  const safety = spread(v.safety, pop, layout.districts).map((x) => access(x * (1 + fx.safety), cfg));
  const healthAvg = sum(health.map((x, d) => x * pop[d])) / P, schoolAvg = sum(school.map((x, d) => x * pop[d])) / P;

  // Education reaches the labour market through two delay stages
  const m = prev.macro;
  const learning = 0.45 + schoolAvg / 130 + cfg.education.university * (1 - Math.exp(-0.9 * v.university)) * 1.05 + fx.skill;
  const lag1 = m.lag1 + (learning - m.lag1) / cfg.education.stage1;
  const lag2 = m.lag2 + (m.lag1 - m.lag2) / cfg.education.stage2;
  const skill = m.skill + (m.lag2 - m.skill) / cfg.education.skill;

  // Energy balance
  const renewableStock = Math.max(0, m.renewable * (1 - cfg.energy.renewableDecay) + cfg.energy.renewablePerMillion * s.funds.renewable * Math.exp(-m.renewable / 260));
  const demandE = (P * cfg.energy.perCapita + v.energy) * (1 + fx.energyDemand);
  const clean = renewableStock + v.solar + demandE * fx.renewable;
  const supplyE = v.supply * (1 + fx.energySupply) + clean;
  const gap = Math.max(0, 1 - supplyE / demandE);
  const imported = Math.min(gap, cfg.energy.importShare) * demandE;
  const shortage = Math.max(0, gap - cfg.energy.importShare) + gap * 0.25;
  const cleanShare = clamp((100 * clean) / demandE);

  // Jobs and labour market
  const conf0 = m.confidence;
  const rate = (key: keyof typeof TAX_LIMITS) => s.taxes[key] * (1 + fx.taxRate);
  const congestion0 = lastRow ? col(lastRow, "traffic") : 40;
  const confTarget = 1 + cfg.confidence.businessTax * (0.065 - rate("business")) * 0.4 + cfg.confidence.grants * (Math.sqrt(level("grants")) - 0.5)
    - cfg.confidence.congestion * (congestion0 / 100 - 0.4) - cfg.confidence.shortage * shortage + cfg.confidence.infrastructure * (infraAvg / 100 - 0.7) + fx.confidence;
  const confidence = clamp(conf0 + (confTarget - conf0) * cfg.confidence.speed, 0.55, 1.45);
  const sectorFx = [fx.industryJobs, fx.officeJobs, fx.techJobs, 0, 0];
  const bySector = v.jobs.map((row, i) => row.map((j, d) => j * old[d].growthJobs * (1 + sectorFx[i]) * (i === 4 ? 1 : 0.55 + 0.45 * confidence) * (1 + fx.allJobs)));
  const jobs = old.map((_, d) => sum(bySector.map((row) => row[d])));
  const J = sum(jobs), L = P * cfg.labour.participation, k = cfg.labour.matching;
  const employed = J > 0 ? (L ** -k + J ** -k) ** (-1 / k) : 0;
  const unemployment = 100 * (1 - employed / L);

  // Transport: demand against street and transit capacity
  const seats = spread(v.transit, pop, layout.districts);
  const transitLevel = clamp(level("transit") ** el, 0.2, 1.4) * (1 + fx.transitCapacity);
  const coverage = seats.map((x) => 100 * (1 - Math.exp(-2.1 * x * transitLevel)));
  const transitShare = coverage.map((c) => clamp(cfg.transport.transitBase * 0.5 + (cfg.transport.transitMax * c) / 100, 0, 0.75));
  const trips = old.map((_, d) => ((pop[d] * 0.55 + jobs[d] * 0.85) * cfg.transport.trips + v.trips[d]) * (1 + fx.trips));
  const cars = trips.map((t, d) => t * Math.max(0.08, 1 - transitShare[d] - cfg.transport.walk));
  const induced = 1 + cfg.transport.induced * (v.newRoads / (sum(v.roads) || 1));
  const capacity = v.roads.map((r, d) => r * cfg.transport.carsPerRoadCell * (0.55 + (0.45 * infra[d]) / 72) * (1 + fx.roadCapacity));
  const jam = (c: number, cap: number) => 100 * (1 - Math.exp(-cfg.transport.scale * ((c * induced) / Math.max(1, cap)) ** cfg.transport.exponent));
  const cityLoad = sum(cars) / sum(capacity);
  // Half of the traffic in a district is local, the rest crosses the whole city
  const traffic = cars.map((c, d) => jam(0.5 * (c / capacity[d]) + 0.5 * cityLoad, 1));
  const congestion = sum(traffic.map((t, d) => t * trips[d])) / sum(trips);

  // Output
  const weights = sum(bySector.map((row, i) => sum(row) * cfg.output.sectors[SECTORS[i]])) / J;
  const o = cfg.output;
  const productivity = o.perWorker * m.productivity * (1 + fx.productivity) * weights * Math.max(0.3, skill) ** o.skill * (infraAvg / 72) ** o.infrastructure
    * (1 - (o.congestion * congestion) / 100) * (1 - o.shortage * shortage);
  const gdp = employed * productivity;
  const industry = (gdp * sum(bySector[0]) * o.sectors.industry) / (J * weights);

  // Pollution and noise per district, dispersed between neighbours
  const pc = cfg.pollution;
  const envFund = 1 - pc.environment * (1 - Math.exp(-0.8 * level("environment")));
  const power = pc.power * (1 - cleanShare / 100) * (demandE / 520);
  const emission = old.map((_, d) => {
    const area = layout.districts[d].area / 700;
    const local = pc.industry * (bySector[0][d] / 9000 / area) * (1 + fx.industryEmissions) + pc.traffic * (cars[d] / 30000 / area) * (0.6 + traffic[d] / 90) * (1 + fx.trafficEmissions);
    const c = layout.districts[d];
    const points = sum(v.sources.map((q) => pc.facility * q.value * kernel(Math.hypot(c.x - q.x, c.z - q.z), 16))) * (1 + fx.industryEmissions);
    const cleaned = sum(v.recycling.map((q) => 0.02 * q.capacity * kernel(Math.hypot(c.x - q.x, c.z - q.z), q.radius)));
    return Math.max(0, (local + points) * envFund - cleaned) + power + pc.base;
  });
  const greenBase = layout.districts.map((c) => c.area);
  const green = old.map((_, d) => clamp(100 * (1 - Math.exp(-3.2 * ((v.parks[d] + parkCells(s.seed)[d]) / greenBase[d]) * (1 + fx.green) * (0.8 + 0.3 * Math.sqrt(level("environment")))))));
  const pollution = old.map((d, i) => {
    let near = 0, w = 0;
    layout.districts.forEach((c, j) => { const g = kernel(Math.hypot(c.x - layout.districts[i].x, c.z - layout.districts[i].z), 24); near += emission[j] * g; w += g; });
    const load = (0.62 * emission[i] + 0.38 * (near / w)) * Math.max(0.35, 1 - pc.green * green[i]);
    const target = 100 * (1 - Math.exp(-load));
    return mode.warm ? target : d.pollution + (target - d.pollution) * pc.speed;
  });
  const noise = old.map((_, d) => clamp(18 + 0.55 * traffic[d] + (22 * bySector[0][d]) / Math.max(1, jobs[d]) + fx.noise - 0.1 * green[d]));

  // Housing market
  const homes = v.housing.map((h, d) => h * old[d].growthHousing * (1 + fx.housing));
  const occupancy = pop.map((p, d) => p / Math.max(1, homes[d]));
  const occAvg = P / sum(homes);
  const affordable = occupancy.map((q) => clamp(100 - 330 * Math.max(0, 0.6 * q + 0.4 * occAvg - 0.78) + 100 * cfg.housing.subsidy * (1 - Math.exp(-level("housing"))) + fx.affordability));

  // Small businesses share the customers of their district: the third petrol station earns less than the first
  const buyers = pop.map((p, d) => p + 0.5 * jobs[d]);
  const turnover = (kind: Business, d: number) => { const places = sum(v.shops.filter((q) => q.kind === kind && q.district === d).map((q) => q.size)); return places ? Math.min(1, buyers[d] / (places * CATALOG[kind].need)) : 0; };
  const trade = sum(v.shops.map((q) => CATALOG[q.kind].income * q.size * turnover(q.kind, q.district)));
  const nearby = old.map((_, d) => Math.min(1, sum(v.shops.filter((q) => q.district === d && (q.kind === "shops" || q.kind === "diner")).map((q) => q.size * CATALOG[q.kind].need)) / Math.max(1, 2 * buyers[d])));

  // Raw materials are sold at the price of the month. A deposit feeds a limited number of sites
  const extracted = sum(v.sites.map((q) => CATALOG[q.kind].income * q.size * Math.min(1, DEPOSIT_UNITS / sum(v.sites.filter((x) => x.plot === q.plot).map((x) => x.size))) * marketPrice(s.seed, DEPOSIT_OF[q.kind], s.month, cfg.resources.swing)));

  // Household income, land value and satisfaction
  const wages = gdp * cfg.tax.wageShare;
  const wealth = DISTRICT_IDS.map((id) => PROFILE[id].wealth);
  const wealthAvg = sum(wealth.map((x, d) => x * pop[d])) / P;
  const nearJobs = spread(jobs.map((j, d) => ({ capacity: j, x: layout.districts[d].x, z: layout.districts[d].z, radius: 34, district: d })), pop, layout.districts);
  const jobsAvg = J / P;
  const taxPain = cfg.satisfaction.tax * (170 * (rate("income") - 0.03) + 700 * (rate("property") - 0.009));
  const w = cfg.satisfaction.weights;
  const districts = old.map((d, i): DistrictState => {
    const lack = clamp(unemployment * (1.25 - 0.25 * Math.min(2, nearJobs[i] / jobsAvg)), 0, 95);
    const income = ((wages * 1000) / P) * (wealth[i] / wealthAvg) * (1 + (unemployment - lack) / 100);
    const score = w.employment * clamp(104 - 4.2 * lack) + w.healthcare * health[i] + w.education * school[i] + w.air * (100 - pollution[i]) + w.traffic * (100 - traffic[i])
      + w.housing * affordable[i] + w.safety * safety[i] + w.green * green[i] + w.infrastructure * infra[i] + cfg.trade.comfort * nearby[i] - taxPain + fx.satisfaction - 14 * shortage - 0.02 * noise[i] + 1.5;
    const satisfaction = mode.warm ? clamp(score) : clamp(d.satisfaction + (clamp(score) - d.satisfaction) * cfg.satisfaction.speed);
    const land = 100 * PROFILE[DISTRICT_IDS[i]].central * (0.5 + satisfaction / 120) * (1.12 - pollution[i] / 260) * (0.8 + infra[i] / 360) * (0.55 + 0.45 * Math.min(1.1, occupancy[i])) * (1 + coverage[i] / 900) * (1 + fx.landValue);
    // Private developers answer to scarce housing and scarce labour
    const room = (g: number, max: number) => clamp((max - g) / (max - 1), 0, 1.2);
    const gh = d.growthHousing, gj = d.growthJobs;
    const buildHomes = cfg.housing.growth * clamp((occupancy[i] - cfg.housing.comfortable) * 14, -0.6, 1.6) * (occupancy[i] > cfg.housing.comfortable ? room(gh, cfg.housing.maxGrowth) : 1) * (0.4 + 0.6 * confidence);
    const openFirms = cfg.jobs.growth * clamp((confidence - 1) * 9 + (L / J - 1.0) * 4, -1.2, 1.6) * (confidence > 1 ? room(gj, cfg.jobs.maxGrowth) : 1);
    return {
      population: d.population, income, employment: 100 - lack, housing: 100 * occupancy[i], pollution: pollution[i], traffic: traffic[i], landValue: land,
      education: school[i], healthcare: health[i], energy: (demandE * (0.6 * pop[i] / P + 0.4 * jobs[i] / J)), satisfaction, infrastructure: infra[i],
      noise: noise[i], transit: coverage[i], safety: safety[i], green: green[i], jobs: jobs[i],
      growthHousing: mode.warm ? gh : clamp(gh + buildHomes, 0.7, 2), growthJobs: mode.warm ? gj : clamp(gj + openFirms, 0.6, 2),
    };
  });
  const satisfactionAvg = sum(districts.map((d, i) => d.satisfaction * pop[i])) / P;

  // Migration follows quality of life and vacancies
  if (!mode.warm) {
    const mg = cfg.migration;
    const flow = clamp(mg.pull * ((satisfactionAvg - mg.neutral) / 10) + 0.0012 * clamp((J / L - 0.97) * 10, -1.5, 1.5) + fx.migration, -mg.cap, mg.cap);
    const total = P * flow;
    const pull = districts.map((d, i) => total >= 0 ? Math.max(0, homes[i] * 0.995 - pop[i]) * Math.max(0.1, d.satisfaction / 60) : pop[i] * Math.max(0.2, (100 - d.satisfaction) / 45));
    const all = sum(pull);
    const limit = total >= 0 ? Math.min(total, all * 0.25) : total;
    districts.forEach((d, i) => { d.population = Math.max(50, pop[i] * (1 + mg.natural * (0.6 + healthAvg / 180)) + (all > 0 ? (limit * pull[i]) / all : 0)); });
  }
  const nextP = sum(districts.map((d) => d.population));

  // City budget, all items in $M for this month
  const t = cfg.tax;
  const avoid = (rateValue: number) => rateValue * Math.exp(-t.avoidance * rateValue);
  const landIndex = districts.map((d) => d.landValue / 100);
  const propertyValue = sum(homes.map((h, d) => h * t.homeValue * landIndex[d])) + sum(jobs.map((j, d) => j * t.workplaceValue * landIndex[d]));
  const spend = { services: sum(FUNDS.map((f) => s.funds[f])), policies: sum(s.policies.map((p) => (s.month - p.startedAt >= POLICY.get(p.id)!.months ? POLICY.get(p.id)!.upkeep : 0))) };
  const ledger: Ledger = {
    incomeTax: r4((wages / 12) * avoid(rate("income"))), businessTax: r4(((gdp * t.profitShare) / 12) * avoid(rate("business")) * (0.7 + 0.3 * confidence)),
    propertyTax: r4((propertyValue * rate("property")) / 12),
    other: r4((P * t.feesPerCapita + sum(trips.map((x, d) => x * transitShare[d])) * t.farePerTrip) * (1 + fx.fees)),
    trade: r4(trade * wageLevel * (0.55 + 0.45 * confidence) * (1 + 0.5 * fx.fees)),
    resources: r4(extracted * wageLevel),
    services: r4(spend.services), upkeep: r4(v.upkeep * wageLevel), policies: r4(spend.policies * wageLevel), administration: r4(cfg.spending.administration * scaleP * wageLevel),
    energyImport: r4(imported * cfg.spending.energyImport), interest: r4(prev.cash < 0 ? (-prev.cash * cfg.spending.interest) / 12 : 0),
    capital: r4(prev.open.capital), emergency: r4(prev.open.emergency),
  };

  // Events: end the old ones, draw the new ones
  let events = prev.events;
  if (mode.events) {
    const ended = events.filter((e) => s.month - e.startedAt >= e.months);
    if (ended.length) events = events.filter((e) => !ended.includes(e));
    for (const e of ended) news.push({ month: s.month, key: "event.over." + e.id, tone: "info" });
  }
  let drawn = 0;
  const draft: CityState = { ...s, events, districts };
  const revenue = r4(ledger.incomeTax + ledger.businessTax + ledger.propertyTax + ledger.other + ledger.trade + ledger.resources);
  const operating = r4(ledger.services + ledger.upkeep + ledger.policies + ledger.administration + ledger.energyImport + ledger.interest);
  const airAvg = 100 - sum(pollution.map((x, d) => x * pop[d])) / P;
  const makeRow = (cash: number, emergency: number): Row => {
    const values: Record<(typeof ROW)[number], number> = {
      month: s.month, population: Math.round(nextP), gdp, cash, revenue, operating, capital: ledger.capital, emergency, unemployment, satisfaction: satisfactionAvg, air: airAvg,
      education: schoolAvg, healthcare: healthAvg, traffic: congestion, infrastructure: infraAvg, renewable: cleanShare, employed: Math.round(employed), skill, housing: 100 * occAvg, industry, shortage: 100 * shortage,
    };
    return ROW.map((key) => (key === "month" || key === "cash" || key === "emergency" ? values[key] : r4(values[key])));
  };
  if (mode.events) {
    for (const e of rollEvents(draft, makeRow(prev.cash, 0), cfg)) {
      events = [...events, { uid: `e${s.month}-${e.spec.id}`, id: e.spec.id, startedAt: s.month, months: e.months, district: e.district }];
      drawn += e.spec.emergency;
      news.push({ month: s.month, key: "event.start." + e.spec.id, tone: e.spec.tone, params: { district: e.district, months: e.months } });
    }
  }
  ledger.emergency = r4(ledger.emergency + drawn);
  // Commands took capital and answered emergencies from cash at once, the row reports them for this month
  const cash = r4(prev.cash + revenue - operating - drawn);
  const row = makeRow(cash, ledger.emergency);

  if (!mode.warm) {
    for (const x of objects(s)) {
      if (!x.base && x.startedAt + CATALOG[x.kind].months === s.month) news.push({ month: s.month, key: "built", tone: "good", params: { kind: x.kind, district: x.district } });
      const up = s.mods[x.id]?.upgradingSince;
      if (up !== undefined && up + upgradeMonths(x.kind) === s.month) news.push({ month: s.month, key: "upgraded", tone: "good", params: { kind: x.kind, level: x.level } });
    }
    for (const p of s.policies) if (s.month - p.startedAt === POLICY.get(p.id)!.months) news.push({ month: s.month, key: "policyLive", tone: "good", params: { policy: p.id } });
    if (cash < 0 && prev.cash >= 0) news.push({ month: s.month, key: "deficit", tone: "bad" });
    const mark = Math.floor(nextP / 50_000);
    if (mark > Math.floor(P / 50_000)) news.push({ month: s.month, key: "population", tone: "good", params: { value: mark * 50_000 } });
  }
  return {
    ...s, cash, events, ledger, open: { capital: 0, emergency: 0 },
    districts: districts.map((d) => Object.fromEntries(Object.entries(d).map(([key, x]) => [key, r4(x)])) as unknown as DistrictState),
    macro: { skill: r4(skill), lag1: r4(lag1), lag2: r4(lag2), confidence: r4(confidence), renewable: r4(renewableStock), productivity: mode.warm ? 1 : Math.round(m.productivity * (1 + o.trend) * 1e6) / 1e6 },
    news: news.length ? [...news.reverse(), ...prev.news].slice(0, 60) : prev.news,
    history: mode.warm ? [row] : [...prev.history, row].slice(-361),
  };
}
const parkCache = new Map<number, number[]>();
/** Cells of generated parks and waterfront per district. */
function parkCells(seed: number) {
  let list = parkCache.get(seed);
  if (!list) {
    list = Array<number>(N).fill(0);
    const { cells, districtOf } = getLayout(seed);
    cells.forEach((c, i) => { if (c === 3) list![districtOf[i]] += 1; else if (c === 5 || c === 4) list![districtOf[i]] += 0.4; });
    if (parkCache.size > 16) parkCache.clear();
    parkCache.set(seed, list);
  }
  return list;
}

export function createCity(seed = DEFAULT_SEED, name = "Novaterra", cfg: Config = CONFIG): CityState {
  const base = baseOf(seed);
  const homes = raw(objects({ seed, land: [], placed: [], mods: {}, month: 0 }), seed, base.scale, 0, cfg).housing;
  const total = sum(homes);
  const start: DistrictState = {
    population: 0, income: 20, employment: 94, housing: 93, pollution: 30, traffic: 40, landValue: 100, education: 70, healthcare: 72, energy: 0, satisfaction: 58, infrastructure: 70,
    noise: 40, transit: 60, safety: 75, green: 50, jobs: 0, growthHousing: 1, growthJobs: 1,
  };
  let s: CityState = {
    schema: 4, name, seed, month: 0, cash: cfg.start.cash,
    taxes: Object.fromEntries(TAXES.map((k) => [k, TAX_LIMITS[k].start])) as CityState["taxes"],
    funds: Object.fromEntries(FUNDS.map((k) => [k, FUND_LIMITS[k].start])) as CityState["funds"],
    policies: [], land: [], placed: [], mods: {}, districts: homes.map((h) => ({ ...start, population: r4((cfg.start.population * h) / total) })),
    macro: { skill: 1, lag1: 1, lag2: 1, confidence: 1, renewable: 48, productivity: 1 },
    events: [], mayor: null, requests: [], news: [], decisions: [], open: { capital: 0, emergency: 0 }, ledger: {} as Ledger, history: [], nextId: 1,
  };
  // The first months only settle the coupled indicators. Money and population do not change.
  for (let i = 0; i < 30; i++) s = { ...transition(s, cfg, { warm: true, events: false }), cash: cfg.start.cash };
  s.history[0][ROW.indexOf("cash")] = s.cash;
  s.macro = { ...s.macro, lag1: s.macro.skill, lag2: s.macro.skill };
  return { ...s, news: [{ month: 0, key: "welcome", tone: "info" }] };
}

export function advance(state: CityState, months: number, cfg: Config = CONFIG, events = true): CityState {
  let s = state;
  for (let i = 0; i < months; i++) s = transition(s, cfg, { warm: false, events });
  return s;
}

/* ---------- Commands ---------- */
const fail = (error: Extract<Result, { ok: false }>["error"]): Result => ({ ok: false, error });
export const MAX_ADVANCE = 240;
export const MAX_PLACED = 400;

function decide(s: CityState, d: Omit<Decision, "month" | "source">, source: Decision["source"]): CityState["decisions"] {
  return [{ ...d, month: s.month, source }, ...s.decisions].slice(0, 120);
}
const pay = (s: CityState, cost: number) => ({ cash: r4(s.cash - cost), open: { ...s.open, capital: r4(s.open.capital + cost) } });

/** The only way to change a city. The browser, the server, forecasts and the council all call this function. */
export function reduce(s: CityState, c: Command, cfg: Config = CONFIG, source: Decision["source"] = "user"): Result {
  switch (c.type) {
    case "advance":
      if (!Number.isInteger(c.months) || c.months < 1 || c.months > MAX_ADVANCE) return fail("range");
      if (s.mayor && s.mayor.status !== "office" && s.mayor.status !== "retired") return fail("term");
      // Forecasts call advance() alone. The real clock also brings requests and stops on the day of the election
      for (let i = 0; i < c.months; i++) { s = civic(advance(s, 1, cfg)); if (s.mayor?.status === "elected" || s.mayor?.status === "over") break; }
      return { ok: true, state: s };
    case "office": return takeOffice(s, c.pledges);
    case "retire":
      if (!s.mayor || s.mayor.status === "retired") return fail("term");
      return { ok: true, state: { ...s, mayor: { ...s.mayor, status: "retired" } } };
    case "rename":
      return { ok: true, state: { ...s, name: c.name.trim().slice(0, 40) || s.name } };
    case "tax": {
      const lim = TAX_LIMITS[c.key];
      if (!(c.value >= lim.min && c.value <= lim.max)) return fail("range");
      return { ok: true, state: { ...s, taxes: { ...s.taxes, [c.key]: r4(c.value) }, decisions: decide(s, { type: "tax", key: c.key, cost: 0, params: { from: s.taxes[c.key], to: r4(c.value) } }, source) } };
    }
    case "fund":
      if (!(c.value >= 0 && c.value <= FUND_LIMITS[c.key].max)) return fail("range");
      return { ok: true, state: { ...s, funds: { ...s.funds, [c.key]: r4(c.value) }, decisions: decide(s, { type: "fund", key: c.key, cost: 0, params: { from: s.funds[c.key], to: r4(c.value) } }, source) } };
    case "policy": {
      const spec = POLICY.get(c.id);
      if (!spec) return fail("unknown");
      const active = s.policies.some((p) => p.id === c.id);
      if (!c.on) {
        if (!active) return fail("notActive");
        return { ok: true, state: { ...s, policies: s.policies.filter((p) => p.id !== c.id), decisions: decide(s, { type: "policyOff", key: c.id, cost: 0 }, source) } };
      }
      if (active) return fail("alreadyActive");
      if (unmet(s, spec).length) return fail("requirements");
      if (s.cash < spec.cost) return fail("funds");
      return { ok: true, state: { ...s, ...pay(s, spec.cost), policies: [...s.policies, { id: c.id, startedAt: s.month }], decisions: decide(s, { type: "policy", key: c.id, cost: spec.cost }, source) } };
    }
    case "build": case "road": {
      const kind: Kind = c.type === "road" ? "road" : c.kind;
      const rect = c.type === "road" ? { x: c.x, z: c.z, w: c.w, d: c.d } : { x: c.x, z: c.z, ...footprint(kind, c.rot) };
      const check = c.type === "road" ? checkRect(s, rect, roadCost(rect), "road") : checkBuild(s, c.kind, c.x, c.z, c.rot);
      if (check.errors.length) return fail(check.errors[0]);
      if (s.placed.length >= MAX_PLACED) return fail("limit");
      const id = "u" + s.nextId, spec = CATALOG[kind], district = districtAt(getLayout(s.seed), c.x + Math.floor(rect.w / 2), c.z + Math.floor(rect.d / 2));
      const n = hash01(s.seed, s.nextId, 7);
      const placed = [...s.placed, {
        id, kind, ...rect, rot: c.type === "road" ? 0 : c.rot, district, startedAt: s.month, variant: Math.floor(n * 4), seed: Math.floor(n * 9999),
        height: Math.round((spec.height[0] + n * (spec.height[1] - spec.height[0])) * 100) / 100,
      }];
      return { ok: true, state: { ...s, ...pay(s, check.cost), placed, nextId: s.nextId + 1, decisions: decide(s, { type: "build", key: kind, cost: check.cost, params: { district } }, source) } };
    }
    case "land": {
      const plot = plotsOf(s.seed)[c.plot];
      if (!plot) return fail("unknown");
      if (s.land.includes(plot.id)) return fail("alreadyActive");
      if (s.cash < plot.price) return fail("funds");
      if (s.placed.length >= MAX_PLACED) return fail("limit");
      const land = [...s.land, plot.id], own = { ...s, land }, taken = occupancy(own);
      const way = accessRoads(plot, roadTest(own), (x, z) => groundAt(own, x, z) === Cell.Land && !taken.cells.has(cellKey(x, z)))[0];
      if (!way) return fail("occupied");
      const district = districtAt(getLayout(s.seed), plot.x + Math.floor(plot.w / 2), plot.z + Math.floor(plot.d / 2));
      return { ok: true, state: {
        ...s, ...pay(s, plot.price), land, nextId: s.nextId + 1, placed: [...s.placed, { id: "u" + s.nextId, kind: "road", ...way, rot: 0, district, startedAt: s.month, variant: 0, seed: 0, height: 0 }],
        decisions: decide(s, { type: "land", key: plot.deposit, cost: plot.price, params: { district } }, source),
      } };
    }
    case "upgrade": case "power": case "demolish": {
      const o = objects(s).find((x) => x.id === c.id);
      if (!o) return fail(s.mods[c.id]?.demolished ? "demolished" : "unknown");
      const mod = s.mods[c.id] ?? {};
      if (c.type === "power") {
        if (!!mod.disabled === !c.on) return fail("alreadyActive");
        return { ok: true, state: { ...s, mods: { ...s.mods, [c.id]: { ...mod, disabled: !c.on } }, decisions: decide(s, { type: c.on ? "enable" : "disable", key: o.kind, cost: 0, params: { district: o.district } }, source) } };
      }
      if (c.type === "upgrade") {
        if (o.progress < 1 || o.monthsLeft > 0) return fail("construction");
        if (!canUpgrade(o)) return fail("maxLevel");
        const cost = upgradeCost(o.kind, o.level);
        if (s.cash < cost) return fail("funds");
        return { ok: true, state: { ...s, ...pay(s, cost), mods: { ...s.mods, [c.id]: { ...mod, level: o.level + 1, upgradingSince: s.month } }, decisions: decide(s, { type: "upgrade", key: o.kind, cost, params: { district: o.district } }, source) } };
      }
      const cost = r4(demolishCost(o.kind, o.base) * (o.kind === "road" ? o.w * o.d : 1));
      if (s.cash < cost) return fail("funds");
      return { ok: true, state: { ...s, ...pay(s, cost), mods: { ...s.mods, [c.id]: { demolished: true } }, decisions: decide(s, { type: "demolish", key: o.kind, cost, params: { district: o.district } }, source) } };
    }
    case "respond": {
      const e = s.events.find((x) => x.uid === c.uid);
      const option = e && EVENT.get(e.id)?.options.find((x) => x.id === c.option);
      if (!e || !option) return fail("unknown");
      if (e.response) return fail("alreadyActive");
      if (s.cash < option.cost) return fail("funds");
      return { ok: true, state: {
        ...s, cash: r4(s.cash - option.cost), open: { ...s.open, emergency: r4(s.open.emergency + option.cost) },
        events: s.events.map((x) => (x === e ? { ...x, response: option.id } : x)), decisions: decide(s, { type: "respond", key: e.id, cost: option.cost, params: { option: option.id } }, source),
      } };
    }
    case "plan": {
      let next = s;
      for (const item of c.items) {
        const r = reduce(next, item, cfg, "council");
        if (!r.ok) return r;
        next = r.state;
      }
      return { ok: true, state: next };
    }
  }
}

/** City-wide indicators for the latest month. */
export const latest = (s: CityState): Row => s.history.at(-1)!;
export const metric = (s: CityState, key: (typeof ROW)[number]) => col(latest(s), key);
export { POLICIES };
