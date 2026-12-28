"use client";
import { useDeferredValue, useMemo, useState } from "react";
import dynamic from "next/dynamic";
import { advance, createCity, latest, reduce } from "@/sim/engine";
import { col } from "@/sim/types";
import { useT } from "@/lib/i18n";
import { useSeen } from "@/lib/seen";
import { taxText } from "@/lib/text";
import { Slider } from "../ui";

const TrendChart = dynamic(() => import("../ui/TrendChart"), { ssr: false, loading: () => <div className="h-[320px]" /> });
const MONTHS = 120, START = createCity();
const run = (business: number) => { const r = reduce(START, { type: "tax", key: "business", value: business }); return advance(r.ok ? r.state : START, MONTHS); };

/** A live forecast: every position of the slider runs ten years of the real model in the browser. */
export function Economy() {
  const { t, f } = useT();
  const [ref, seen] = useSeen<HTMLElement>();
  const now = START.taxes.business, [tax, setTax] = useState(0.14), value = useDeferredValue(tax);
  const base = useMemo(() => (seen ? run(now) : null), [seen, now]), mine = useMemo(() => (seen ? run(value) : null), [seen, value]);
  const data = useMemo(() => base && mine ? mine.history.map((r, i) => ({ month: r[0], own: col(r, "gdp"), now: col(base.history[i], "gdp") })) : [], [base, mine]);
  const difference = (key: "gdp" | "cash" | "unemployment") => (base && mine ? col(latest(mine), key) - col(latest(base), key) : 0);
  return (
    <section ref={ref} aria-labelledby="land-economy" className="mx-auto max-w-[1400px] px-5 py-24 md:px-10 md:py-32" data-land-economy={seen ? "ready" : "wait"}>
      <div className="grid gap-x-16 gap-y-6 lg:grid-cols-2"><h2 id="land-economy" className="max-w-[20ch] text-[clamp(1.8rem,3.4vw,2.8rem)] leading-[1.12]">{t("land.economy")}</h2><p className="max-w-[60ch] self-end text-base text-soft">{t("land.economyText")}</p></div>
      <div className="mt-12"><div className="h-[350px]">{base ? <TrendChart height={320} label={t("row.gdp")} data={data} series={[{ id: "own", name: t("land.taxOwn", { value: taxText(tax, f) }), color: "#3984ff" }, { id: "now", name: t("land.taxNow", { value: taxText(now, f) }), color: "#8494ab", dashed: true }]} format={(v) => f.money(v)} /> : null}</div></div>
      <div className="mt-6 grid items-center gap-x-16 gap-y-6 border-t pt-6 md:grid-cols-[minmax(0,26rem)_1fr]">
        <Slider label={t("land.tax")} text={taxText(tax, f)} value={tax} min={0.02} max={0.2} step={0.005} onInput={setTax} onCommit={setTax} />
        <p className="text-base text-soft" role="status">{t("land.taxResult", { gdp: f.moneyDelta(difference("gdp")), cash: f.moneyDelta(difference("cash")), jobs: f.delta(difference("unemployment")) })}</p>
      </div>
    </section>
  );
}
