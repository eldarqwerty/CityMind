import type { Plot } from "@/sim/land";
import { at, Cell, D, inside, W, type Layout, type Rect } from "@/sim/layout";
import { groundsOf, lotBays } from "./grounds";

/** Tools that draw in cells. */
function painter(g: CanvasRenderingContext2D, px: number) {
  // Edges lie exactly between two texels, so the shader of the ground can show them sharp at any distance
  const rect = (x: number, z: number, w: number, d: number) => {
    const x0 = Math.round(x * px), z0 = Math.round(z * px);
    g.fillRect(x0, z0, Math.max(1, Math.round((x + w) * px) - x0), Math.max(1, Math.round((z + d) * px) - z0));
  };
  const street = (x: number, z: number, w: number, d: number, wide: boolean, along: "x" | "z") => {
    const curb = 0.13, length = along === "x" ? w : d, across = along === "x" ? d : w;
    /** Line along the street at a share of its width, dashed or solid. */
    const line = (at: number, dash: number, gap: number) => {
      const step = dash ? dash + gap : length;
      for (let s = 0; s < length - 0.01; s += step) {
        const l = Math.min(dash || length, length - s), side = across * at - 0.0275;
        if (along === "x") rect(x + s, z + side, l, 0.055); else rect(x + side, z + s, 0.055, l);
      }
    };
    g.fillStyle = "#b9b6ad";
    rect(x, z, w, d);
    g.fillStyle = "#414851";
    if (along === "x") rect(x, z + curb, w, d - 2 * curb); else rect(x + curb, z, w - 2 * curb, d);
    g.fillStyle = wide ? "rgba(246,208,110,.85)" : "rgba(240,240,235,.6)";
    line(0.5, wide ? 0 : 0.35, 0.3);
    if (wide) { g.fillStyle = "rgba(240,240,235,.55)"; line(0.27, 0.35, 0.35); line(0.73, 0.35, 0.35); }
  };
  return { rect, street };
}

/** All plots around the city share one picture. Each has a square of this many cells in it, five in a row. */
export const TILE = 13, ROW = 5;
export const tileOf = (p: Plot) => ({ x: (p.id % ROW) * TILE, z: Math.floor(p.id / ROW) * TILE });
export function paintPlots(plots: Plot[], px: number, roads: Rect[]): HTMLCanvasElement {
  const canvas = document.createElement("canvas");
  canvas.width = ROW * TILE * px;
  canvas.height = Math.ceil(plots.length / ROW) * TILE * px;
  const g = canvas.getContext("2d")!, { street } = painter(g, px);
  g.fillStyle = "#8c977c";
  g.fillRect(0, 0, canvas.width, canvas.height);
  for (const p of plots) {
    const t = tileOf(p);
    g.save();
    g.beginPath(); g.rect(t.x * px, t.z * px, p.w * px, p.d * px); g.clip();
    for (const q of roads) if (q.x < p.x + p.w && p.x < q.x + q.w && q.z < p.z + p.d && p.z < q.z + q.d) street(q.x - p.x + t.x, q.z - p.z + t.z, q.w, q.d, false, q.w >= q.d ? "x" : "z");
    g.restore();
  }
  return canvas;
}

