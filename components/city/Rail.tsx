"use client";
import { useEffect, useState } from "react";
import { Building2, ChartNoAxesCombined, ChevronsLeft, ChevronsRight, Hammer, History, Hospital, Landmark, Leaf, MessagesSquare, Route, Settings2, Split, UsersRound, Vote } from "lucide-react";
import { answered } from "@/sim/term";
import { useGame } from "@/lib/game";
import { useT } from "@/lib/i18n";
import { SECTIONS, useUI, type Section } from "@/lib/ui";
import { cn } from "../ui";

const ICON: Record<Section, typeof Building2> = {
  overview: ChartNoAxesCombined, mayor: Vote, construction: Hammer, economy: Landmark, population: UsersRound, transport: Route, environment: Leaf, services: Hospital,
  council: MessagesSquare, scenarios: Split, history: History, settings: Settings2,
};
export function Rail() {
  const section = useUI((s) => s.section), set = useUI((s) => s.set);
  const [wide, setWide] = useState(false);
  const { t } = useT();
  const asking = useGame((s) => s.state!.requests.filter((r) => !answered(s.state!, r)).length);
  // Panels next to the menu follow its width
  useEffect(() => { const root = document.documentElement; root.style.setProperty("--rail", wide ? "192px" : "52px"); return () => { root.style.removeProperty("--rail"); }; }, [wide]);
  return (
    <nav aria-label={t("nav.label")} className={cn("absolute z-20 flex bg-[#090d14]/92 backdrop-blur-xl md:top-[53px] md:bottom-0 md:left-0 md:flex-col md:border-r md:p-1.5", wide ? "md:w-48" : "md:w-[52px]", "max-md:scroll max-md:inset-x-0 max-md:bottom-0 max-md:overflow-x-auto max-md:border-t max-md:px-1.5 max-md:pt-1 max-md:pb-[max(4px,env(safe-area-inset-bottom))] max-md:[scrollbar-width:none]")}>
      {SECTIONS.map((id) => {
        const Icon = ICON[id], count = id === "mayor" ? asking : 0, name = t("section." + id) + (count ? `, ${t("request.count", { count })}` : "");
        return (
          <button key={id} type="button" aria-expanded={section === id} aria-label={name} title={wide ? undefined : name} onClick={() => set({ section: section === id ? null : id })}
            className={cn("flex flex-none items-center gap-3 rounded-md text-soft transition-colors hover:bg-[#1a2536] hover:text-ink aria-expanded:bg-blue/20 aria-expanded:text-[#8fbaff] md:h-[38px] md:px-[11px]", "max-md:min-w-[68px] max-md:flex-col max-md:gap-0.5 max-md:px-1.5 max-md:py-1", (id === "council" || id === "history") && "md:mt-2")}>
            <span className="relative flex-none"><Icon size={17} aria-hidden="true" />{count ? <span className="num absolute -top-2 -right-2.5 grid size-[15px] place-items-center rounded-full bg-warn text-[10px] font-bold text-black" aria-hidden="true">{count}</span> : null}</span><span className={cn("truncate text-[13px] max-md:text-[11px]", !wide && "md:hidden")}>{t("section." + id)}</span>
          </button>
        );
      })}
      <button type="button" onClick={() => setWide(!wide)} aria-expanded={wide} aria-label={t(wide ? "nav.collapse" : "nav.expand")} className="mt-auto flex h-[38px] items-center gap-3 rounded-md px-[11px] text-muted hover:text-ink max-md:hidden">
        {wide ? <ChevronsLeft size={17} /> : <ChevronsRight size={17} />}{wide ? <span className="text-[13px]">{t("nav.collapse")}</span> : null}
      </button>
    </nav>
  );
}
