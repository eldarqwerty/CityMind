"use client";
import { useEffect, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { Copy, Play } from "lucide-react";
import { metric } from "@/sim/engine";
import { totalScore } from "@/sim/term";
import type { CityState, RowKey } from "@/sim/types";
import { api, useGame } from "@/lib/game";
import { useT } from "@/lib/i18n";
import { useUI } from "@/lib/ui";
import { rowText } from "@/lib/view";
import { Dock, HoverTip, Legend } from "../city/Dock";
import { Inspector } from "../city/Inspector";
import { LanguageMenu } from "../city/TopBar";
import { Button, Dialog, Logo } from "../ui";

const SHOWN: RowKey[] = ["population", "satisfaction", "unemployment", "air", "traffic", "gdp"];
/** Somebody else's city: the same map and cards, without anything that changes it. */
export function VisitPage({ id }: { id: string }) {
  const { t } = useT();
  const [failed, setFailed] = useState(false);
  const visiting = useGame((s) => s.visiting);
  useEffect(() => {
    let on = true;
    useUI.getState().set({ selection: null, tool: null, section: null, layer: null, assistant: false, chrome: true, ghosts: [] });
    api<{ state: CityState }>("share/" + id).then(async (r) => { if (on) await useGame.getState().visit(r.state); if (!on) useGame.getState().leave(); }, () => { if (on) setFailed(true); });
    return () => { on = false; useGame.getState().leave(); };
  }, [id]);
  if (failed) return <main id="main" className="relative z-10 grid min-h-svh place-items-center bg-bg p-6 text-center"><div><h1 className="text-xl">{t("visit.missing")}</h1><p className="mt-2 mb-5 text-soft">{t("visit.missingText")}</p><Link href="/city" className="btn btn-primary">{t("visit.own")}</Link></div></main>;
  if (!visiting) return <main id="main" className="relative grid min-h-svh place-items-center"><div className="flex items-center gap-3 text-soft" role="status"><Logo />{t("ui.loading")}</div></main>;
  return <Visit />;
}
function Visit() {
  const state = useGame((s) => s.state)!;
  const { t, f } = useT();
  const router = useRouter();
  const layer = useUI((s) => s.layer), selection = useUI((s) => s.selection);
  const [ask, setAsk] = useState(false);
  useEffect(() => {
    const down = (e: KeyboardEvent) => { if (e.key === "Escape" && !document.querySelector("dialog[open]")) useUI.getState().cancel(); };
    addEventListener("keydown", down);
    return () => removeEventListener("keydown", down);
  }, []);
  const m = state.mayor;
  async function copy() {
    setAsk(false);
    const g = useGame.getState();
    g.leave();
    await g.boot();
    const ok = await g.importCity(state);
    g.toast(ok ? "good" : "bad", ok ? "toast.loaded" : "toast.loadFailed");
    router.push("/city");
  }
  return (
    <main id="main" data-visit className="pointer-events-none fixed inset-0 z-10 [&>*]:pointer-events-auto">
      <header className="absolute inset-x-0 top-0 z-20 border-b bg-[#090d14]/92 backdrop-blur-xl">
        <div className="flex min-h-[52px] items-center gap-x-4 gap-y-1 px-3 max-md:flex-wrap max-md:py-1.5">
          <Link href="/" className="flex flex-none items-center rounded-sm"><Logo /><span className="sr-only">{t("ui.home")}</span></Link>
          <div className="min-w-0"><h1 className="truncate text-[15px] leading-tight">{state.name}</h1><p className="num truncate text-xs text-soft">{f.date(state.month)} · {m?.results.length ? t("mayor.score", { score: f.int(totalScore(m)) }) : t("visit.note")}</p></div>
          <div className="scroll min-w-0 [scrollbar-width:none] max-md:order-last max-md:w-full max-md:pb-1 md:mx-auto" tabIndex={0} role="group" aria-label={t("top.metrics")}><dl className="flex gap-4">
            {SHOWN.map((k) => <div key={k} className="flex-none leading-tight"><dt className="text-xs text-muted">{t("row." + k)}</dt><dd className="num text-[15px] font-semibold whitespace-nowrap">{rowText(k, metric(state, k), f)}</dd></div>)}
          </dl></div>
          <div className="flex items-center gap-1.5 max-md:ml-auto"><Button onClick={() => setAsk(true)} aria-label={t("visit.copy")} title={t("visit.copy")}><Copy size={15} /><span className="max-lg:hidden">{t("visit.copy")}</span></Button><Link href="/city" className="btn btn-primary"><Play size={15} aria-hidden="true" />{t("visit.play")}</Link><LanguageMenu /></div>
        </div>
      </header>
      <Inspector /><Legend covered={false} /><Dock covered={!!(selection || layer) && innerWidth < 768} /><HoverTip />
      <Dialog open={ask} onClose={() => setAsk(false)} title={t("visit.copyTitle")}><p className="text-soft">{t("visit.copyText")}</p><div className="mt-5 flex justify-end gap-2"><Button onClick={() => setAsk(false)}>{t("ui.cancel")}</Button><Button tone="primary" onClick={() => void copy()}>{t("ui.continue")}</Button></div></Dialog>
    </main>
  );
}
