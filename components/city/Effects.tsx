"use client";
import { useDeferredValue, useMemo } from "react";
import { ArrowDownRight, ArrowUpRight } from "lucide-react";
import { reduce } from "@/sim/engine";
import type { CityState, Command, RowKey } from "@/sim/types";
import { useT } from "@/lib/i18n";
import { deltaText, effectOf, LOWER_IS_BETTER } from "@/lib/view";
import { cn } from "../ui";

const KEYS: RowKey[] = ["population", "gdp", "cash", "unemployment", "satisfaction", "air", "education", "healthcare", "traffic", "infrastructure", "renewable", "housing", "shortage"];
/** Changes below these values are model noise for the reader and stay hidden. */
const FLOOR: Partial<Record<RowKey, number>> = { population: 60, gdp: 5, cash: 0.5, renewable: 0.2 };
export function EffectRows({ rows, limit = 6 }: { rows: { key: RowKey; delta: number; from: number }[]; limit?: number }) {
  const { t, f } = useT();
  const shown = rows.filter((r) => Math.abs(r.delta) >= (FLOOR[r.key] ?? 0.08)).slice(0, limit);
  if (!shown.length) return <p className="text-[13px] text-soft">{t("effects.none")}</p>;
  return (
    <ul className="grid gap-1 text-[13px]">
      {shown.map((r) => {
        const good = LOWER_IS_BETTER.has(r.key) ? r.delta < 0 : r.delta > 0;
        const Icon = r.delta > 0 ? ArrowUpRight : ArrowDownRight;
        return <li key={r.key} className="flex items-center justify-between gap-3"><span className="text-soft">{t("row." + r.key)}</span><span className={cn("num flex items-center gap-1 font-medium", good ? "text-good" : "text-[#fca5a5]")}><Icon size={14} aria-hidden="true" />{deltaText(r.key, r.delta, f)}</span></li>;
      })}
    </ul>
  );
}
/** Forecast of one command against the same city without it. The main city is not changed. */
export function CommandEffects({ state, command, months }: { state: CityState; command: Command; months: number }) {
  const { t } = useT();
  const key = useDeferredValue(JSON.stringify(command)), base = useDeferredValue(state);
  const rows = useMemo(() => {
    const r = reduce({ ...base, cash: Math.max(base.cash, 1e4) }, JSON.parse(key));
    if (!r.ok) return null;
    return effectOf({ ...base, cash: Math.max(base.cash, 1e4) }, r.state, months, KEYS);
  }, [key, base, months]);
  if (!rows) return null;
  return <section><h4 className="mb-1.5 text-xs text-muted">{t("effects.title", { months: t(months % 12 ? "span.months" : "span.years", { n: months % 12 ? months : months / 12 }) })}</h4><EffectRows rows={rows} /></section>;
}
