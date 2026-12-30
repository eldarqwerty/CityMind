import { CATALOG, isBusiness, isResource, type Kind } from "./catalog";
import { DEPOSIT_OF, districtAt, plotsOf } from "./land";
import { at, Cell, getLayout } from "./layout";
import { checkBuild, footprint, frontage, onCrossing } from "./placement";
import type { CityState } from "./types";

/** Best free sites for a type. Services look for unserved residents, housing for clean air, industry for distance, shops for customers. */
export interface Site { x: number; z: number; rot: number; district: number; score: number }
export function findSites(state: CityState, kind: Exclude<Kind, "road">, count = 3, only?: number): Site[] {
  const { cells, districtOf, districts } = getLayout(state.seed);
  const spec = CATALOG[kind];
  const value = (i: number): number => {
    const d = state.districts[i];
    const crowd = Math.min(1, d.population / 40_000);
    if (isBusiness(kind)) return 100 * unserved(state, kind, i);
    switch (kind) {
      case "hospital": case "clinic": return (100 - d.healthcare) * (0.3 + crowd);
      case "school": return (100 - d.education) * (0.3 + crowd);
      case "police": case "fire": return (100 - d.safety) * (0.3 + crowd);
      case "transit": return (100 - d.transit) * (0.3 + crowd) + d.traffic * 0.3;
      case "park": return (100 - d.green) * (0.3 + crowd) + d.pollution * 0.3;
      case "house": case "apartments": case "tower": return 100 - d.pollution + d.satisfaction * 0.4 + (d.jobs > d.population * 0.5 ? 15 : 0);
      case "factory": case "warehouse": case "powerplant": case "recycling": return 90 - Math.min(80, d.population / 900) + d.pollution * 0.4;
      case "solar": return 70 - d.landValue * 0.25;
      default: return d.landValue * 0.35 + d.transit * 0.25 + d.education * 0.1;
    }
  };
  const values = districts.map((_, i) => value(i));
  const best: (Site & { w: number; d: number })[] = [];
  const free = { ...state, cash: Infinity };
  /** Free places on bought land. Deposits are used by extraction, other buildings come here when the city is full. */
  const outside = () => {
    for (const id of state.land) {
      const p = plotsOf(state.seed)[id], layout = getLayout(state.seed);
      if (isResource(kind) && p.deposit !== DEPOSIT_OF[kind]) continue;
      for (let z = p.z; z < p.z + p.d; z++) for (let x = p.x; x < p.x + p.w; x++) {
        const district = districtAt(layout, x, z);
        if (best.length >= count || (only !== undefined && district !== only)) continue;
        for (const rot of turns) {
          const plot = { x, z, ...footprint(kind, rot) };
          if (best.some((b) => b.x < x + plot.w && x < b.x + b.w && b.z < z + plot.d && z < b.z + b.d) || checkBuild(free, kind, x, z, rot).errors.length || ((isBusiness(kind) || isResource(kind)) && frontage(state, plot, rot) < (isBusiness(kind) ? spec.size[0] : 2))) continue;
          best.push({ x, z, rot, district, score: Math.round(values[district] * 10) / 10, w: plot.w, d: plot.d });
          break;
        }
      }
    }
  };
  const turns = isBusiness(kind) || isResource(kind) ? [0, 1, 2, 3] : spec.size[0] === spec.size[1] ? [0] : [0, 1];
  const done = () => best.slice(0, count).map(({ x, z, rot, district, score }): Site => ({ x, z, rot, district, score }));
  if (isResource(kind)) { outside(); return done(); }
  const order = values.map((v, i) => [v, i] as const).filter(([, i]) => only === undefined || i === only).toSorted((a, b) => b[0] - a[0]);
  for (const [v, district] of order) {
    let found = 0;
    for (const r of districts[district].rects)
      for (let z = r.z; z < r.z + r.d && found < count; z++)
        for (let x = r.x; x < r.x + r.w && found < count; x++) {
          if (cells[at(x, z)] !== Cell.Land || districtOf[at(x, z)] !== district) continue;
          for (const rot of turns) {
            if (checkBuild(free, kind, x, z, rot).errors.length) continue;
            // Customers come from the street, so the whole front has to look at it
            const plot = { x, z, ...footprint(kind, rot) };
            if (isBusiness(kind) && (frontage(state, plot, rot) < spec.size[0] || onCrossing(state, plot, rot))) continue;
            const near = best.some((b) => b.district === district && Math.abs(b.x - x) < 6 && Math.abs(b.z - z) < 6);
            if (near) continue;
            best.push({ x, z, rot, district, score: Math.round(v * 10) / 10, w: plot.w, d: plot.d });
            found++;
            break;
          }
        }
    if (best.length >= count) break;
  }
  if (best.length < count) outside();
  return done();
}

/** Residents and half of the workers of a district are its customers. */
export const customers = (state: Pick<CityState, "districts">, i: number) => state.districts[i].population + 0.5 * state.districts[i].jobs;
/** Share of the turnover that one more business of this type would find in a district, 0..1. */
export function unserved(state: CityState, kind: Kind, i: number) {
  let used = 0;
  for (const p of state.placed) if (p.kind === kind && p.district === i && !state.mods[p.id]?.demolished) used++;
  return Math.max(0, Math.min(1, customers(state, i) / CATALOG[kind].need - used));
}