/** Paints streets, pavements, parks and squares from the cell grid. Used as the 3D ground texture and as the 2D map. */
export function paintGround(layout: Layout, px: number, builtRoads: Rect[] = []): HTMLCanvasElement {
  const canvas = document.createElement("canvas");
  canvas.width = W * px;
  canvas.height = D * px;
  const g = canvas.getContext("2d")!;
  const { cells } = layout;
  const base: Record<number, string> = {
    [Cell.Land]: "#8c977c", [Cell.Road]: "#454c55", [Cell.Water]: "#c9c1ae", [Cell.Park]: "#6b9a58", [Cell.Plaza]: "#cbc3b4",
    [Cell.Promenade]: "#d2c8b2", [Cell.Yard]: "#87a06f", [Cell.Bridge]: "#c9c1ae", [Cell.Parking]: "#6f767d",
  };
  for (let z = 0; z < D; z++)
    for (let x = 0; x < W; x++) {
      g.fillStyle = base[cells[at(x, z)]];
      g.fillRect(x * px, z * px, px, px);
      const c = cells[at(x, z)];
      if (c === Cell.Plaza || c === Cell.Promenade) {
        g.strokeStyle = "rgba(90,80,60,.16)";
        g.lineWidth = 1;
        g.strokeRect(x * px + 0.5, z * px + 0.5, px / 2, px / 2);
        g.strokeRect((x + 0.5) * px + 0.5, (z + 0.5) * px + 0.5, px / 2, px / 2);
      }
    }
  // Courtyards with cars and their drives are one piece of asphalt with a kerb
  const { drives, lots, fair, square, playgrounds } = groundsOf(layout), hard = (x: number, z: number) => inside(x, z) && (cells[at(x, z)] === Cell.Parking || drives.has(at(x, z)));
  for (let z = 0; z < D; z++) for (let x = 0; x < W; x++) if (hard(x, z)) {
    const t = Math.max(1, Math.round(px * 0.07));
    g.fillStyle = "#c2bfb6"; g.fillRect(x * px, z * px, px, px);
    const l = hard(x - 1, z) ? 0 : t, r = hard(x + 1, z) ? 0 : t, u = hard(x, z - 1) ? 0 : t, o = hard(x, z + 1) || (inside(x, z + 1) && cells[at(x, z + 1)] === Cell.Road) ? 0 : t;
    g.fillStyle = "#4b525a"; g.fillRect(x * px + l, z * px + u, px - l - r, px - u - o);
    if (cells[at(x, z)] === Cell.Parking) { g.fillStyle = "rgba(240,240,235,.75)"; for (let i = 0; i < 4; i++) g.fillRect(Math.round((x + i / 3) * px - (i === 3 ? px * 0.04 : 0)), Math.round((z + 0.1) * px), Math.max(1, Math.round(px * 0.04)), Math.round(px * 0.52)); }
  }
  // Winding paths make parks readable from above
  g.strokeStyle = "rgba(226,214,184,.75)";
  g.lineWidth = px * 0.22;
  for (let z = 0; z < D; z++)
    for (let x = 0; x < W - 1; x++)
      if (cells[at(x, z)] === Cell.Park && cells[at(x + 1, z)] === Cell.Park && z % 5 === 3 && ![fair, square, ...playgrounds].some((r) => r && x >= r.x - 1 && x <= r.x + r.w && z >= r.z && z < r.z + r.d)) {
        g.beginPath();
        const y = (v: number) => (z + 0.5 + 0.7 * Math.sin(v * 0.7)) * px;
        g.moveTo(x * px, y(x)); g.lineTo((x + 1.05) * px, y(x + 1.05)); g.stroke();
      }

  const { rect, street } = painter(g, px);
  // Under their 3D shapes, and all there is of them on the 2D map
  for (const l of lots) {
    const w = l.dx ? 2 : 3, d = l.dx ? 3 : 2, cx = l.x + W / 2, cz = l.z + D / 2;
    g.fillStyle = "#4b525a"; rect(cx - w / 2, cz - d / 2, w, d);
    g.fillStyle = "rgba(240,240,235,.75)";
    for (const [x, z] of lotBays()) for (const s of [-1, 1]) { const a = x + s * 0.125; if (l.dx) rect(cx + z * l.dx - 0.23, cz - a * l.dx - 0.012, 0.46, 0.03); else rect(cx + a * l.dz - 0.012, cz + z * l.dz - 0.23, 0.03, 0.46); }
  }
  const disc = (x: number, z: number, r: number, color: string) => { g.fillStyle = color; g.beginPath(); g.arc(x * px, z * px, r * px, 0, Math.PI * 2); g.fill(); };
  if (square) { g.fillStyle = "#d3c8b3"; rect(square.x, square.z, square.w, square.d); const x = square.x + square.w / 2; disc(x, square.z + 1.55, 1.15, "#b98f76"); disc(x, square.z + 1.55, 0.8, "#2f6b45"); disc(x, square.z + square.d - 1.9, 0.9, "#9cc7dc"); }
  if (fair) { const x = fair.x + fair.w / 2, z = fair.z + fair.d / 2; g.fillStyle = "#d8cdb8"; rect(x - 0.5, z, 1, fair.d / 2); disc(x, z + 0.55, 1, "#e0a13a"); disc(x, z + 0.55, 0.7, "#c8453b"); disc(fair.x + 1.42, fair.z + 0.95, 0.85, "#2f78c4"); disc(fair.x + fair.w - 1.02, fair.z + fair.d - 2, 0.8, "#8f5fb8"); }
  for (const p of playgrounds) { g.fillStyle = "#d8b27a"; rect(p.x + 1.55, p.z + 1.25, 1.25, 1.3); }
  const clipLand = (x: number, z: number) => cells[at(x, z)] === Cell.Road;
  for (const l of layout.roads) {
    // Streets are drawn as runs of road cells, so they stop at the river
    let from = -1;
    for (let a = l.from; a <= l.to; a++) {
      const ok = a < l.to && (l.axis === "x" ? clipLand(a, l.pos) : clipLand(l.pos, a));
      if (ok && from < 0) from = a;
      if (!ok && from >= 0) {
        if (l.axis === "x") street(from, l.pos, a - from, l.width, l.width > 1, "x");
        else street(l.pos, from, l.width, a - from, l.width > 1, "z");
        from = -1;
      }
    }
  }
  // Crossings
  const xs = layout.roads.filter((l) => l.axis === "z"), zs = layout.roads.filter((l) => l.axis === "x");
  for (const v of xs)
    for (const h of zs) {
      if (h.pos < v.from || h.pos >= v.to) continue;
      g.fillStyle = "#414851";
      rect((v.pos + 0.13), h.pos, (v.width - 0.26), h.width);
      rect(v.pos, (h.pos + 0.13), v.width, (h.width - 0.26));
      g.fillStyle = "rgba(240,240,235,.7)";
      const n = v.width * 5;
      for (let i = 1; i < n; i++) {
        const o = v.pos + 0.1 + ((v.width - 0.2) * i) / n;
        rect(o, (h.pos + 0.02), 0.07, 0.1);
        rect(o, (h.pos + h.width - 0.12), 0.07, 0.1);
      }
      const m = h.width * 5;
      for (let i = 1; i < m; i++) {
        const o = h.pos + 0.1 + ((h.width - 0.2) * i) / m;
        rect((v.pos + 0.02), o, 0.1, 0.07);
        rect((v.pos + v.width - 0.12), o, 0.1, 0.07);
      }
    }
  for (const q of builtRoads) street(q.x, q.z, q.w, q.d, false, q.w >= q.d ? "x" : "z");
  return canvas;
}
