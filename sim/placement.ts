import { CATALOG, demolishCost, isBusiness, isResource, MAX_LEVEL, MAX_ROAD, upgradeCost, type Kind } from "./catalog";
import { cellKey, depositFits, groundAt } from "./land";
import { Cell, getLayout, type Building } from "./layout";
import type { CityState, ErrorCode, Placed } from "./types";

type Site = Pick<CityState, "seed" | "placed" | "mods" | "land">;
/** Player roads and buildings plus the generated ones that are still standing. The keys are made by cellKey. */
export interface Occupancy { cells: Map<number, string>; roads: Set<number> }
const cache = new WeakMap<Placed[], WeakMap<object, Occupancy>>();

export function occupancy(state: Site): Occupancy {
  let inner = cache.get(state.placed);
  if (!inner) cache.set(state.placed, (inner = new WeakMap()));
  let value = inner.get(state.mods);
  if (!value) {
    const cells = new Map<number, string>(), roads = new Set<number>();
    const mark = (b: { id: string; x: number; z: number; w: number; d: number; kind: Kind }) => {
      if (state.mods[b.id]?.demolished) return;
      for (let z = b.z; z < b.z + b.d; z++) for (let x = b.x; x < b.x + b.w; x++) {
        cells.set(cellKey(x, z), b.id);
        if (b.kind === "road") roads.add(cellKey(x, z));
      }
    };
    getLayout(state.seed).buildings.forEach(mark);
    state.placed.forEach(mark);
    inner.set(state.mods, (value = { cells, roads }));
  }
  return value;
}

/** Streets of the city and roads of the player, also outside the city. */
export function roadTest(state: Site) {
  const { roads } = occupancy(state);
  return (x: number, z: number) => groundAt(state, x, z) === Cell.Road || roads.has(cellKey(x, z));
}

export function footprint(kind: Kind, rot: number) {
  const [w, d] = CATALOG[kind].size;
  return rot % 2 ? { w: d, d: w } : { w, d };
}
/** The cell under the pointer is the centre of the new object. */
export const originFor = (kind: Kind, cell: { x: number; z: number }, rot: number) => {
  const { w, d } = footprint(kind, rot);
  return { x: cell.x - Math.floor(w / 2), z: cell.z - Math.floor(d / 2) };
};

export interface Check { errors: ErrorCode[]; bad: { x: number; z: number }[]; cost: number }
export function checkRect(state: Site & { cash: number }, r: { x: number; z: number; w: number; d: number }, cost: number, kind: Kind): Check {
  const taken = occupancy(state), isRoad = roadTest(state);
  const errors = new Set<ErrorCode>(), bad: Check["bad"] = [];
  let access = false;
  for (let z = r.z; z < r.z + r.d; z++)
    for (let x = r.x; x < r.x + r.w; x++) {
      let error: ErrorCode | null = null;
      const c = groundAt(state, x, z);
      if (c === "bounds" || c === "notOwned") error = c;
      else {
        if (c === Cell.Water || c === Cell.Bridge) error = "water";
        else if (isRoad(x, z)) error = "road";
        else if (taken.cells.has(cellKey(x, z))) error = "occupied";
        else if (c !== Cell.Land) error = "protected";
        if (isRoad(x + 1, z) || isRoad(x - 1, z) || isRoad(x, z + 1) || isRoad(x, z - 1)) access = true;
      }
      if (error) { errors.add(error); bad.push({ x, z }); }
    }
  if (!errors.size && !depositFits(state, kind, r)) errors.add("deposit");
  if (!access) errors.add("noRoad");
  if (state.cash < cost) errors.add("funds");
  if (kind === "road" && !(Math.min(r.w, r.d) === 1 && Math.max(r.w, r.d) <= MAX_ROAD)) errors.add("roadShape");
  return { errors: [...errors], bad, cost };
}
/** Cells of the street in front of an object. The front of rotation 0 looks towards larger z. */
export function frontage(state: Site, r: { x: number; z: number; w: number; d: number }, rot: number) {
  const road = roadTest(state);
  let n = 0;
  if (rot % 2) { const x = rot === 1 ? r.x + r.w : r.x - 1; for (let z = r.z; z < r.z + r.d; z++) if (road(x, z)) n++; }
  else { const z = rot === 0 ? r.z + r.d : r.z - 1; for (let x = r.x; x < r.x + r.w; x++) if (road(x, z)) n++; }
  return n;
}
/** A driveway that opens straight into a crossroads: a street leads away from the middle of the front. */
export function onCrossing(state: Site, r: { x: number; z: number; w: number; d: number }, rot: number) {
  const road = roadTest(state);
  const deep = (x: number, z: number, dx: number, dz: number) => [0, 1, 2, 3, 4].every((k) => road(x + dx * k, z + dz * k));
  for (let k = 0; k < (rot % 2 ? r.d : r.w); k++)
    if (rot % 2 ? deep(rot === 1 ? r.x + r.w : r.x - 1, r.z + k, rot === 1 ? 1 : -1, 0) : deep(r.x + k, rot === 0 ? r.z + r.d : r.z - 1, 0, rot === 0 ? 1 : -1)) return true;
  return false;
}
/** Turns a business or an extraction site towards the street. With several streets around, the wish of the player decides. */
export function facing(state: Site & { cash: number }, kind: Exclude<Kind, "road">, cell: { x: number; z: number }, wish: number) {
  if (!isBusiness(kind) && !isResource(kind)) return wish;
  let best = wish, top = -1;
  for (let i = 0; i < 4; i++) {
    const rot = (wish + i) % 4, o = originFor(kind, cell, rot), n = frontage(state, { ...o, ...footprint(kind, rot) }, rot) + (checkBuild(state, kind, o.x, o.z, rot).bad.length ? 0 : 10);
    if (n > top) { top = n; best = rot; }
  }
  return best;
}
export const checkBuild = (state: Site & { cash: number }, kind: Exclude<Kind, "road">, x: number, z: number, rot: number) =>
  checkRect(state, { x, z, ...footprint(kind, rot) }, CATALOG[kind].cost, kind);
