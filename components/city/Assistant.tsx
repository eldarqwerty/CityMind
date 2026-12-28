"use client";
import { useEffect, useRef } from "react";
import Link from "next/link";
import { Check, ExternalLink, LoaderCircle, MapPin, X } from "lucide-react";
import { SPECIALISTS } from "@/server/council/types";
import { getLayout } from "@/sim/layout";
import { useCouncil } from "@/lib/council";
import { useGame } from "@/lib/game";
import { useT } from "@/lib/i18n";
import { useRich } from "@/lib/rich";
import { useUI } from "@/lib/ui";
import { Composer, DecisionBar, Examples, Failure, ModeBadge, ProposalCard } from "../council/parts";
import { cn, IconButton } from "../ui";

/** The council inside the city: proposals appear on the map as holograms before anything is approved. */
export function Assistant() {
  const { t } = useT();
  const text = useRich();
  const c = useCouncil();
  const { set, fly, draft } = useUI(), seed = useGame((s) => s.state!.seed);
  const end = useRef<HTMLDivElement>(null);
  const { ask, phase, chosen, proposals } = c;
  useEffect(() => { if (draft) { useUI.setState({ draft: "" }); void ask(draft); } }, [draft, ask]);
  const site = proposals.find((p) => p.id === chosen)?.ghosts[0];
  useEffect(() => { if (phase === "waiting" && site) fly({ type: "focus", x: site.x + site.w / 2, z: site.z + site.d / 2, distance: 40 }); /* the camera follows the choice, not every update */ // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [phase, site?.x, site?.z]);
  const finished = SPECIALISTS.filter((a) => c.nodes[a]?.status === "done").length;
  return (
    <aside aria-label={t("assistant.title")} data-assistant className="panel sheet absolute z-10 flex flex-col md:top-[65px] md:right-3 md:bottom-3 md:w-[372px] max-md:inset-x-2 max-md:bottom-[64px] max-md:max-h-[62svh]">
      <div className="flex items-center gap-2 border-b py-2 pr-2 pl-4"><h2 className="text-sm">{t("assistant.title")}</h2><ModeBadge /><Link href="/council" className="icon-btn ml-auto" aria-label={t("council.openPage")} title={t("council.openPage")}><ExternalLink size={16} /></Link><IconButton label={t("ui.close")} onClick={() => set({ assistant: false, ghosts: [] })}><X size={17} /></IconButton></div>
      <div className="scroll grid flex-1 content-start gap-3.5 p-4" aria-live="polite">
        {phase === "idle" ? <><p className="text-[13px] text-soft">{t("council.intro")}</p><Examples /></> : (
          <>
            <p className="rounded-md bg-[#1b2940] px-3 py-2 text-[13px]">{c.question}</p>
            {phase === "running" ? <p className="flex items-center gap-2 text-[13px] text-soft"><LoaderCircle size={15} className="animate-spin text-cyan" aria-hidden="true" />{t(c.nodes.critic ? "council.progress.review" : c.nodes.forecast ? "council.progress.agents" : "council.progress.search", { count: finished })}</p> : null}
            {c.answer ? <p className="text-sm">{text(c.answer)}</p> : null}
            {c.places.length ? <ul className="grid gap-0.5">{c.places.map((p) => { const d = getLayout(seed).districts[p.district]; return <li key={p.district}><button type="button" onClick={() => { set({ layer: null }); fly({ type: "focus", x: d.x, z: d.z, distance: 40 }); }} className="flex min-h-8 w-full items-center gap-2 rounded-sm px-2 text-left text-[13px] hover:bg-[#1a2536]"><MapPin size={14} className="text-cyan" aria-hidden="true" />{t("district." + d.id)}</button></li>; })}</ul> : null}
            {c.final ? <><p className="text-sm">{text(c.final.summary)}</p><p className="text-[13px] text-soft">{text(c.final.recommendation)}</p></> : null}
            {c.final && c.proposals.length ? <ul className="grid gap-2">{c.final.ranking.map((r) => proposals.find((p) => p.id === r.proposal)).concat(proposals.filter((p) => p.id === "edited")).map((p) => p && <ProposalCard key={p.id} p={p} compact />)}</ul> : null}
            {c.final && c.round > 0 ? <p className="flex items-center gap-1.5 text-xs text-cyan"><Check size={13} aria-hidden="true" />{t("council.wasRevised")}</p> : null}
            <Failure />
          </>
        )}
        <div ref={end} />
      </div>
      <div className={cn("grid gap-3 border-t p-3")}><DecisionBar /><Composer /></div>
    </aside>
  );
}
