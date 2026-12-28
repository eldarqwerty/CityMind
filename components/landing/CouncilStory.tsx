"use client";
import Link from "next/link";
import { ArrowRight } from "lucide-react";
import sample from "@/research/sample.json";
import type { AgentId, Text, Vote } from "@/server/council/types";
import { useT } from "@/lib/i18n";
import { useRich } from "@/lib/rich";
import { AGENT_ICON } from "../council/icons";
import { VoteMark } from "../council/parts";

/** One recorded session of the real council. The page adds nothing to its numbers. */
export function CouncilStory() {
  const { t, f } = useT();
  const text = useRich(), say = (x: unknown) => text(x as Text);
  return (
    <section aria-labelledby="land-council" className="mt-28 border-y bg-bg2 py-24 md:mt-36 md:py-32">
      <div className="mx-auto max-w-[1080px] px-5">
        <h2 id="land-council" className="max-w-[22ch] text-[clamp(1.8rem,3.4vw,2.8rem)] leading-[1.12]">{t("land.council")}</h2>
        <p className="mt-4 max-w-[62ch] text-base text-soft">{t("land.councilText")}</p>
        <blockquote className="mt-14 max-w-[30ch] text-[clamp(1.3rem,2.4vw,1.9rem)] leading-snug font-medium text-[#b9d4ff]">{t(sample.question)}</blockquote>
        <ol className="relative mt-10 before:absolute before:top-4 before:bottom-4 before:left-[21px] before:w-px before:bg-line">
          {sample.votes.map((v) => { const I = AGENT_ICON[v.agent as AgentId]; return (
            <li key={v.agent} className="relative grid grid-cols-[44px_1fr] items-start gap-x-5 py-3.5 md:grid-cols-[44px_15rem_8rem_1fr] md:items-center">
              <span className="grid size-11 place-items-center rounded-full border bg-surface text-cyan"><I size={19} aria-hidden="true" /></span>
              <span className="self-center text-base font-medium">{t("agent." + v.agent)}</span>
              <span className="max-md:col-start-2"><VoteMark vote={v.vote as Vote} severe={v.severe} /></span>
              <span className="text-soft max-md:col-start-2">{v.facts.map(say).join(", ")}</span>
            </li>
          ); })}
        </ol>
        <div className="mt-8 grid gap-6 border-t pt-8 md:grid-cols-[1fr_auto] md:items-end">
          <div><h3 className="text-lg">{t("land.councilResult", { cost: f.money(sample.cost) })}</h3><p className="mt-2 max-w-[60ch] text-soft">{sample.steps.map(say).join(". ")}.</p><p className="mt-3 text-[13px] text-muted">{t("land.councilNote")}</p></div>
          <Link href="/council" className="inline-flex items-center gap-2 text-cyan hover:underline">{t("land.councilLink")}<ArrowRight size={16} aria-hidden="true" /></Link>
        </div>
      </div>
    </section>
  );
}
