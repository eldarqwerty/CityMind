"use client";
import Link from "next/link";
import { Bell, ChevronsRight, CloudOff, Cloud, Languages, LoaderCircle, Maximize2, Pause, Play, UserRound } from "lucide-react";
import { metric } from "@/sim/engine";
import { cloudConfigured, useCloud } from "@/lib/cloud";
import { useGame, type Speed } from "@/lib/game";
import { LOCALE_NAME, LOCALES, useLocale, useT } from "@/lib/i18n";
import { newsText } from "@/lib/text";
import { useUI } from "@/lib/ui";
import { poll } from "@/sim/term";
import { quarter, yearly } from "@/lib/view";
import { cn, IconButton, Logo } from "../ui";
import { Menu, MenuItem } from "../ui/Menu";
import { Account } from "./Account";
import { ShareButton } from "./ShareButton";

const JUMPS = [1, 3, 12, 60, 120, 240];
function Figure({ label, value, note, tone, onClick }: { label: string; value: string; note?: string; tone?: "good" | "bad"; onClick: () => void }) {
  return (
    <button type="button" onClick={onClick} className="flex flex-none flex-col items-start rounded-sm px-2 py-0.5 text-left leading-tight hover:bg-[#1a2536]">
      <span className="text-xs text-muted">{label}</span>
      <span className="num text-[15px] font-semibold whitespace-nowrap">{value}{note ? <span className={cn("ml-1.5 text-xs font-medium", tone === "good" ? "text-good" : tone === "bad" ? "text-bad" : "text-soft")}>{note}</span> : null}</span>
    </button>
  );
}
export function LanguageMenu() {
  const { t, locale } = useT();
  const setLocale = useLocale((s) => s.setLocale);
  return (
    <Menu label={t("ui.language")} trigger={<Languages size={17} />}>
      {(close) => LOCALES.map((l) => <MenuItem key={l} pressed={l === locale} onClick={() => { void setLocale(l); close(); }}><span lang={l}>{LOCALE_NAME[l]}</span></MenuItem>)}
    </Menu>
  );
}
export function SaveState() {
  const status = useGame((s) => s.status);
  const { t } = useT();
  const Icon = status === "offline" ? CloudOff : status === "saving" ? LoaderCircle : Cloud;
  return <span role="status" title={t("save." + status)} className={cn("grid size-[34px] flex-none place-items-center", status === "offline" ? "text-warn" : "text-muted")}><Icon size={17} aria-hidden="true" className={status === "saving" ? "animate-spin" : undefined} /><span className="sr-only">{t("save." + status)}</span></span>;
}
function AccountMenu() {
  const user = useCloud((s) => s.user), waiting = useCloud((s) => s.sync === "choice");
  const { t } = useT();
  if (!cloudConfigured) return null;
  return (
    <Menu label={t("account.title") + (waiting ? `, ${t("account.sync.choice")}` : "")} trigger={<span className={cn("relative", user && "text-cyan")}><UserRound size={17} />{waiting ? <span className="absolute -top-1 -right-1 size-2 rounded-full bg-warn" /> : null}</span>} className="w-[340px] p-0 [&>section]:border-t-0">
      {() => <Account />}
    </Menu>
  );
}
export function Clock() {
  const speed = useGame((s) => s.speed), setSpeed = useGame((s) => s.setSpeed), month = useGame((s) => s.state!.month), dispatch = useGame((s) => s.dispatch);
  const { t, f } = useT();
  return (
    <div className="flex items-center gap-1" role="group" aria-label={t("time.controls")}>
      <time className="num mr-1 min-w-[4.8rem] text-right text-[13px] font-medium whitespace-nowrap">{f.date(month)}</time>
      <IconButton label={t(speed ? "time.pause" : "time.play")} onClick={() => setSpeed(speed ? 0 : 1)} aria-keyshortcuts="Space">{speed ? <Pause size={17} /> : <Play size={17} />}</IconButton>
      <div className="flex rounded-md border bg-bg2 p-0.5">
        {([1, 2, 5, 10] as Speed[]).map((s) => <button key={s} type="button" aria-pressed={speed === s} onClick={() => setSpeed(s)} className="num h-7 min-w-7 rounded-sm px-1 text-xs text-soft hover:text-ink aria-pressed:bg-[#22314a] aria-pressed:text-ink">{s}×</button>)}
      </div>
      <Menu label={t("time.skip")} trigger={<ChevronsRight size={18} />}>
        {(close) => JUMPS.map((m) => <MenuItem key={m} onClick={() => { close(); setSpeed(0); dispatch({ type: "advance", months: m }); }}>{t("time.jump." + m)}</MenuItem>)}
      </Menu>
    </div>
  );
}
/** Months to the election and what the voters would say today. */
function Election() {
  const state = useGame((s) => s.state)!, set = useUI((s) => s.set);
  const { t, f } = useT();
  const m = state.mayor;
  if (!m || m.status === "retired") return null;
  const now = m.status === "office" ? poll(state, m) : null, votes = now?.votes ?? m.results.at(-1)!.votes;
  return <Figure label={now ? t("top.election", { months: now.left }) : t("top.voted")} value={f.percent(votes)} tone={votes >= 50 ? "good" : "bad"} note={now ? t("top.poll") : undefined} onClick={() => set({ section: "mayor" })} />;
}
export function TopBar() {
  const state = useGame((s) => s.state)!;
  const set = useUI((s) => s.set);
  const { t, f } = useT();
  const q = quarter(state), growth = yearly(state, "population"), mood = yearly(state, "satisfaction");
  const alerts = state.events.filter((e) => !e.response).length;
  return (
    <header className="absolute inset-x-0 top-0 z-20 border-b bg-[#090d14]/92 backdrop-blur-xl">
      <div className="flex min-h-[52px] items-center gap-x-3 px-3 max-md:flex-wrap max-md:py-1">
        <Link href="/" className="flex items-center gap-2 rounded-sm"><Logo /><span className="sr-only">{t("ui.home")}</span><span className="max-w-36 truncate text-[15px] font-semibold max-lg:hidden">{state.name}</span></Link>
        <div className="scroll flex min-w-0 items-center gap-1 [scrollbar-width:none] max-md:order-last max-md:w-full md:mx-auto lg:gap-4" tabIndex={0} role="group" aria-label={t("top.metrics")}>
          <Election />
          <Figure label={t("row.cash")} value={f.money(state.cash)} onClick={() => set({ section: "economy" })} />
          <Figure label={t("top.quarter")} value={f.moneyDelta(q)} tone={q < 0 ? "bad" : "good"} onClick={() => set({ section: "economy" })} />
          <Figure label={t("row.population")} value={f.int(metric(state, "population"))} note={state.month ? f.delta(growth / 1000) + "K" : undefined} onClick={() => set({ section: "population" })} />
          <Figure label={t("row.satisfaction")} value={f.one(metric(state, "satisfaction"))} note={state.month ? f.delta(mood) : undefined} tone={mood > 0.05 ? "good" : mood < -0.05 ? "bad" : undefined} onClick={() => set({ section: "overview" })} />
          <Figure label={t("row.unemployment")} value={f.percent(metric(state, "unemployment"), 1)} onClick={() => set({ section: "economy" })} />
        </div>
        <div className="flex items-center max-md:ml-auto">
          <Clock />
          <Menu label={t("top.news") + (alerts ? `, ${t("top.alerts", { count: alerts })}` : "")} trigger={<span className="relative"><Bell size={17} />{alerts ? <span className="num absolute -top-2 -right-2 grid size-4 place-items-center rounded-full bg-warn text-[10px] font-bold text-black">{alerts}</span> : null}</span>} className="w-[min(88vw,340px)] p-0">
            {() => <ol className="scroll max-h-[60svh] divide-y">{state.news.slice(0, 20).map((n, i) => <li key={i} className="px-3.5 py-2.5 text-[13px]"><span className="num block text-xs text-muted">{f.date(n.month)}</span><span className={n.tone === "bad" ? "text-[#fca5a5]" : undefined}>{newsText(n, t, f)}</span></li>)}</ol>}
          </Menu>
          <SaveState />
          <div className="max-sm:hidden"><ShareButton icon /></div>
          <div className="max-sm:hidden"><AccountMenu /></div>
          <div className="max-sm:hidden"><LanguageMenu /></div>
          <div className="max-md:hidden"><IconButton label={t("ui.hideAll")} aria-keyshortcuts="H" onClick={() => set({ chrome: false })}><Maximize2 size={16} /></IconButton></div>
        </div>
      </div>
    </header>
  );
}