export const roadCost = (r: { w: number; d: number }) => Math.round(CATALOG.road.cost * r.w * r.d * 100) / 100;
/** A straight street between two cells along the longer direction. */
export function roadRect(a: { x: number; z: number }, b: { x: number; z: number }) {
  const horizontal = Math.abs(b.x - a.x) >= Math.abs(b.z - a.z);
  const length = Math.min(MAX_ROAD, (horizontal ? Math.abs(b.x - a.x) : Math.abs(b.z - a.z)) + 1);
  return horizontal
    ? { x: b.x >= a.x ? a.x : a.x - length + 1, z: a.z, w: length, d: 1 }
    : { x: a.x, z: b.z >= a.z ? a.z : a.z - length + 1, w: 1, d: length };
}

export interface CityObject extends Building {
  base: boolean; level: number; disabled: boolean; startedAt: number;
  /** 0..1, below 1 while being built or upgraded */
  progress: number;
  /** the level that is already in service; 0 before commissioning */
  active: number;
  monthsLeft: number;
}
/** Every standing object with its current stage. */
export function objects(state: Site & { month: number }): CityObject[] {
  const list: CityObject[] = [];
  const push = (b: Building | Placed, base: boolean) => {
    const m = state.mods[b.id];
    if (m?.demolished) return;
    const total = CATALOG[b.kind].months;
    const startedAt = base ? -1 : (b as Placed).startedAt;
    const age = base ? total : state.month - startedAt;
    const level = m?.level ?? 1;
    let progress = Math.min(1, age / total), active = progress >= 1 ? level : 0, monthsLeft = Math.max(0, total - age);
    if (progress >= 1 && m?.upgradingSince !== undefined) {
      const need = upgradeMonths(b.kind), done = state.month - m.upgradingSince;
      if (done < need) { progress = 1; active = level - 1; monthsLeft = need - done; }
    }
    list.push({ ...b, base, level, disabled: !!m?.disabled, startedAt, progress, active, monthsLeft });
  };
  for (const b of getLayout(state.seed).buildings) push(b, true);
  for (const b of state.placed) push(b, false);
  return list;
}
export const upgradeMonths = (kind: Kind) => Math.max(2, Math.round(CATALOG[kind].months * 0.5));
export const canUpgrade = (o: CityObject) => o.progress >= 1 && o.monthsLeft === 0 && o.level < MAX_LEVEL && o.kind !== "road" && o.kind !== "park";
export { demolishCost, upgradeCost };
