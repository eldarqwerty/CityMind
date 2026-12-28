"use client";
import { useState } from "react";
import Link from "next/link";
import { ArrowRight } from "lucide-react";
import { createCity } from "@/sim/engine";
import { STRATEGIES } from "@/sim/scenario";
import { useT } from "@/lib/i18n";
import { useScenarios } from "@/lib/lab";
import { useSeen } from "@/lib/seen";
import { cn } from "../ui";

const AXES = ["economy", "employment", "air", "traffic", "education", "healthcare", "satisfaction", "infrastructure", "finance"] as const;
const COLOR: Record<string, string> = { baseline: "#8494ab", industrial: "#3984ff", sustainable: "#e07b39", social: "#1ba784", innovation: "#c05fd1" };

/** Five futures on common scales. The points are calculated in a worker when the section appears. */
export function Strategies() {
  const { t, f } = useT();
  const [ref, seen] = useSeen<HTMLElement>(), [start] = useState(createCity), [focus, setFocus] = useState<string | null>(null);
  const { results } = useScenarios(seen ? start : null, STRATEGIES, 120);
  return (
    <section ref={ref} aria-labelledby="land-strategies" className="border-y bg-bg2 py-24 md:py-32" data-land-strategies={results.length ? "ready" : "wait"}>
      <div className="mx-auto max-w-[1180px] px-5">
        <h2 id="land-strategies" className="mx-auto max-w-[24ch] text-center text-[clamp(1.8rem,3.4vw,2.8rem)] leading-[1.12]">{t("land.strategies")}</h2>
        <p className="mx-auto mt-4 max-w-[58ch] text-center text-base text-soft">{t("land.strategiesText")}</p>
        <div role="group" aria-label={t("lab.choose")} className="mt-10 flex flex-wrap justify-center gap-2">{STRATEGIES.map((s) => <button key={s.id} type="button" aria-pressed={focus === s.id} onClick={() => setFocus(focus === s.id ? null : s.id)} className="flex min-h-9 items-center gap-2 rounded-full border px-3.5 text-[13px] hover:bg-raised aria-pressed:border-[#52647f] aria-pressed:bg-[#1c283b]"><svg width="10" height="10" aria-hidden="true"><circle cx="5" cy="5" r="5" fill={COLOR[s.id]} /></svg>{t("strategy." + s.id)}</button>)}</div>
        <div className="mt-10 grid gap-1">
          {AXES.map((a) => (
            <div key={a} className="grid min-h-11 grid-cols-[6.5rem_1fr] items-center gap-4 md:grid-cols-[10rem_1fr]">
              <span className="text-right text-[13px] text-soft">{t("axis." + a)}</span>
              <div className="relative h-8"><div className="absolute inset-x-0 top-1/2 h-px bg-line" />
                {results.map((r) => { const v = r.radar[a] * 100, on = !focus || focus === r.id; return <span key={r.id} title={`${t("strategy." + r.id)}: ${f.int(v)}`} className={cn("absolute top-1/2 size-3.5 -translate-1/2 rounded-full ring-2 ring-bg2 transition-[left,opacity] duration-500", !on && "opacity-20", focus === r.id && "z-10")} style={{ left: v + "%", background: COLOR[r.id] }}>{focus === r.id ? <b className="num absolute -top-5 left-1/2 -translate-x-1/2 text-xs font-medium">{f.int(v)}</b> : null}</span>; })}
              </div>
            </div>
          ))}
          <div className="grid grid-cols-[6.5rem_1fr] gap-4 text-xs text-muted md:grid-cols-[10rem_1fr]"><span /><span className="flex justify-between"><span>{t("land.worse")}</span><span>{t("land.better")}</span></span></div>
        </div>
        <div className="sr-only"><table><caption>{t("land.strategies")}</caption><thead><tr><th>{t("lab.choose")}</th>{AXES.map((a) => <th key={a}>{t("axis." + a)}</th>)}</tr></thead><tbody>{results.map((r) => <tr key={r.id}><th>{t("strategy." + r.id)}</th>{AXES.map((a) => <td key={a}>{f.int(r.radar[a] * 100)}</td>)}</tr>)}</tbody></table></div>
        <p className="mt-8 text-center"><Link href="/scenarios" className="inline-flex items-center gap-2 text-cyan hover:underline">{t("scenarios.openPage")}<ArrowRight size={16} aria-hidden="true" /></Link></p>
      </div>
    </section>
  );
}
