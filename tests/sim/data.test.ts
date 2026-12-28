import { describe, expect, it } from "vitest";
import { DataError, metaSchema, monthOf, parseCsv, parseFile, parseGeo } from "@/lib/datasets";
import { backtest, backtestConfig, fingerprint, mae, rmse } from "@/sim/validation";

const code = (fn: () => unknown) => { try { fn(); } catch (e) { return e instanceof DataError ? [e.code, e.line] : e; } return null; };
describe("Import of open data", () => {
  it("reads CSV with different separators and number formats", () => {
    expect(parseCsv("date,indicator,value,unit\n2020,test,\"1,5\",people\n2019-06,test,1,people\n")).toEqual([{ indicator: "test", unit: "people", points: [{ month: monthOf("2019-06"), value: 1 }, { month: monthOf("2020"), value: 1.5 }] }]);
    expect(parseCsv("unit;value;indicator;date\r\n%;4,8;unemployment;2021\r\n")[0].points[0].value).toBe(4.8);
    expect(monthOf("2027-01")).toBe(0);
  });
  it("names the wrong line instead of guessing", () => {
    expect(code(() => parseCsv("date,value\n2020,1"))).toEqual(["columns", 1]);
    expect(code(() => parseCsv("date,indicator,value,unit\n2020,a,,x"))).toEqual(["number", 2]);
    expect(code(() => parseCsv("date,indicator,value,unit\n2020,a,1,x\n20-20,a,1,x"))).toEqual(["date", 3]);
    expect(code(() => parseCsv("date,indicator,value,unit\n2020,a,1,x\n2020,a,2,x"))).toEqual(["duplicate", 3]);
    expect(code(() => parseCsv("date,indicator,value,unit\n2020,a,1,x\n2021,a,2,y"))).toEqual(["units", 3]);
  });
  it("reads JSON rows and GeoJSON and checks coordinates", () => {
    const r = parseFile("a.json", JSON.stringify({ metadata: { title: "T", year: 2020, extra: "x" }, rows: [{ date: 2020, indicator: "a", value: 1, unit: "x" }] }));
    expect(r.content.kind).toBe("series"); expect(r.meta).toEqual({ title: "T", year: "2020" });
    const point = (c: unknown) => ({ type: "FeatureCollection", features: [{ type: "Feature", properties: {}, geometry: { type: "Point", coordinates: c } }] });
    expect(parseGeo(point([67.5, 47.9])).features).toHaveLength(1);
    expect(code(() => parseGeo(point([470, 67])))).toEqual(["coordinates", 1]);
    expect(code(() => parseFile("a.json", "{"))).toEqual(["format", 0]);
  });
  it("requires complete metadata", () => {
    const meta = { title: "T", source: "S", url: "", year: "2019-2023", coverage: "City", units: "people", updated: "2024-05", licence: "CC BY 4.0", limitations: "Rounded" };
    expect(metaSchema.safeParse(meta).success).toBe(true);
    for (const k of ["source", "year", "coverage", "units", "updated", "limitations"]) expect(metaSchema.safeParse({ ...meta, [k]: "" }).success, k).toBe(false);
    expect(metaSchema.safeParse({ ...meta, url: "javascript:alert(1)" }).success).toBe(false);
  });
});
describe("Quality of forecasts", () => {
  it("computes MAE and RMSE", () => { expect(mae([1, 2, 3], [2, 2, 1])).toBeCloseTo(1); expect(rmse([1, 2, 3], [2, 2, 1])).toBeCloseTo(Math.sqrt(5 / 3)); expect(() => mae([1], [])).toThrow(); });
  it("hides the check period from every method", () => {
    const line = Array.from({ length: 12 }, (_, i) => ({ month: i * 12 - 144, value: 100 + 5 * i })), config = backtestConfig("population", 3);
    const a = backtest(line, config), b = backtest(line.map((p, i) => (i > 8 ? { ...p, value: 999 } : p)), config);
    for (const r of a.results) expect(b.results.find((x) => x.id === r.id)!.forecast).toEqual(r.forecast);
    expect(a.results.find((r) => r.id === "linear")!.rmse).toBeCloseTo(0);
    expect(a.results.find((r) => r.id === "naive")).toMatchObject({ mae: 10, skill: 0 });
    expect(() => backtest(line.slice(0, 3), config)).toThrow();
  });
  it("repeats with the same configuration", () => { const p = [3, 5, 4, 6, 8, 7].map((value, i) => ({ month: i - 60, value })), c = backtestConfig("gdp", 2); expect(backtest(p, c)).toEqual(backtest(p, c)); expect(fingerprint(p)).not.toBe(fingerprint(p.slice(1))); });
});
