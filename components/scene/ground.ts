import { at, Cell, D, W, type Layout, type Rect } from "@/sim/layout";
import { hash01 } from "@/sim/rng";

/** Paints streets, pavements, parks and squares from the cell grid. Used as the 3D ground texture and as the 2D map. */
export function paintGround(layout: Layout, px: number, builtRoads: Rect[] = []): HTMLCanvasElement {
  const canvas = document.createElement("canvas");
  canvas.width = W * px;
  canvas.height = D * px;
  const g = canvas.getContext("2d")!;
  const { cells, seed } = layout;
  const base: Record<number, string> = {
    [Cell.Land]: "#8c977c", [Cell.Road]: "#454c55", [Cell.Water]: "#c9c1ae", [Cell.Park]: "#6b9a58", [Cell.Plaza]: "#cbc3b4",
    [Cell.Promenade]: "#d2c8b2", [Cell.Yard]: "#87a06f", [Cell.Bridge]: "#c9c1ae", [Cell.Parking]: "#6f767d",
  };
  for (let z = 0; z < D; z++)
    for (let x = 0; x < W; x++) {
      g.fillStyle = base[cells[at(x, z)]];
      g.fillRect(x * px, z * px, px, px);
      const c = cells[at(x, z)];
      const k = hash01(seed, x, z, 9);
      if (c === Cell.Land || c === Cell.Park || c === Cell.Yard) {
        g.fillStyle = k > 0.5 ? "rgba(255,255,220,.05)" : "rgba(20,50,20,.07)";
        g.fillRect(x * px, z * px, px, px);
      } else if (c === Cell.Plaza || c === Cell.Promenade) {
        g.strokeStyle = "rgba(90,80,60,.16)";
        g.lineWidth = 1;
        g.strokeRect(x * px + 0.5, z * px + 0.5, px / 2, px / 2);
        g.strokeRect((x + 0.5) * px + 0.5, (z + 0.5) * px + 0.5, px / 2, px / 2);
      } else if (c === Cell.Parking) {
        g.fillStyle = "rgba(255,255,255,.35)";
        for (let i = 0; i < 3; i++) g.fillRect((x + i / 3) * px, (z + 0.1) * px, Math.max(1, px * 0.04), px * 0.5);
      }
    }
  // Winding paths make parks readable from above
  g.strokeStyle = "rgba(226,214,184,.75)";
  g.lineWidth = px * 0.22;
  for (let z = 0; z < D; z++)
    for (let x = 0; x < W - 1; x++)
      if (cells[at(x, z)] === Cell.Park && cells[at(x + 1, z)] === Cell.Park && (z % 5 === 3)) {
        g.beginPath();
        const y = (v: number) => (z + 0.5 + 0.7 * Math.sin(v * 0.7)) * px;
        g.moveTo(x * px, y(x)); g.lineTo((x + 1.05) * px, y(x + 1.05)); g.stroke();
      }

  const line = Math.max(1, px * 0.055);
  const street = (x: number, z: number, w: number, d: number, wide: boolean, along: "x" | "z") => {
    const curb = 0.13;
    g.fillStyle = "#b9b6ad";
    g.fillRect(x * px, z * px, w * px, d * px);
    g.fillStyle = "#414851";
    if (along === "x") g.fillRect(x * px, (z + curb) * px, w * px, (d - 2 * curb) * px);
    else g.fillRect((x + curb) * px, z * px, (w - 2 * curb) * px, d * px);
    g.strokeStyle = wide ? "rgba(246,208,110,.85)" : "rgba(240,240,235,.6)";
    g.lineWidth = line;
    g.setLineDash(wide ? [] : [px * 0.35, px * 0.3]);
    g.beginPath();
    if (along === "x") { g.moveTo(x * px, (z + d / 2) * px); g.lineTo((x + w) * px, (z + d / 2) * px); }
    else { g.moveTo((x + w / 2) * px, z * px); g.lineTo((x + w / 2) * px, (z + d) * px); }
    g.stroke();
    if (wide) {
      g.strokeStyle = "rgba(240,240,235,.55)";
      g.setLineDash([px * 0.35, px * 0.35]);
      for (const o of [0.27, 0.73]) {
        g.beginPath();
        if (along === "x") { g.moveTo(x * px, (z + d * o) * px); g.lineTo((x + w) * px, (z + d * o) * px); }
        else { g.moveTo((x + w * o) * px, z * px); g.lineTo((x + w * o) * px, (z + d) * px); }
        g.stroke();
      }
    }
    g.setLineDash([]);
  };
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
      g.fillRect((v.pos + 0.13) * px, h.pos * px, (v.width - 0.26) * px, h.width * px);
      g.fillRect(v.pos * px, (h.pos + 0.13) * px, v.width * px, (h.width - 0.26) * px);
      g.fillStyle = "rgba(240,240,235,.7)";
      const n = v.width * 5;
      for (let i = 1; i < n; i++) {
        const o = v.pos + 0.1 + ((v.width - 0.2) * i) / n;
        g.fillRect(o * px, (h.pos + 0.02) * px, px * 0.07, px * 0.1);
        g.fillRect(o * px, (h.pos + h.width - 0.12) * px, px * 0.07, px * 0.1);
      }
      const m = h.width * 5;
      for (let i = 1; i < m; i++) {
        const o = h.pos + 0.1 + ((h.width - 0.2) * i) / m;
        g.fillRect((v.pos + 0.02) * px, o * px, px * 0.1, px * 0.07);
        g.fillRect((v.pos + v.width - 0.12) * px, o * px, px * 0.1, px * 0.07);
      }
    }
  for (const q of builtRoads) street(q.x, q.z, q.w, q.d, false, q.w >= q.d ? "x" : "z");
  return canvas;
}
