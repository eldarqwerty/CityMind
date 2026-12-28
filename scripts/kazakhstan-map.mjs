/**
 * Builds public/data/kazakhstan.json from Natural Earth 1:10m (public domain).
 * Usage: node scripts/kazakhstan-map.mjs <directory with the downloaded ne_10m_*.json files>
 * Only geometry and official names are taken. Population estimates of the source are left out on purpose.
 */
import { readFileSync, writeFileSync } from "node:fs";

const dir = process.argv[2], read = (n) => JSON.parse(readFileSync(`${dir}/${n}.json`, "utf8")).features;
const BOX = [46, 40, 88, 56];
const low = (p) => Object.fromEntries(Object.entries(p).map(([k, v]) => [k.toLowerCase(), v]));
const round = ([x, y]) => [Math.round(x * 1000) / 1000, Math.round(y * 1000) / 1000];
/** Douglas–Peucker */
function thin(line, eps) {
  if (line.length < 3) return line;
  const [a, b] = [line[0], line.at(-1)], dx = b[0] - a[0], dy = b[1] - a[1], len = Math.hypot(dx, dy);
  let far = 0, at = 0;
  for (let i = 1; i < line.length - 1; i++) { const d = len ? Math.abs(dy * (line[i][0] - a[0]) - dx * (line[i][1] - a[1])) / len : Math.hypot(line[i][0] - a[0], line[i][1] - a[1]); if (d > far) { far = d; at = i; } }
  return far <= eps ? [a, b] : [...thin(line.slice(0, at + 1), eps).slice(0, -1), ...thin(line.slice(at), eps)];
}
const ring = (r, eps) => { const half = Math.floor(r.length / 2); return [...thin(r.slice(0, half + 1), eps).slice(0, -1), ...thin(r.slice(half), eps)].map(round); };
const polygons = (g) => (g.type === "Polygon" ? [g.coordinates] : g.type === "MultiPolygon" ? g.coordinates : []);
const lines = (g) => (g.type === "LineString" ? [g.coordinates] : g.type === "MultiLineString" ? g.coordinates : []);
const inBox = ([x, y]) => x > BOX[0] && x < BOX[2] && y > BOX[1] && y < BOX[3];
const inside = ([x, y], poly) => { let hit = false; for (const r of poly) for (let i = 0, j = r.length - 1; i < r.length; j = i++) if (r[i][1] > y !== r[j][1] > y && x < ((r[j][0] - r[i][0]) * (y - r[i][1])) / (r[j][1] - r[i][1]) + r[i][0]) hit = !hit; return hit; };

const country = read("ne_10m_admin_0_countries").find((f) => low(f.properties).adm0_a3 === "KAZ"), land = polygons(country.geometry);
const inKz = (p) => land.some((poly) => inside(p, poly));
const features = [];
const add = (layer, type, coordinates, props = {}) => features.push({ type: "Feature", properties: { layer, ...props }, geometry: { type, coordinates } });
/** Parts of a line inside the country */
const cut = (line) => { const out = []; let now = []; for (const p of line) { if (inBox(p) && inKz(p)) now.push(p); else { if (now.length > 1) out.push(now); now = []; } } if (now.length > 1) out.push(now); return out; };

add("country", "MultiPolygon", land.filter((p) => p[0].length > 20).map((p) => p.map((r) => ring(r, 0.012))));
for (const f of read("ne_10m_admin_1_states_provinces")) { const p = low(f.properties); if (p.adm0_a3 === "KAZ") add("region", "MultiPolygon", polygons(f.geometry).filter((q) => q[0].length > 12).map((q) => q.map((r) => ring(r, 0.015))), { name: p.name_en ?? p.name }); }
for (const f of read("ne_10m_lakes")) for (const p of polygons(f.geometry)) if (p[0].some((c) => inBox(c) && inKz(c))) add("lake", "Polygon", p.map((r) => ring(r, 0.01)), { name: low(f.properties).name_en ?? low(f.properties).name });
for (const [file, layer, eps] of [["ne_10m_rivers_lake_centerlines", "river", 0.012], ["ne_10m_railroads", "rail", 0.008], ["ne_10m_roads", "road", 0.008]]) for (const f of read(file)) for (const l of lines(f.geometry)) if (l.some(inBox)) for (const part of cut(l)) add(layer, "LineString", thin(part, eps).map(round));
for (const f of read("ne_10m_urban_areas")) for (const p of polygons(f.geometry)) if (inBox(p[0][0]) && inKz(p[0][0])) add("urban", "Polygon", p.map((r) => ring(r, 0.002)));
const wanted = ["Satpayev", "Zhezkazgan", "Astana", "Almaty", "Karaganda"], places = read("ne_10m_populated_places_simple").map((f) => ({ ...low(f.properties), at: f.geometry.coordinates })).filter((p) => p.adm0_a3 === "KAZ");
for (const p of places) add("place", "Point", round(p.at), { name: p.name, ascii: p.nameascii, region: p.adm1name, capital: !!p.adm0cap });
writeFileSync("public/data/kazakhstan.json", JSON.stringify({ type: "FeatureCollection", metadata: { source: "Natural Earth 1:10m, version 5.2.0-pre", url: "https://www.naturalearthdata.com", licence: "Public domain" }, features }));
const count = {}; for (const f of features) count[f.properties.layer] = (count[f.properties.layer] ?? 0) + 1;
console.log(count, places.map((p) => p.name).join(", "), "\nmissing:", wanted.filter((w) => !places.some((p) => p.name === w || p.nameascii === w)));
