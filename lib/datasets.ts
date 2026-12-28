import { z } from "zod";

/** Cities of the experimental mode. Coordinates are place points of OpenStreetMap, checked in December 2026. */
export const KZ_CITIES = [
  { id: "satpayev", at: [67.531, 47.905], zoom: 10.2, place: null },
  { id: "zhezkazgan", at: [67.715, 47.804], zoom: 10.2, place: "Zhezqazghan" },
  { id: "astana", at: [71.43, 51.128], zoom: 9.2, place: "Nur-Sultan" },
  { id: "almaty", at: [76.946, 43.236], zoom: 9.2, place: "Almaty" },
  { id: "karaganda", at: [73.103, 49.816], zoom: 9.4, place: "Qaraghandy" },
] as const;
export type KzCity = (typeof KZ_CITIES)[number]["id"];

/** Known indicators and their units. Another name is allowed and lands in the group "other". */
export const INDICATORS = {
  population: { group: "population", unit: "people" }, births: { group: "population", unit: "people" }, migration: { group: "population", unit: "people" },
  unemployment: { group: "economy", unit: "%" }, wage: { group: "economy", unit: "KZT" }, industry: { group: "economy", unit: "KZT" }, investment: { group: "economy", unit: "KZT" }, budget: { group: "economy", unit: "KZT" },
  emissions: { group: "environment", unit: "t" }, pm25: { group: "environment", unit: "µg/m³" }, pm10: { group: "environment", unit: "µg/m³" }, so2: { group: "environment", unit: "mg/m³" }, no2: { group: "environment", unit: "mg/m³" },
} as const;
export const groupOf = (indicator: string) => INDICATORS[indicator as keyof typeof INDICATORS]?.group ?? "other";

const text = (max: number) => z.string().trim().min(1).max(max);
/** Without a source, a year and limitations a file is not accepted. */
export const metaSchema = z.object({
  title: text(100), source: text(200), url: z.union([z.literal(""), z.url({ protocol: /^https?$/ }).max(400)]).default(""), year: z.string().trim().regex(/^\d{4}(\s*[-–]\s*\d{4})?$/), coverage: text(120), units: text(80),
  updated: z.string().trim().regex(/^\d{4}(-\d{2}(-\d{2})?)?$/), licence: text(120), limitations: text(600),
});
export type Meta = z.infer<typeof metaSchema>;
export const META_FIELDS = ["title", "source", "url", "year", "coverage", "units", "updated", "licence", "limitations"] as const satisfies (keyof Meta)[];
/** Month index counts from January 2027 like the simulator, so earlier dates are negative. */
export interface Point { month: number; value: number }
export interface Series { indicator: string; unit: string; points: Point[] }
export interface Geo { type: "FeatureCollection"; features: { type: "Feature"; properties: Record<string, unknown> | null; geometry: { type: string; coordinates: unknown } }[] }
export type Content = { kind: "geo"; geo: Geo } | { kind: "series"; series: Series[] };
export type Dataset = Content & { id: string; city: KzCity; meta: Meta; file: string; addedAt: string };
export class DataError extends Error { constructor(readonly code: "format" | "empty" | "columns" | "date" | "number" | "duplicate" | "units" | "coordinates" | "size", readonly line = 0) { super(code); } }

