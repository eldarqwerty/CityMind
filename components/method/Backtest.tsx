"use client";
import { useEffect, useMemo, useState } from "react";
import dynamic from "next/dynamic";
import Link from "next/link";
import { Download } from "lucide-react";
import { createCity } from "@/sim/engine";
import { runStrategy, STRATEGY } from "@/sim/scenario";
import { col, type RowKey } from "@/sim/types";
import { backtest, backtestConfig, fingerprint, type Observation } from "@/sim/validation";
import { download } from "@/lib/files";
import { useT } from "@/lib/i18n";
import { useLibrary } from "@/lib/library";
import { Button, cn, TableBox } from "../ui";

const TrendChart = dynamic(() => import("../ui/TrendChart"), { ssr: false, loading: () => <div className="h-[260px]" /> });
const COLOR = { naive: "#8494ab", drift: "#e07b39", linear: "#1ba784", citymind: "#c05fd1" };
/** A made-up series from the simulator itself. It proves that the check works and says nothing about a real city. */
const synthetic = (): Observation[] => runStrategy(createCity(31), STRATEGY.get("industrial")!, 180).rows.filter((_, i) => i % 12 === 0).map((r) => ({ month: r[0] - 192, value: col(r, "population") }));
/** The indicator of the model that corresponds to an imported one */
const KEY: Record<string, RowKey> = { population: "population", births: "population", unemployment: "unemployment", wage: "gdp", industry: "industry", investment: "gdp", budget: "revenue" };

export function Backtest() {
  const { t, f } = useT();
  const { list, load } = useLibrary();
  useEffect(() => { void load(); }, [load]);
  const [demo] = useState(synthetic);
  const options = [{ id: "demo", name: t("bt.demo"), points: demo, key: "population" as RowKey }, ...list.flatMap((d) => (d.kind === "series" ? d.series.filter((s) => s.points.length >= 4).map((s) => ({ id: d.id + s.indicator, name: `${t("kz." + d.city)}: ${t("ind." + s.indicator) === "ind." + s.indicator ? s.indicator : t("ind." + s.indicator)}, ${s.unit}`, points: s.points as Observation[], key: KEY[s.indicator] })) : []))];
  const [picked, setPicked] = useState("demo"), [holdout, setHoldout] = useState(4);
  const chosen = options.find((o) => o.id === picked) ?? options[0], hidden = Math.min(holdout, chosen.points.length - 3);
  const points = chosen.points, key = chosen.key;
  const config = useMemo(() => { const c = backtestConfig(key ?? "population", hidden); return key ? c : { ...c, methods: c.methods.filter((m) => m !== "citymind") }; }, [key, hidden]);
  const result = useMemo(() => { try { return backtest(points, config); } catch { return null; } }, [points, config]);
  const data = useMemo(() => result && [...result.train.map((p) => ({ month: p.month, truth: p.value })), ...result.test.map((p, i) => ({ month: p.month, truth: p.value, ...Object.fromEntries(result.results.map((r) => [r.id, r.forecast[i]])) }))] as unknown as ({ month: number } & Record<string, number>)[], [result]);
  const save = () => result && download("citymind-experiment.json", JSON.stringify({ config, data: { name: chosen.id === "demo" ? "synthetic" : chosen.name, fingerprint: fingerprint(points), points }, results: result.results }, null, 2), "application/json");
  return (
    <div data-backtest>
      <div className="flex flex-wrap items-end gap-3"><label className="grid gap-1 text-[13px] text-soft">{t("bt.series")}<select className="field w-auto max-w-80 text-ink" value={chosen.id} onChange={(e) => setPicked(e.target.value)}>{options.map((o) => <option key={o.id} value={o.id}>{o.name}</option>)}</select></label>
        <label className="grid gap-1 text-[13px] text-soft">{t("bt.holdout")}<input type="number" className="field num w-24 text-ink" min={1} max={points.length - 3} value={hidden} onChange={(e) => setHoldout(Math.max(1, Math.min(points.length - 3, Math.floor(+e.target.value) || 1)))} /></label><Button onClick={save}><Download size={15} />{t("bt.save")}</Button></div>
      <p className={cn("mt-2 text-[13px]", chosen.id === "demo" ? "text-warn" : "text-soft")}>{t(chosen.id === "demo" ? "bt.demoNote" : key ? "bt.realNote" : "bt.noModel")} <Link href="/kazakhstan" className="text-cyan underline">{t("bt.import")}</Link></p>
      {result && data ? (
        <><div className="mt-4"><TrendChart height={260} label={t("bt.series")} data={data} series={[{ id: "truth", name: t("bt.truth"), color: "#3984ff" }, ...result.results.map((r) => ({ id: r.id, name: t("bt." + r.id), color: COLOR[r.id], dashed: true }))]} format={(v) => f.compact(v)} /></div>
          <TableBox label={t("method.backtest")} className="mt-3"><table className="w-full min-w-[480px] text-[13px]"><thead className="text-xs text-muted"><tr><th className="py-1.5 text-left font-normal">{t("bt.method")}</th><th className="px-2 text-right font-normal">MAE</th><th className="px-2 text-right font-normal">RMSE</th><th className="px-2 text-right font-normal">{t("bt.skill")}</th></tr></thead><tbody>{result.results.map((r) => <tr key={r.id} className="border-t"><th scope="row" className="py-1.5 text-left font-normal">{t("bt." + r.id)}</th><td className="num px-2 text-right">{f.two(r.mae)}</td><td className="num px-2 text-right">{f.two(r.rmse)}</td><td className="num px-2 text-right">{r.skill === null ? "–" : f.two(r.skill)}</td></tr>)}</tbody></table></TableBox></>
      ) : <p role="alert" className="mt-3 text-warn">{t("bt.short")}</p>}
    </div>
  );
}
