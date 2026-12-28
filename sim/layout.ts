import { CATALOG, type Kind } from "./catalog";
import { hash01, rng } from "./rng";

/** The city is a grid of cells. One cell is about 20 metres. All geometry, both maps and every placement check read it. */
export const W = 96;
export const D = 88;
export const DEFAULT_SEED = 2027;

export const enum Cell { Land, Road, Water, Park, Plaza, Promenade, Yard, Bridge, Parking }

export const DISTRICT_IDS = [
  "northgate", "university", "innovation", "oldtown", "downtown",
  "harbor", "greenbank", "arts", "ironworks", "southfield",
] as const;
export type DistrictId = (typeof DISTRICT_IDS)[number];

export interface Building {
  id: string;
  kind: Kind;
  x: number;
  z: number;
  w: number;
  d: number;
  /** quarter turns; the entrance faces +z at 0 */
  rot: number;
  district: number;
  height: number;
  variant: number;
  seed: number;
}
export interface RoadLine { axis: "x" | "z"; pos: number; width: number; from: number; to: number }
export interface District { id: DistrictId; x: number; z: number; area: number; roads: number; rects: Rect[] }
export interface Rect { x: number; z: number; w: number; d: number }
export interface Bridge { x: number; w: number; from: number; to: number }
export interface Layout {
  seed: number;
  cells: Uint8Array;
  districtOf: Uint8Array;
  buildings: Building[];
  roads: RoadLine[];
  bridges: Bridge[];
  districts: District[];
  /** closed loops of road corners used by buses, in world cells */
  routes: { id: string; points: [number, number][] }[];
  trees: { x: number; z: number; s: number }[];
  river: (x: number) => { top: number; bottom: number };
}

export const at = (x: number, z: number) => z * W + x;
export const inside = (x: number, z: number) => x >= 0 && z >= 0 && x < W && z < D;

interface Profile { mix: [Kind, number][]; must: Kind[]; vacant: number; park: number; tall: number }
const PROFILE: Record<DistrictId, Profile> = {
  northgate: { mix: [["house", 9], ["apartments", 2], ["mall", 0.3]], must: ["school", "clinic", "fire"], vacant: 0.24, park: 0.1, tall: 0.8 },
  university: { mix: [["apartments", 4], ["house", 2], ["office", 2], ["tower", 1]], must: ["university", "school", "transit", "clinic", "school"], vacant: 0.14, park: 0.16, tall: 0.9 },
  innovation: { mix: [["techpark", 3], ["office", 4], ["apartments", 2], ["house", 1]], must: ["techpark", "techpark", "police", "school"], vacant: 0.3, park: 0.1, tall: 0.9 },
  oldtown: { mix: [["apartments", 7], ["house", 3], ["office", 2], ["mall", 0.5]], must: ["government", "hospital", "school", "transit", "police", "fire"], vacant: 0.07, park: 0.12, tall: 0.75 },
  downtown: { mix: [["skyscraper", 5], ["office", 5], ["tower", 3], ["mall", 0.8]], must: ["government", "transit", "clinic", "skyscraper", "skyscraper", "skyscraper"], vacant: 0.08, park: 0.09, tall: 1.1 },
  harbor: { mix: [["warehouse", 6], ["factory", 2], ["apartments", 2], ["office", 1]], must: ["fire", "clinic", "warehouse"], vacant: 0.2, park: 0.04, tall: 0.9 },
  greenbank: { mix: [["apartments", 6], ["tower", 4], ["mall", 0.6], ["house", 1]], must: ["school", "school", "clinic", "transit", "hospital"], vacant: 0.13, park: 0.14, tall: 1 },
  arts: { mix: [["apartments", 4], ["office", 3], ["mall", 2], ["tower", 2]], must: ["mall", "transit", "school", "police"], vacant: 0.12, park: 0.12, tall: 0.95 },
  ironworks: { mix: [["factory", 7], ["warehouse", 4], ["house", 1]], must: ["powerplant", "recycling", "factory", "factory", "fire"], vacant: 0.2, park: 0.02, tall: 1 },
  southfield: { mix: [["house", 6], ["apartments", 4], ["tower", 0.5]], must: ["school", "clinic", "police", "transit", "school"], vacant: 0.22, park: 0.12, tall: 0.85 },
};

