"use client";
import { useEffect, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { ArrowDown, ArrowRight, X } from "lucide-react";
import { CONFIG } from "@/sim/config";
import { latest } from "@/sim/engine";
import { col } from "@/sim/types";
import { useGame } from "@/lib/game";
import { useT } from "@/lib/i18n";
import { districtName } from "@/lib/text";
import { useUI } from "@/lib/ui";
import { rowText } from "@/lib/view";
import { PageHeader } from "../PageHeader";
import { Button, cn, IconButton, Logo } from "../ui";
import { CouncilStory } from "./CouncilStory";
import { Demo } from "./Demo";
import { Economy } from "./Economy";
import { Platform } from "./Platform";
import { Strategies } from "./Strategies";

/** The label of a district in the scene opens this short card. */
function DistrictCard() {
  const { t, f } = useT();
  const state = useGame((s) => s.state), selection = useUI((s) => s.selection), set = useUI((s) => s.set);
  if (!state || selection?.type !== "district") return null;
  const d = state.districts[selection.id];
  return (
    <div className="panel sheet pointer-events-auto w-[min(20rem,100%)] p-4" role="status">
      <div className="flex items-start justify-between gap-2"><h2 className="text-base">{districtName(t, selection.id)}</h2><IconButton label={t("ui.close")} className="-mt-1.5 -mr-2" onClick={() => { set({ selection: null }); useUI.getState().fly({ type: "home" }); }}><X size={16} /></IconButton></div>
      <dl className="mt-2 grid grid-cols-2 gap-x-4 gap-y-2 text-[13px]">{([["row.population", f.compact(d.population)], ["row.air", f.int(100 - d.pollution)], ["row.traffic", f.int(d.traffic)], ["row.education", f.percent(d.education)]] as const).map(([k, v]) => <div key={k}><dt className="text-muted">{t(k)}</dt><dd className="num text-base font-medium">{v}</dd></div>)}</dl>
    </div>
  );
}

export function Landing() {
  const { t, f } = useT();
  const router = useRouter();
  const state = useGame((s) => s.state);
  const [leaving, setLeaving] = useState(false);
  useEffect(() => { router.prefetch("/city"); useUI.getState().set({ selection: null, entering: false }); }, [router]);
  // The text fades first, then the same scene flies into the city on the next page
  const launch = () => {
    if (leaving) return;
    setLeaving(true);
    const calm = matchMedia("(prefers-reduced-motion: reduce)").matches;
    useUI.getState().set({ selection: null, section: null, tool: null, layer: null, entering: !calm });
    setTimeout(() => router.push("/city"), calm ? 0 : 420);
  };
  const row = state && latest(state);
  return (
    <div className={cn("pointer-events-none relative z-10 transition-opacity duration-400", leaving && "opacity-0")} data-landing>
      <PageHeader overlay />
      <main id="main">
        <section className="relative flex min-h-svh flex-col justify-end bg-[linear-gradient(to_top,#070a10_0%,rgb(7_10_16/0.72)_26%,rgb(7_10_16/0.1)_58%,rgb(7_10_16/0.12)_82%,rgb(7_10_16/0.82)_100%)]">
          <div className="mx-auto grid w-full max-w-[1400px] items-end gap-8 px-5 pt-28 pb-10 md:px-10 lg:grid-cols-[1fr_auto]">
            <div>
              <h1 className="max-w-[17ch] text-[clamp(2.5rem,6.4vw,5.6rem)] leading-[1.02] font-semibold tracking-[-0.035em]">{t("land.title1")}<br /><span className="text-[#b9d4ff]">{t("land.title2")}</span></h1>
              <p className="mt-5 max-w-[54ch] text-base text-[#cdd7e6] md:text-lg">{t("land.about")}</p>
              <div className="pointer-events-auto mt-7 flex flex-wrap gap-3"><Button tone="primary" className="min-h-12 px-6 text-[15px]" onClick={launch}>{t("land.launch")}<ArrowRight size={18} /></Button><a href="#platform" className="btn btn-quiet min-h-12 bg-[#0b1018]/75 px-6 text-[15px]">{t("land.explore")}<ArrowDown size={17} /></a></div>
            </div>
            <DistrictCard />
          </div>
          <dl className="mx-auto flex w-full max-w-[1400px] flex-wrap gap-x-10 gap-y-2 px-5 pb-7 text-[13px] text-soft md:px-10">{row ? (["population", "gdp", "unemployment", "air"] as const).map((k) => <div key={k} className="flex items-baseline gap-2"><dt>{t("row." + k)}</dt><dd className="num font-medium text-ink">{rowText(k, col(row, k), f)}</dd></div>) : <div className="h-5" />}</dl>
        </section>
        <div className="pointer-events-auto bg-bg">
          <Platform />
          <CouncilStory />
          <Economy />
          <Strategies />
          <Demo />
          <Method />
        </div>
        <section className="flex min-h-[92svh] flex-col items-center justify-center bg-[linear-gradient(to_bottom,#070a10_0%,rgb(7_10_16/0.45)_35%,rgb(7_10_16/0.7)_100%)] px-5 text-center">
          <h2 className="max-w-[18ch] text-[clamp(2.1rem,4.8vw,4rem)] leading-[1.06] tracking-[-0.03em]">{t("land.end")}</h2>
          <p className="mt-4 max-w-[48ch] text-base text-[#cdd7e6]">{t("land.endText")}</p>
          <Button tone="primary" className="pointer-events-auto mt-8 min-h-12 px-7 text-[15px]" onClick={launch}>{t("land.launch")}<ArrowRight size={18} /></Button>
        </section>
      </main>
      <footer className="pointer-events-auto border-t bg-bg"><div className="mx-auto flex max-w-[1400px] flex-wrap items-center gap-x-6 gap-y-3 px-5 py-6 text-[13px] text-soft md:px-10"><span className="flex items-center gap-2 font-medium text-ink"><Logo size={18} />CityMind 2.0</span><span className="mr-auto">{t("land.note")}</span><Link href="/classic" className="hover:text-ink">{t("page.classic")}</Link><a href="https://github.com/eldarqwerty/CityMind" className="hover:text-ink">GitHub</a></div></footer>
    </div>
  );
}

function Method() {
  const { t } = useT();
  return (
    <section aria-labelledby="land-method" className="mx-auto max-w-[1180px] px-5 py-24 md:py-32">
      <h2 id="land-method" className="max-w-[24ch] text-[clamp(1.8rem,3.4vw,2.8rem)] leading-[1.12]">{t("land.method")}</h2>
      <p className="mt-10 border-y py-8 font-mono text-[clamp(0.95rem,2.1vw,1.6rem)] text-[#b9d4ff]">D(t+1) = D(t) + {CONFIG.pollution.speed} · (target − D(t))</p>
      <p className="mt-3 text-[13px] text-muted">{t("land.methodCaption")}</p>
      <div className="mt-8 grid gap-x-16 gap-y-5 text-base text-soft md:grid-cols-[1.2fr_1fr]"><p>{t("land.methodText")}</p><p>{t("land.methodLimits")}</p></div>
      <Link href="/methodology" className="mt-8 inline-flex items-center gap-2 text-cyan hover:underline">{t("land.methodLink")}<ArrowRight size={16} aria-hidden="true" /></Link>
    </section>
  );
}
