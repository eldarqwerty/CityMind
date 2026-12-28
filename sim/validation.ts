import { CONFIG } from "./config";
import { createCity } from "./engine";
import { DEFAULT_SEED } from "./layout";
import { runStrategy, STRATEGY } from "./scenario";
import { col, type RowKey } from "./types";

export interface Observation { month: number; value: number }
const mean = (v: number[]) => v.reduce((a, b) => a + b, 0) / v.length;
const errors = (truth: number[], forecast: number[]) => { if (!truth.length || truth.length !== forecast.length) throw new Error("Series of equal length are required"); return truth.map((t, i) => forecast[i] - t); };
/** Mean absolute error in the units of the indicator. */
export const mae = (truth: number[], forecast: number[]) => mean(errors(truth, forecast).map(Math.abs));
/** Root mean squared error. Large misses weigh more than in MAE. */
export const rmse = (truth: number[], forecast: number[]) => Math.sqrt(mean(errors(truth, forecast).map((e) => e * e)));

/* Every method sees only the training part. */
type Method = (train: Observation[], months: number[], options: { key: RowKey; seed: number }) => number[];
export const METHODS = {
  /** the last known value stays */
  naive: (train, months) => months.map(() => train.at(-1)!.value),
  /** straight line through the first and the last point */
  drift: (train, months) => { const a = train[0], b = train.at(-1)!, slope = (b.value - a.value) / Math.max(1, b.month - a.month); return months.map((m) => b.value + slope * (m - b.month)); },
  /** least squares line */
  linear: (train, months) => { const x = mean(train.map((p) => p.month)), y = mean(train.map((p) => p.value)), d = train.reduce((a, p) => a + (p.month - x) ** 2, 0), slope = d ? train.reduce((a, p) => a + (p.month - x) * (p.value - y), 0) / d : 0; return months.map((m) => y + slope * (m - x)); },
  /** growth path of CityMind without decisions, applied to the last known value and not calibrated to the city */
  citymind: (train, months, { key, seed }) => { const last = train.at(-1)!, { rows } = runStrategy(createCity(seed), STRATEGY.get("baseline")!, months.at(-1)! - last.month), start = col(rows[0], key); return months.map((m) => (last.value * col(rows[m - last.month], key)) / (start || 1)); },
} satisfies Record<string, Method>;
export type MethodId = keyof typeof METHODS;
export interface BacktestConfig { model: number; seed: number; holdout: number; key: RowKey; methods: MethodId[] }
export const backtestConfig = (key: RowKey, holdout: number): BacktestConfig => ({ model: CONFIG.version, seed: DEFAULT_SEED, holdout, key, methods: Object.keys(METHODS) as MethodId[] });

/** The last `holdout` points are hidden, forecast and compared. Skill above 0 means better than the naive forecast. */
export function backtest(points: Observation[], config: BacktestConfig) {
  const sorted = points.toSorted((a, b) => a.month - b.month), split = sorted.length - config.holdout;
  if (config.holdout < 1 || split < 3) throw new Error("At least three training points and one check point are required");
  const train = sorted.slice(0, split), test = sorted.slice(split), months = test.map((p) => p.month), truth = test.map((p) => p.value);
  if (months.at(-1)! - train.at(-1)!.month > 360) throw new Error("The horizon is limited to 30 years");
  const base = rmse(truth, METHODS.naive(train, months));
  return {
    train, test,
    results: config.methods.map((id) => { const forecast = (METHODS[id] as Method)(train, months, config), e = rmse(truth, forecast); return { id, forecast, mae: mae(truth, forecast), rmse: e, skill: base ? 1 - e / base : null }; }).toSorted((a, b) => a.rmse - b.rmse),
  };
}
/** Short fingerprint of the data, so that a saved experiment can be repeated on the same series. */
export function fingerprint(points: Observation[]): string {
  let h = 0x811c9dc5;
  for (const c of JSON.stringify(points.map((p) => [p.month, p.value]))) h = Math.imul(h ^ c.charCodeAt(0), 0x01000193) >>> 0;
  return h.toString(16).padStart(8, "0");
}