const cache = new Map<number, Layout>();
export function getLayout(seed: number): Layout {
  let layout = cache.get(seed);
  if (!layout) {
    if (cache.size > 8) cache.clear();
    // A few seeds leave no room for a mandatory facility. They move on to the next variation.
    for (let attempt = 0; !layout; attempt++) layout = generate(seed, attempt) ?? undefined;
    cache.set(seed, layout);
  }
  return layout;
}

function generate(seed: number, attempt: number): Layout | null {
  const r = rng(seed + attempt * 104729);
  const cells = new Uint8Array(W * D);
  const districtOf = new Uint8Array(W * D);
  const p1 = r.range(0, 6.28), p2 = r.range(0, 6.28);
  const river = (x: number) => {
    const mid = 44 + 2.6 * Math.sin(x * 0.055 + p1) + 1.1 * Math.sin(x * 0.13 + p2);
    const half = 3.5 + 0.5 * Math.sin(x * 0.09 + p2);
    return { top: mid - half, bottom: mid + half };
  };
  let top = D, bottom = 0;
  for (let x = 0; x <= W; x++) {
    top = Math.min(top, river(x).top);
    bottom = Math.max(bottom, river(x).bottom);
  }

  // Streets: an embankment avenue on each side of the river, then parallel streets outwards.
  const roads: RoadLine[] = [];
  const north: RoadLine[] = [], south: RoadLine[] = [];
  const line = (axis: "x" | "z", pos: number, width: number, from: number, to: number): RoadLine => ({ axis, pos, width, from, to });
  let z = Math.floor(top) - 4;
  for (let i = 0; z >= 2; i++) {
    north.push(line("x", z, i === 0 || i === 2 ? 2 : 1, 0, W));
    z -= r.int(7, 8) + (i === 1 ? 2 : 1);
  }
  z = Math.ceil(bottom) + 2;
  for (let i = 0; z <= D - 4; i++) {
    const width = i === 0 || i === 2 ? 2 : 1;
    south.push(line("x", z, width, 0, W));
    z += r.int(7, 8) + width;
  }
  const zMin = north.at(-1)!.pos, zMax = south.at(-1)!.pos + south.at(-1)!.width;
  const cols: RoadLine[] = [];
  let x = r.int(2, 3);
  for (let i = 0; x <= W - 4; i++) {
    const width = i % 3 === 1 ? 2 : 1;
    cols.push(line("z", x, width, zMin, zMax));
    x += r.int(7, 9) + width;
  }
  roads.push(...north, ...south, ...cols);
  for (const l of [...north, ...south]) { l.from = cols[0].pos; l.to = cols.at(-1)!.pos + cols.at(-1)!.width; }

  for (let i = 0; i < W; i++) {
    const { top: a, bottom: b } = river(i + 0.5);
    for (let j = 0; j < D; j++) {
      const y = j + 0.5;
      if (y > a - 0.55 && y < b + 0.55) cells[at(i, j)] = Cell.Water;
      else if (y > north[0].pos && y < south[0].pos + 1) cells[at(i, j)] = y > a - 2.1 && y < b + 2.1 ? Cell.Promenade : Cell.Park;
    }
  }
  const bridges: Bridge[] = [];
  for (const l of roads)
    for (let a = l.from; a < l.to; a++)
      for (let k = 0; k < l.width; k++) {
        const cx = l.axis === "x" ? a : l.pos + k, cz = l.axis === "x" ? l.pos + k : a;
        const between = l.axis === "z" && cz > north[0].pos + 1 && cz < south[0].pos;
        if (between && l.width === 1) continue; // only avenues cross the river
        cells[at(cx, cz)] = cells[at(cx, cz)] === Cell.Water ? Cell.Bridge : Cell.Road;
      }
  for (const l of cols)
    if (l.width === 2) {
      const a = river(l.pos + 1);
      bridges.push({ x: l.pos, w: 2, from: a.top - 1.4, to: a.bottom + 1.4 });
    }

  // Districts follow avenues so that borders never cut a block.
  const col3 = [cols[Math.round(cols.length / 3)].pos, cols[Math.round((cols.length * 2) / 3)].pos];
  const col2 = [cols[Math.floor(cols.length / 2)].pos];
  const splitAt = (lines: RoadLine[]) => lines[lines.length > 3 ? 2 : 1].pos;
  const nSplit = splitAt(north), sSplit = splitAt(south);
  const band = (cx: number, stops: number[]) => stops.filter((s) => cx >= s).length;
  for (let j = 0; j < D; j++)
    for (let i = 0; i < W; i++) {
      const mid = river(i + 0.5);
      const isNorth = j + 0.5 < (mid.top + mid.bottom) / 2;
      districtOf[at(i, j)] = isNorth
        ? j < nSplit ? band(i, col3) : 3 + band(i, col2)
        : j < sSplit ? 5 + band(i, col3) : 8 + band(i, col2);
    }

  // Blocks between consecutive streets.
  const buildings: Building[] = [];
  const queue = DISTRICT_IDS.map((id) => [...PROFILE[id].must]);
  const blocks: (Rect & { district: number; key: string })[] = [];
  const spans = (lines: RoadLine[]) => {
    const s = lines.toSorted((a, b) => a.pos - b.pos);
    return s.slice(1).map((l, i) => ({ from: s[i].pos + s[i].width, to: l.pos }));
  };
  const xs = spans(cols);
  for (const [side, lines] of [["n", north], ["s", south]] as const)
    spans(lines).forEach((v, j) =>
      xs.forEach((h, i) => {
        const block = { x: h.from, z: v.from, w: h.to - h.from, d: v.to - v.from };
        blocks.push({ ...block, district: districtOf[at(block.x, block.z)], key: `${side}${j}-${i}` });
      }),
    );
  r.shuffle(blocks);
  const covered = new Set<string>();
  for (const b of blocks) {
    const profile = PROFILE[DISTRICT_IDS[b.district]];
    for (let j = b.z; j < b.z + b.d; j++) for (let i = b.x; i < b.x + b.w; i++) covered.add(i + "," + j);
    if (!queue[b.district].length && r.next() < profile.park) {
      const type = r.next() < 0.25 && profile.tall > 0.9 ? Cell.Plaza : Cell.Park;
      for (let j = b.z; j < b.z + b.d; j++) for (let i = b.x; i < b.x + b.w; i++) cells[at(i, j)] = type;
      continue;
    }
    const rows = b.d >= 6 ? [Math.floor(b.d / 2), Math.ceil(b.d / 2)] : [b.d];
    let rz = b.z;
    rows.forEach((depth, row) => {
      let cx = b.x, slot = 0;
      const end = b.x + b.w;
      while (cx < end) {
        const left = end - cx;
        const pending = queue[b.district].findIndex((k) => CATALOG[k].size[0] <= left && CATALOG[k].size[1] <= depth);
        let kind: Kind;
        if (pending >= 0) kind = queue[b.district].splice(pending, 1)[0];
        else {
          if (r.next() < profile.vacant) { cx += Math.min(left, r.int(3, 5)); continue; }
          const fits = profile.mix.filter(([k]) => CATALOG[k].size[0] <= left && CATALOG[k].size[1] <= depth);
          if (!fits.length) break;
          let roll = r.next() * fits.reduce((s, [, n]) => s + n, 0);
          kind = fits.find(([, n]) => (roll -= n) <= 0)?.[0] ?? fits[0][0];
        }
        const s = CATALOG[kind];
        const w = Math.min(left, s.size[0]), d = Math.min(depth, s.size[1]);
        const z0 = row === 0 ? rz : rz + depth - d;
        const centre = 1 - Math.min(1, Math.hypot(cx - 56, rz - 30) / 60);
        const height = (s.height[0] + r.next() * (s.height[1] - s.height[0])) * profile.tall * (0.82 + 0.35 * centre);
        buildings.push({
          id: `b-${b.key}-${row}${slot++}`, kind, x: cx, z: z0, w, d, rot: row === 0 && rows.length > 1 ? 2 : 0,
          district: b.district, height: Math.round(height * 100) / 100, variant: r.int(0, 3), seed: r.int(0, 9999),
        });
        // The strip between the two rows becomes a courtyard or parking.
        for (let j = rz; j < rz + depth; j++)
          for (let i = cx; i < cx + w; i++)
            if (j < z0 || j >= z0 + d) cells[at(i, j)] = s.category === "business" ? Cell.Parking : Cell.Yard;
        cx += w;
      }
      rz += depth;
    });
  }
  if (queue.flat().length) {
    if (attempt > 40) throw new Error("No layout for seed " + seed);
    return null;
  }

  const districts = DISTRICT_IDS.map((id, index): District => {
    let sx = 0, sz = 0, n = 0, area = 0, count = 0;
    const rects: Rect[] = [];
    for (let j = 0; j < D; j++) {
      let from = -1;
      for (let i = 0; i <= W; i++) {
        const mine = i < W && districtOf[at(i, j)] === index && cells[at(i, j)] !== Cell.Water && cells[at(i, j)] !== Cell.Bridge;
        if (mine) {
          if (from < 0) from = i;
          const c = cells[at(i, j)];
          area++;
          if (c === Cell.Road) count++;
          if (covered.has(i + "," + j)) { sx += i + 0.5; sz += j + 0.5; n++; }
        } else if (from >= 0) {
          const last = rects.find((q) => q.x === from && q.w === i - from && q.z + q.d === j);
          if (last) last.d++;
          else rects.push({ x: from, z: j, w: i - from, d: 1 });
          from = -1;
        }
      }
    }
    return { id, x: sx / n, z: sz / n, area, roads: count, rects };
  });

  const trees: Layout["trees"] = [];
  for (let j = 0; j < D; j++)
    for (let i = 0; i < W; i++) {
      const c = cells[at(i, j)];
      const n = c === Cell.Park ? 0.85 : c === Cell.Yard ? 0.4 : c === Cell.Promenade ? 0.3 : c === Cell.Plaza ? 0.18 : 0;
      if (hash01(seed, i, j, 1) < n)
        trees.push({ x: i + 0.2 + 0.6 * hash01(seed, i, j, 2), z: j + 0.2 + 0.6 * hash01(seed, i, j, 3), s: 0.6 + 0.6 * hash01(seed, i, j, 4) });
    }

  const avenues = cols.filter((c) => c.width === 2);
  const loop = (id: string, a: RoadLine, b: RoadLine, c: RoadLine, d: RoadLine) => ({
    id, points: [[a.pos + a.width / 2, c.pos + c.width / 2], [b.pos + b.width / 2, c.pos + c.width / 2], [b.pos + b.width / 2, d.pos + d.width / 2], [a.pos + a.width / 2, d.pos + d.width / 2]] as [number, number][],
  });
  const routes = [
    loop("A", avenues[0], avenues.at(-1)!, north[0], south[0]),
    loop("B", avenues[0], avenues[1], north[Math.min(2, north.length - 1)], south[Math.min(2, south.length - 1)]),
    loop("C", avenues[1], avenues.at(-1)!, north.at(-1)!, south[Math.min(1, south.length - 1)]),
  ];
  return { seed, cells, districtOf, buildings, roads, bridges, districts, routes, trees, river };
}
