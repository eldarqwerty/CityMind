"use client";
import { useEffect, useRef, useState } from "react";
import Link from "next/link";
import { Download, FileUp, RotateCcw, Save, Trash2 } from "lucide-react";
import { useGame } from "@/lib/game";
import { LOCALE_NAME, LOCALES, useLocale, useT } from "@/lib/i18n";
import { download, toCsv } from "@/lib/files";
import { usePad } from "@/lib/pointer";
import { useUI, type Light, type Quality, type Season } from "@/lib/ui";
import { DEFAULT_SEED } from "@/sim/layout";
import { Button, Dialog, IconButton, Segmented } from "../ui";
import { Account } from "./Account";
import { ShareButton } from "./ShareButton";

function Row({ title, children }: { title: string; children: React.ReactNode }) {
  return <section className="grid gap-2.5 border-t px-4 py-4 first:border-t-0"><h3 className="text-sm">{title}</h3>{children}</section>;
}
/** Frames a second of the 3D scene on this device. */
function FrameRate() {
  const { t } = useT();
  const [fps, setFps] = useState(0);
  useEffect(() => {
    const read = () => { const ms = (window as unknown as { __citymind?: { frameMs: number } }).__citymind?.frameMs; if (ms) setFps(Math.round(1000 / ms)); };
    read();
    const id = setInterval(read, 1000);
    return () => clearInterval(id);
  }, []);
  return fps ? <p className="num text-xs text-muted" data-fps>{t("settings.fps", { fps })}</p> : null;
}
export function SettingsPanel() {
  const { t, f, locale } = useT();
  const { quality, light, season, view, webgl, tier, hints, pointer, set } = useUI(), pad = usePad();
  const g = useGame();
  const setLocale = useLocale((s) => s.setLocale);
  const [name, setName] = useState(""), [city, setCity] = useState(""), [seed, setSeed] = useState(String(DEFAULT_SEED));
  const [ask, setAsk] = useState<null | { title: string; text: string; go: () => void }>(null);
  const file = useRef<HTMLInputElement>(null);
  const refresh = g.refreshSlots;
  useEffect(() => { void refresh(); }, [refresh]);
  const state = g.state!;
  const base = state.name.replace(/[^\p{L}\p{N}]+/gu, "-") + "-" + state.month;
  async function pick(files: FileList | null) {
    const chosen = files?.[0];
    if (file.current) file.current.value = "";
    if (!chosen) return;
    let raw: unknown;
    try { if (chosen.size > 900_000) throw 0; raw = JSON.parse(await chosen.text()); } catch { return g.toast("bad", "toast.badFile"); }
    setAsk({ title: t("save.importTitle"), text: t("save.replaceText"), go: async () => g.toast((await g.importCity(raw)) ? "good" : "bad", useGame.getState().state === state ? "toast.badFile" : "toast.loaded") });
  }
  return (
    <>
      <Row title={t("settings.graphics")}>
        <Segmented<Quality> label={t("settings.graphics")} value={quality} onChange={(v) => set({ quality: v })} options={(["low", "medium", "high", "auto"] as const).map((v) => ({ value: v, label: t("quality." + v) }))} />
        {quality === "auto" ? <p className="text-xs text-muted">{t("settings.tier", { tier: t("quality." + tier) })}</p> : null}
        {webgl && view === "3d" ? <FrameRate /> : null}
                <div className="grid gap-1.5 pointer-coarse:hidden" data-pointer>
          <Segmented label={t("control.label")} value={pointer} onChange={(v) => set({ pointer: v })} options={(["auto", "mouse", "touchpad"] as const).map((v) => ({ value: v, label: t("control." + v) }))} />
          <p className="text-xs text-muted">{t(pad ? "settings.touchpad" : "settings.mouse")}</p>
        </div>
        <Segmented label={t("settings.view")} value={webgl ? view : "2d"} onChange={(v) => set({ view: v })} options={[{ value: "3d", label: t("view.3d") }, { value: "2d", label: t("view.2d") }]} />
        {webgl ? null : <p className="text-xs text-warn">{t("settings.noWebgl")}</p>}
        <Segmented<Light> label={t("light.label")} value={light} onChange={(v) => set({ light: v })} options={(["day", "sunset", "night", "auto"] as const).map((v) => ({ value: v, label: t("light." + v) }))} />
        <Segmented<Season> label={t("season.label")} value={season} onChange={(v) => set({ season: v })} options={(["auto", "winter", "summer"] as const).map((v) => ({ value: v, label: t("season." + v) }))} />
      </Row>
      <Row title={t("settings.simulation")}><label className="flex min-h-8 items-center gap-2.5 text-[13px]"><input type="checkbox" className="size-4 accent-[#3984ff]" checked={g.pauseOnEvents} onChange={(e) => useGame.setState({ pauseOnEvents: e.target.checked })} />{t("settings.pauseOnEvents")}</label><label className="flex min-h-8 items-center gap-2.5 text-[13px] max-md:hidden"><input type="checkbox" className="size-4 accent-[#3984ff]" checked={hints} onChange={(e) => set({ hints: e.target.checked })} />{t("hint.show")}</label></Row>
      <Row title={t("ui.language")}><Segmented label={t("ui.language")} value={locale} onChange={(l) => void setLocale(l)} options={LOCALES.map((l) => ({ value: l, label: LOCALE_NAME[l] }))} /></Row>
      <Row title={t("save.title")}>
        <p className="text-[13px] text-soft">{t("save." + g.status)}</p>
        <form className="flex gap-2" onSubmit={async (e) => { e.preventDefault(); const ok = await g.saveSlot(name.trim() || f.date(state.month)); g.toast(ok ? "good" : "bad", ok ? "toast.saved" : "toast.slotsFull"); if (ok) setName(""); }}>
          <input className="field" aria-label={t("save.name")} placeholder={t("save.name")} maxLength={40} value={name} onChange={(e) => setName(e.target.value)} /><Button type="submit"><Save size={15} />{t("save.now")}</Button>
        </form>
        <ul className="grid gap-0.5">
          {g.slots.map((s) => (
            <li key={s.id} data-slot className="flex items-center gap-1 rounded-sm py-1">
              <div className="mr-auto min-w-0"><span className="block truncate text-[13px]">{s.name || t("save.auto")}</span><span className="num block text-xs text-muted">{f.date(s.month)} · {f.compact(s.population)} · {f.money(s.cash)}</span></div>
              <IconButton label={t("save.restore", { name: s.name || t("save.auto") })} onClick={() => setAsk({ title: t("save.restoreTitle"), text: t("save.replaceText"), go: () => void g.loadSlot(s.id) })}><RotateCcw size={16} /></IconButton>
              <IconButton label={t("save.delete", { name: s.name || t("save.auto") })} onClick={() => setAsk({ title: t("save.deleteTitle"), text: t("save.deleteText"), go: () => void g.deleteSlot(s.id) })}><Trash2 size={16} /></IconButton>
            </li>
          ))}
        </ul>
        <div><ShareButton /></div>
      </Row>
      <Row title={t("save.files")}>
        <div className="grid grid-cols-2 gap-2">
          <Button onClick={() => download(base + ".json", JSON.stringify(state), "application/json")}><Download size={15} />JSON</Button>
          <Button onClick={() => download(base + ".csv", toCsv(state), "text/csv")}><Download size={15} />CSV</Button>
          <Button className="col-span-2" onClick={() => file.current?.click()}><FileUp size={15} />{t("save.import")}</Button>
        </div>
        <input ref={file} type="file" accept="application/json,.json" className="hidden" aria-label={t("save.import")} onChange={(e) => void pick(e.target.files)} />
      </Row>
      <Account />
      <Row title={t("save.newCity")}>
        <form className="grid gap-2" onSubmit={(e) => { e.preventDefault(); setAsk({ title: t("save.newCity"), text: t("save.replaceText"), go: () => void g.newCity(Math.min(999_999, Math.max(0, Math.floor(Number(seed)) || 0)), city.trim()) }); }}>
          <label className="text-[13px] text-soft">{t("save.cityName")}<input className="field mt-1 text-ink" maxLength={40} value={city} onChange={(e) => setCity(e.target.value)} /></label>
          <label className="text-[13px] text-soft">{t("save.seed")}<input className="field num mt-1 text-ink" inputMode="numeric" pattern="\d{1,6}" value={seed} onChange={(e) => setSeed(e.target.value)} /></label>
          <Button type="submit">{t("save.create")}</Button>
        </form>
      </Row>
      <Row title={t("settings.about")}><div className="flex flex-wrap gap-x-4 gap-y-1 text-[13px] text-cyan [&_a:hover]:underline"><Link href="/methodology">{t("page.methodology")}</Link><Link href="/kazakhstan">{t("page.kazakhstan")}</Link><Link href="/classic" prefetch={false}>{t("page.classic")}</Link></div></Row>
      <Dialog open={!!ask} onClose={() => setAsk(null)} title={ask?.title ?? ""}><p className="text-soft">{ask?.text}</p><div className="mt-5 flex justify-end gap-2"><Button onClick={() => setAsk(null)}>{t("ui.cancel")}</Button><Button tone="primary" onClick={() => { ask?.go(); setAsk(null); }}>{t("ui.continue")}</Button></div></Dialog>
    </>
  );
}
