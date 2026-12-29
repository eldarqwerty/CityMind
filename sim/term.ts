import { BUSINESS, CATALOG, isBusiness, type Kind } from "./catalog";
import { hash01 } from "./rng";
import { findSites, unserved } from "./sites";
import { col, type CityState, type Mayor, type News, type Pledge, type PledgeId, type Request, type Result, type RowKey, type TermResult } from "./types";

/**
 * The career of a mayor: three promises, four years, an election, at most two terms.
 * The rules only read the city and add records and grants to it, the monthly model does not know about them.
 */
export const TERM = 48, TERMS = 2;
export const VOTE = {
  /** satisfaction at which opinions are split in half and votes for every point above it */
  neutral: 60, mood: 2.2, local: 1.4,
  request: 1.5, requests: 6, debt: 4, debtMax: 12,
  points: { vote: 10, pledge: 150, request: 50 },
};
const clamp = (v: number, lo: number, hi: number) => Math.min(hi, Math.max(lo, v));
const r1 = (v: number) => Math.round(v * 10) / 10;

export interface PledgeSpec {
  id: PledgeId;
  /** indicator of the city, null for the number of small businesses */
  metric: RowKey | null;
  target: (from: number) => number;
  /** a promise that is already almost fulfilled or out of reach is not offered */
  offered: (from: number) => boolean;
  votes: number;
  /** objects and programmes that help, the first ones are the most direct */
  kinds: Exclude<Kind, "road">[];
  policies: string[];
}
const up = (by: number, max: number) => ({ target: (v: number) => r1(v + by), offered: (v: number) => v + by <= max });
const down = (by: number, min: number) => ({ target: (v: number) => r1(v - by), offered: (v: number) => v - by >= min });
const share = (by: number, unit: number) => ({ target: (v: number) => Math.round((v * (1 + by)) / unit) * unit, offered: () => true });
export const PLEDGES: PledgeSpec[] = [
  { id: "jobs", metric: "unemployment", ...down(0.8, 3), votes: 6, kinds: ["factory", "office", "warehouse", "shops"], policies: ["industrialExpansion", "startupGrants"] },
  { id: "roads", metric: "traffic", ...down(9, 18), votes: 7, kinds: ["transit"], policies: ["smartTraffic", "freeTransit", "roadModernization"] },
  { id: "air", metric: "air", ...up(6, 88), votes: 6, kinds: ["recycling", "park"], policies: ["lowEmissionZones", "greenCity", "wasteReform"] },
  { id: "schools", metric: "education", ...up(6, 90), votes: 6, kinds: ["school"], policies: ["educationReform"] },
  { id: "health", metric: "healthcare", ...up(5, 92), votes: 6, kinds: ["clinic", "hospital"], policies: ["healthcareExpansion"] },
  { id: "energy", metric: "renewable", ...up(24, 85), votes: 5, kinds: ["solar"], policies: ["renewableTransition"] },
  { id: "growth", metric: "population", ...share(0.15, 1000), votes: 6, kinds: ["apartments", "tower", "house"], policies: ["affordableHousing"] },
  { id: "output", metric: "gdp", ...share(0.16, 100), votes: 6, kinds: ["techpark", "office", "factory"], policies: ["startupGrants", "industrialExpansion"] },
  { id: "reserve", metric: "cash", target: (v) => Math.round((v + 230) / 10) * 10, offered: () => true, votes: 5, kinds: ["fuel", "carwash"], policies: [] },
  { id: "streets", metric: "infrastructure", ...up(3, 92), votes: 5, kinds: [], policies: ["roadModernization", "waterUpgrade"] },
  { id: "trade", metric: null, target: (v) => v + 6, offered: () => true, votes: 5, kinds: [...BUSINESS], policies: [] },
];
export const PLEDGE = new Map(PLEDGES.map((p) => [p.id, p]));

