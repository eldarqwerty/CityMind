import type { Kind, Resource } from "./catalog";
import { at, Cell, D, getLayout, inside, W, type Layout, type Rect } from "./layout";
import { hash01, rng } from "./rng";

/**
 * Land around the city. Ten plots lie directly at the edge of the map, each with something in the ground.
 * They follow from the seed like the city itself, only the numbers of the bought ones are stored.
 */
export const DEPOSITS = ["oil", "ore", "stone", "soil"] as const;
export type Deposit = (typeof DEPOSITS)[number];
/** What is extracted from which ground. */
export const DEPOSIT_OF: Record<Resource, Deposit> = { oilwell: "oil", mine: "ore", quarry: "stone", farm: "soil" };
export const RESOURCE_OF = Object.fromEntries(Object.entries(DEPOSIT_OF).map(([k, d]) => [d, k])) as Record<Deposit, Resource>;
/** Ordinary sites that one deposit can feed. More of them share the same ground. */
export const DEPOSIT_UNITS = 3;
/** Price of a plot with its access road, $M. */
const PRICE: Record<Deposit, number> = { oil: 44, ore: 34, stone: 20, soil: 12 };
/** Cells of a plot along the edge of the city and away from it. */
const LONG = 13, DEEP = 11;
/** The largest distance of a plot from the city. */
export const MARGIN = DEEP;
/** The access road ends two cells before the far side. */
const ROAD_IN = DEEP - 2;

export type Side = "north" | "south" | "west" | "east";
export interface Plot extends Rect { id: number; side: Side; deposit: Deposit; price: number }

const cache = new Map<number, Plot[]>();
export function plotsOf(seed: number): Plot[] {
  let list = cache.get(seed);
  if (!list) {
    const r = rng(seed * 31 + 77);
    const ground = r.shuffle<Deposit>(["oil", "oil", "ore", "ore", "stone", "stone", "soil", "soil", "soil", "soil"]);
    const places: [Side, number][] = [["north", 9], ["north", 40], ["north", 70], ["east", 7], ["east", 62], ["south", 70], ["south", 40], ["south", 9], ["west", 62], ["west", 7]];
    list = places.map(([side, base], id) => {
      const along = base + r.int(-3, 3), deposit = ground[id];
      const rect = side === "north" ? { x: along, z: -DEEP, w: LONG, d: DEEP } : side === "south" ? { x: along, z: D, w: LONG, d: DEEP } : side === "west" ? { x: -DEEP, z: along, w: DEEP, d: LONG } : { x: W, z: along, w: DEEP, d: LONG };
      return { id, side, deposit, price: Math.round(PRICE[deposit] * r.range(0.88, 1.12)), ...rect };
    });
    if (cache.size > 16) cache.clear();
    cache.set(seed, list);
  }
  return list;
}
const within = (p: Rect, x: number, z: number) => x >= p.x && z >= p.z && x < p.x + p.w && z < p.z + p.d;
export const plotAt = (seed: number, x: number, z: number): Plot | undefined => (inside(x, z) ? undefined : plotsOf(seed).find((p) => within(p, x, z)));
/** The plot under the middle of an object. */
export const plotUnder = (seed: number, r: Rect) => plotAt(seed, r.x + Math.floor(r.w / 2), r.z + Math.floor(r.d / 2));

/** One number for every cell of the city and of the land around it. */
export const cellKey = (x: number, z: number) => (z + 64) * 1024 + x + 64;
/** What is on the ground: a cell of the city, free ground of a bought plot, or the reason why nobody can build there. */
export function groundAt(state: { seed: number; land: number[] }, x: number, z: number): Cell | "bounds" | "notOwned" {
  if (inside(x, z)) return getLayout(state.seed).cells[at(x, z)];
  const p = plotAt(state.seed, x, z);
  return !p ? "bounds" : state.land.includes(p.id) ? Cell.Land : "notOwned";
}
/** Land outside belongs to the nearest district. */
export const districtAt = (layout: Layout, x: number, z: number) => layout.districtOf[at(Math.min(W - 1, Math.max(0, x)), Math.min(D - 1, Math.max(0, z)))];

/** Straight roads that could connect a plot with the nearest street, the ones through its middle first. They stop before the street. */
export function accessRoads(p: Plot, isRoad: (x: number, z: number) => boolean, free: (x: number, z: number) => boolean): Rect[] {
  const out: Rect[] = [], across = p.side === "north" || p.side === "south", towards = p.side === "north" || p.side === "west" ? 1 : -1;
  for (let i = 0; i < LONG; i++) {
    const shift = Math.floor(LONG / 2) + (i % 2 ? -1 : 1) * Math.ceil(i / 2), side = (across ? p.x : p.z) + shift;
    const from = towards === 1 ? (across ? p.z : p.x) + DEEP - ROAD_IN : (across ? p.z : p.x) + ROAD_IN - 1;
    let n = 0;
    for (;; n++) {
      const v = from + n * towards, x = across ? side : v, z = across ? v : side;
      if (isRoad(x, z)) break;
      if (n >= 24 || !free(x, z)) { n = 0; break; }
    }
    if (!n) continue;
    const start = towards === 1 ? from : from - n + 1;
    out.push(across ? { x: side, z: start, w: 1, d: n } : { x: start, z: side, w: n, d: 1 });
  }
  return out;
}

/** Prices on the world market, 1 is normal. Every city has its own calendar of good and bad years. */
export function marketPrice(seed: number, deposit: Deposit, month: number, swing: number) {
  const k = DEPOSITS.indexOf(deposit), long = 34 + 22 * hash01(seed, k, 301), short = 9 + 6 * hash01(seed, k, 302);
  const wave = 0.75 * Math.sin((2 * Math.PI * month) / long + 6.28 * hash01(seed, k, 303)) + 0.25 * Math.sin((2 * Math.PI * month) / short + 6.28 * hash01(seed, k, 304));
  return Math.round((1 + swing * (deposit === "soil" ? 0.5 : 1) * wave) * 1000) / 1000;
}
export const depositFits = (state: { seed: number }, kind: Kind, r: Rect) => {
  const need = DEPOSIT_OF[kind as Resource];
  if (!need) return true;
  const p = plotAt(state.seed, r.x, r.z);
  return !!p && p.deposit === need && within(p, r.x + r.w - 1, r.z + r.d - 1);
};