const MAX_ROWS = 20_000;
export function monthOf(raw: string): number {
  const m = /^(\d{4})(?:-(\d{2}))?(?:-\d{2})?$/.exec(raw.trim());
  if (!m || +m[1] < 1800 || +m[1] > 2100 || (m[2] && (+m[2] < 1 || +m[2] > 12))) throw new DataError("date");
  // A yearly value stands at January of its year
  return (+m[1] - 2027) * 12 + (m[2] ? +m[2] - 1 : 0);
}
function cells(line: string, separator: string): string[] {
  const out: string[] = []; let now = "", quoted = false;
  for (let i = 0; i < line.length; i++) { const c = line[i]; if (quoted) { if (c === '"' && line[i + 1] === '"') { now += '"'; i++; } else if (c === '"') quoted = false; else now += c; } else if (c === '"') quoted = true; else if (c === separator) { out.push(now); now = ""; } else now += c; }
  out.push(now);
  return out.map((x) => x.trim());
}
function collect(rows: { date: string; indicator: string; value: unknown; unit: string; line: number }[]): Series[] {
  if (!rows.length) throw new DataError("empty");
  if (rows.length > MAX_ROWS) throw new DataError("size");
  const all = new Map<string, Series>();
  for (const r of rows) {
    const value = typeof r.value === "number" ? r.value : typeof r.value === "string" && r.value.trim() ? Number(r.value.trim().replace(/[\s\u00a0]/g, "").replace(",", ".")) : NaN;
    if (!Number.isFinite(value)) throw new DataError("number", r.line);
    let month: number;
    try { month = monthOf(r.date); } catch { throw new DataError("date", r.line); }
    if (!r.indicator || r.indicator.length > 60 || !r.unit || r.unit.length > 40) throw new DataError("columns", r.line);
    const s = all.get(r.indicator) ?? { indicator: r.indicator, unit: r.unit, points: [] };
    if (s.unit !== r.unit) throw new DataError("units", r.line);
    if (s.points.some((p) => p.month === month)) throw new DataError("duplicate", r.line);
    s.points.push({ month, value });
    all.set(r.indicator, s);
  }
  return [...all.values()].map((s) => ({ ...s, points: s.points.toSorted((a, b) => a.month - b.month) }));
}
/** Columns: date, indicator, value, unit. The order is free, the separator is a comma, a semicolon or a tab. */
export function parseCsv(source: string): Series[] {
  const lines = source.replace(/^\uFEFF/, "").split(/\r?\n/);
  const head = lines[0] ?? "", separator = [";", "\t", ","].toSorted((a, b) => head.split(b).length - head.split(a).length)[0], names = cells(head, separator).map((x) => x.toLowerCase());
  const at = Object.fromEntries((["date", "indicator", "value", "unit"] as const).map((k) => [k, names.indexOf(k)]));
  if (Object.values(at).some((i) => i < 0)) throw new DataError("columns", 1);
  return collect(lines.slice(1).flatMap((l, i) => { if (!l.trim()) return []; const c = cells(l, separator); return [{ date: c[at.date] ?? "", indicator: c[at.indicator] ?? "", value: c[at.value], unit: c[at.unit] ?? "", line: i + 2 }]; }));
}
const rowSchema = z.object({ date: z.union([z.string(), z.number()]), indicator: z.string(), value: z.unknown(), unit: z.string() });
const GEOMETRY: Record<string, number> = { Point: 0, MultiPoint: 1, LineString: 1, MultiLineString: 2, Polygon: 2, MultiPolygon: 3 };
export function parseGeo(input: unknown): Geo {
  const r = z.object({ type: z.literal("FeatureCollection"), features: z.array(z.object({ type: z.literal("Feature"), properties: z.record(z.string(), z.unknown()).nullable().default(null), geometry: z.object({ type: z.string(), coordinates: z.unknown() }) })) }).safeParse(input);
  if (!r.success) throw new DataError("format");
  if (!r.data.features.length) throw new DataError("empty");
  if (r.data.features.length > MAX_ROWS) throw new DataError("size");
  const check = (c: unknown, depth: number): boolean => Array.isArray(c) && (depth ? c.length > 0 && c.every((x) => check(x, depth - 1)) : c.length >= 2 && Number.isFinite(c[0]) && Number.isFinite(c[1]) && Math.abs(c[0]) <= 180 && Math.abs(c[1]) <= 90);
  r.data.features.forEach((f, i) => { if (!(f.geometry.type in GEOMETRY)) throw new DataError("format", i + 1); if (!check(f.geometry.coordinates, GEOMETRY[f.geometry.type])) throw new DataError("coordinates", i + 1); });
  return r.data as Geo;
}
/** Recognises the file by its name and content. Metadata inside a JSON file only fills the form. */
export function parseFile(name: string, source: string): { content: Content; meta: Partial<Meta> } {
  if (source.length > 6_000_000) throw new DataError("size");
  if (/\.(csv|tsv|txt)$/i.test(name)) return { content: { kind: "series", series: parseCsv(source) }, meta: {} };
  let json: unknown;
  try { json = JSON.parse(source); } catch { throw new DataError("format"); }
  const object = json as { type?: string; metadata?: unknown; rows?: unknown } | null;
  const raw = z.record(z.string(), z.unknown()).safeParse(object?.metadata), meta = Object.fromEntries(META_FIELDS.flatMap((k) => (raw.success && ["string", "number"].includes(typeof raw.data[k]) ? [[k, String(raw.data[k]).slice(0, 600)]] : [])));
  if (object?.type === "FeatureCollection") return { content: { kind: "geo", geo: parseGeo(json) }, meta };
  const rows = z.array(rowSchema).safeParse(Array.isArray(json) ? json : object?.rows);
  if (!rows.success) throw new DataError("format");
  return { content: { kind: "series", series: collect(rows.data.map((r, i) => ({ ...r, date: String(r.date), line: i + 1 }))) }, meta };
}
export const TEMPLATE = "date,indicator,value,unit\r\n";