/** Small businesses of the player that are open. */
export const openShops = (s: CityState) => s.placed.filter((p) => isBusiness(p.kind) && !s.mods[p.id]?.demolished && !s.mods[p.id]?.disabled && s.month - p.startedAt >= CATALOG[p.kind].months).length;
export function pledgeValue(s: CityState, id: PledgeId) {
  const metric = PLEDGE.get(id)!.metric;
  return metric === null ? openShops(s) : metric === "cash" ? s.cash : col(s.history.at(-1)!, metric);
}
/** Promises that make sense for this city, with their goals. */
export const offers = (s: CityState): Pledge[] => PLEDGES.flatMap((p) => { const from = pledgeValue(s, p.id); return p.offered(from) ? [{ id: p.id, from, target: p.target(from) }] : []; });
export const progressOf = (p: Pledge, value: number) => clamp((value - p.from) / (p.target - p.from || 1), 0, 1);

export interface Poll { votes: number; parts: TermResult["parts"]; districts: number[]; pledges: TermResult["pledges"]; left: number }
/** What the voters would say today. Unfinished promises weigh more as the election comes closer. */
export function poll(s: CityState, mayor: Mayor): Poll {
  const year = s.history.slice(-12).map((r) => col(r, "satisfaction")), now = col(s.history.at(-1)!, "satisfaction");
  const passed = clamp((s.month - mayor.startedAt) / TERM, 0, 1);
  const pledges = mayor.pledges.map((p) => { const value = pledgeValue(s, p.id); return { ...p, value, kept: progressOf(p, value) >= 1 }; });
  const parts = {
    mood: r1(VOTE.mood * (year.reduce((a, b) => a + b, 0) / year.length - VOTE.neutral)),
    // A kept promise brings its full weight, half of the way costs almost nothing, no step at all costs as much as it promised
    pledges: r1(pledges.reduce((a, p) => { const w = PLEDGE.get(p.id)!.votes; return a + (p.kept ? w : w * (1.5 * progressOf(p, p.value) - 1) * passed); }, 0)),
    requests: Math.min(VOTE.requests, VOTE.request * mayor.helped),
    debt: s.cash < 0 ? -r1(Math.min(VOTE.debtMax, VOTE.debt - s.cash / 25)) : 0,
  };
  const votes = r1(clamp(50 + parts.mood + parts.pledges + parts.requests + parts.debt, 0, 100));
  return { votes, parts, pledges, districts: s.districts.map((d) => r1(clamp(votes + VOTE.local * (d.satisfaction - now), 2, 98))), left: Math.max(0, mayor.startedAt + TERM - s.month) };
}
export const totalScore = (m: Mayor) => m.results.reduce((a, r) => a + r.score, 0);

export function takeOffice(s: CityState, ids: PledgeId[]): Result {
  if (s.mayor && s.mayor.status !== "elected") return { ok: false, error: "term" };
  const list = offers(s), pledges = [...new Set(ids)].flatMap((id) => list.find((p) => p.id === id) ?? []);
  if (pledges.length !== 3) return { ok: false, error: "requirements" };
  const term = (s.mayor?.term ?? 0) + 1;
  return { ok: true, state: request({ ...s, mayor: { status: "office", term, startedAt: s.month, pledges, helped: 0, results: s.mayor?.results ?? [] }, news: tell(s, { month: s.month, key: "term.start", tone: "info", params: { term } }) }) };
}
const tell = (s: CityState, ...news: News[]) => [...news, ...s.news].slice(0, 60);

