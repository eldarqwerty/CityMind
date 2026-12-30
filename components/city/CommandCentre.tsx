"use client";
import { useEffect } from "react";
import { MessagesSquare, Minimize2, TriangleAlert } from "lucide-react";
import { useGame } from "@/lib/game";
import { useT } from "@/lib/i18n";
import { useUI } from "@/lib/ui";
import { Button, Logo } from "../ui";
import { Assistant } from "./Assistant";
import { Hints } from "./Advice";
import { Dock, HoverTip, Legend, PadTip } from "./Dock";
import { Inspector } from "./Inspector";
import { MayorDialogs } from "./Mayor";
import { Rail } from "./Rail";
import { SectionPanel } from "./SectionPanel";
import { TopBar } from "./TopBar";

/** One clock for the whole city: a month takes three seconds at 1×. */
function useClock() {
  const speed = useGame((s) => s.speed);
  useEffect(() => {
    if (!speed) return;
    const id = setInterval(() => { if (!document.hidden) useGame.getState().dispatch({ type: "advance", months: 1 }); }, 3000 / speed);
    return () => clearInterval(id);
  }, [speed]);
  useEffect(() => () => useGame.getState().setSpeed(0), []);
}
function useKeys() {
  useEffect(() => {
    const down = (e: KeyboardEvent) => {
      const target = e.target as HTMLElement;
      if (e.ctrlKey || e.metaKey || e.altKey || document.querySelector("dialog[open]")) return;
      const field = /^(INPUT|TEXTAREA|SELECT)$/.test(target.tagName), ui = useUI.getState();
      if (e.key === "Escape") { if (field) target.blur(); else if (!ui.chrome) ui.set({ chrome: true }); else ui.cancel(); return; }
      if (field) return;
      const onButton = target.closest("button, a, [role=button]");
      if (e.code === "KeyR" && ui.tool) ui.set({ rot: (ui.rot + 1) % 4 });
      else if (e.key === "Enter" && ui.pinned && !onButton) document.querySelector<HTMLButtonElement>("[data-confirm]")?.click();
      else if (e.code === "Space" && !onButton) { e.preventDefault(); const g = useGame.getState(); g.setSpeed(g.speed ? 0 : 1); }
      else if (e.code === "KeyH") ui.set({ chrome: !ui.chrome });
    };
    addEventListener("keydown", down);
    return () => removeEventListener("keydown", down);
  }, []);
}
function Alerts() {
  const events = useGame((s) => s.state!.events), section = useUI((s) => s.section), set = useUI((s) => s.set);
  const { t } = useT();
  const waiting = events.filter((e) => !e.response);
  if (!waiting.length || section === "overview") return null;
  return (
    <div className="absolute inset-x-0 top-[62px] z-10 mx-auto flex w-fit flex-col gap-1.5 max-md:top-[104px]" role="status">
      {waiting.slice(0, 2).map((e) => <button key={e.uid} type="button" onClick={() => set({ section: "overview" })} className="panel sheet flex min-h-9 items-center gap-2.5 px-3 text-[13px] hover:border-warn"><TriangleAlert size={15} className="text-warn" aria-hidden="true" />{t("event." + e.id)}<span className="text-cyan">{t("events.respond")}</span></button>)}
    </div>
  );
}

export function CommandCentre() {
  // A shared city that is just being left is not the own one
  const loaded = useGame((s) => !!s.state && !s.visiting);
  const { chrome, section, tool, selection, assistant, entering, set } = useUI();
  const { t } = useT();
  useClock();
  useKeys();
  // After the front page the camera arrives first, then district borders, figures and controls
  useEffect(() => { if (!entering) return; const id = setTimeout(() => set({ entering: false }), 3300); return () => clearTimeout(id); }, [entering, set]);
  if (!loaded) return <main id="main" className="relative grid min-h-svh place-items-center"><div className="flex items-center gap-3 text-soft" role="status"><Logo />{t("ui.loading")}</div></main>;
  const right = !!(tool || selection);
  return (
    <main id="main" data-entering={entering || undefined} className="pointer-events-none fixed inset-0 z-10 [&>*]:pointer-events-auto">
      <h1 className="sr-only">{t("city.title")}</h1>
      {chrome ? (
        <>
          <TopBar /><Rail /><SectionPanel /><Alerts /><Hints />
          {assistant && !right ? <Assistant /> : <Inspector />}
          <Legend covered={!!section} /><Dock covered={!!section || right || assistant} />{section || right || assistant || entering ? null : <PadTip />}
          {!assistant && !right ? <Button className="panel absolute right-3 bottom-3 z-[9] max-md:bottom-[118px]" onClick={() => set({ assistant: true })}><MessagesSquare size={16} />{t("assistant.open")}</Button> : null}
        </>
      ) : <Button className="panel absolute top-3 right-3" onClick={() => set({ chrome: true })}><Minimize2 size={15} />{t("ui.showAll")}</Button>}
      <HoverTip /><MayorDialogs />
    </main>
  );
}