/* ---------- Requests of residents ---------- */
/** Objects that answer the same need. */
const SAME: Partial<Record<Kind, Kind[]>> = { clinic: ["clinic", "hospital"], police: ["police", "fire"], apartments: ["apartments", "tower"] };
export const answers = (kind: Kind) => SAME[kind] ?? [kind];
export const MAX_REQUESTS = 2;
const REQUESTS = ["clinic", "school", "police", "transit", "park", "recycling", "apartments", "shops", "diner", "fuel", "carwash"] as const;
/** How much a district misses an object, 0..1. */
function wish(s: CityState, kind: (typeof REQUESTS)[number], i: number) {
  const d = s.districts[i], crowd = clamp(d.population / 30_000, 0.15, 1), low = (v: number) => clamp((75 - v) / 60, 0, 1);
  switch (kind) {
    case "clinic": return low(d.healthcare) * crowd;
    case "school": return low(d.education) * crowd;
    case "police": return low(d.safety) * crowd;
    case "transit": return low(d.transit) * crowd;
    case "park": return low(d.green) * crowd * 0.8;
    case "recycling": return clamp((d.pollution - 45) / 60, 0, 1) * crowd;
    case "apartments": return clamp((d.housing - 94) / 8, 0, 1) * crowd;
    default: return 0.55 * unserved(s, kind, i);
  }
}
/** A new request of the district that needs it most. The draw depends on the map and the month, so it is the same on every device. */
function request(s: CityState): CityState {
  const options = REQUESTS.flatMap((kind, k) => s.districts.flatMap((_, i) => {
    const need = wish(s, kind, i);
    if (need < 0.12 || s.requests.some((r) => r.kind === kind || r.district === i)) return [];
    // Something for this need is already being built
    if (s.placed.some((p) => p.district === i && answers(kind).includes(p.kind) && s.month - p.startedAt < 24)) return [];
    return [{ kind, district: i, rank: need * (0.55 + 0.9 * hash01(s.seed, s.month, k * 16 + i, 201)) }];
  })).toSorted((a, b) => b.rank - a.rank);
  const best = options.slice(0, 6).find((o) => findSites(s, o.kind, 1, o.district).length);
  if (!best) return s;
  const spec = CATALOG[best.kind], r: Request = { uid: `r${s.month}-${best.kind}`, kind: best.kind, district: best.district, startedAt: s.month, months: Math.ceil(spec.months * 1.4) + 8, reward: Math.round(spec.cost * 0.35) + 2 };
  return { ...s, requests: [...s.requests, r], news: tell(s, { month: s.month, key: "request.new", tone: "info", params: { kind: r.kind, district: r.district, months: r.months } }) };
}
export const answered = (s: CityState, r: Request) => s.placed.find((p) => p.district === r.district && p.startedAt >= r.startedAt && answers(r.kind).includes(p.kind) && !s.mods[p.id]?.demolished);

/** Runs after every month of the real clock: requests are closed and opened, on the last day of a term the city votes. */
export function civic(s: CityState): CityState {
  const free = s.mayor?.status !== "office";
  for (const r of s.requests) {
    const place = answered(s, r), done = !!place && s.month - place.startedAt >= CATALOG[place.kind].months, late = !place && s.month - r.startedAt >= r.months;
    if (!done && !late) continue;
    s = { ...s, requests: s.requests.filter((x) => x !== r) };
    if (done) s = {
      ...s, cash: Math.round((s.cash + r.reward) * 1e4) / 1e4, open: { ...s.open, capital: Math.round((s.open.capital - r.reward) * 1e4) / 1e4 },
      mayor: free ? s.mayor : { ...s.mayor!, helped: s.mayor!.helped + 1 }, news: tell(s, { month: s.month, key: "request.done", tone: "good", params: { kind: r.kind, district: r.district, reward: r.reward } }),
    };
    else s = { ...s, news: tell(s, { month: s.month, key: "request.missed", tone: "bad", params: { kind: r.kind, district: r.district } }) };
  }
  if (s.mayor?.status === "office" && s.month >= s.mayor.startedAt + TERM) return vote(s, s.mayor);
  // Near the election there is no time left to answer a new one
  if (s.requests.length < MAX_REQUESTS && s.month % 4 === 0 && (free || s.mayor!.startedAt + TERM - s.month > 14)) s = request(s);
  return s;
}
function vote(s: CityState, m: Mayor): CityState {
  const p = poll(s, m), won = p.votes >= 50, k = VOTE.points, kept = p.pledges.filter((x) => x.kept).length;
  const result: TermResult = { term: m.term, month: s.month, votes: p.votes, won, parts: p.parts, districts: p.districts, pledges: p.pledges, helped: m.helped, score: Math.round(p.votes * k.vote) + kept * k.pledge + m.helped * k.request };
  return {
    ...s, requests: [], mayor: { ...m, status: won && m.term < TERMS ? "elected" : "over", results: [...m.results, result] },
    news: tell(s, { month: s.month, key: won ? "term.won" : "term.lost", tone: won ? "good" : "bad", params: { votes: Math.round(p.votes) } }),
  };
}
