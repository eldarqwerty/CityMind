"use client";
import { useEffect, useState } from "react";
import dynamic from "next/dynamic";
import Link from "next/link";
import { Download, FileUp, Trash2 } from "lucide-react";
import { groupOf, KZ_CITIES, META_FIELDS, TEMPLATE, type Dataset, type KzCity, type Meta } from "@/lib/datasets";
import { download } from "@/lib/files";
import { useT } from "@/lib/i18n";
import { useLibrary } from "@/lib/library";
import { PageHeader } from "../PageHeader";
import { Button, IconButton } from "../ui";
import { ImportDialog } from "./ImportDialog";

const KzMap = dynamic(() => import("./KzMap"), { ssr: false, loading: () => <div className="size-full bg-bg2" /> });
const TrendChart = dynamic(() => import("../ui/TrendChart"), { ssr: false, loading: () => <div className="h-[150px]" /> });
const has = (words: string, key: string) => (words === key ? null : words);

function MetaList({ meta }: { meta: Partial<Record<keyof Meta, string>> }) {
  const { t } = useT();
  return <dl className="grid grid-cols-[7.5rem_1fr] gap-x-3 gap-y-1 text-[13px]">{META_FIELDS.filter((k) => k !== "title" && meta[k]).map((k) => <div key={k} className="contents"><dt className="text-muted">{t("meta." + k)}</dt><dd className="break-words">{k === "url" ? <a href={meta.url} target="_blank" rel="noopener noreferrer" className="text-cyan hover:underline">{meta.url}</a> : meta[k]}</dd></div>)}</dl>;
}
function SeriesView({ d }: { d: Dataset & { kind: "series" } }) {
  const { t, f } = useT();
  return <div className="grid gap-5">{d.series.map((s) => { const last = s.points.at(-1)!, name = has(t("ind." + s.indicator), "ind." + s.indicator) ?? s.indicator; return <div key={s.indicator}><h4 className="text-[13px] font-medium">{name}, {s.unit}</h4><p className="mb-1 text-xs text-muted">{t("ind.group." + groupOf(s.indicator))} · {t("kz.latest", { value: f.two(last.value), date: f.date(last.month) })}</p>{s.points.length > 1 ? <TrendChart height={150} label={name} data={s.points.map((p) => ({ month: p.month, value: p.value }))} series={[{ id: "value", name, color: "#3984ff" }]} format={(v) => f.compact(v)} /> : null}</div>; })}</div>;
}

export function KzPage() {
  const { t } = useT();
  const { list, load, add, remove } = useLibrary();
  const [city, setCity] = useState<KzCity>("satpayev"), [open, setOpen] = useState(false);
  useEffect(() => { void load(); }, [load]);
  const mine = list.filter((d) => d.city === city), place = KZ_CITIES.find((c) => c.id === city)!;
  return (
    <>
      <PageHeader current="kazakhstan" />
      <main id="main">
        <div className="grid border-b lg:h-[calc(100svh-53px)] lg:grid-cols-[400px_minmax(0,1fr)]">
          <div className="scroll order-last border-r p-5 max-lg:border-r-0 lg:order-first">
            <div className="flex flex-wrap items-center gap-2.5"><h1 className="text-xl">{t("kz.title")}</h1><span className="rounded-sm border border-warn/50 px-1.5 py-0.5 text-xs text-warn">{t("kz.experimental")}</span></div>
            <p className="mt-2 text-[13px] text-soft">{t("kz.intro")}</p>
            <div role="group" aria-label={t("kz.cities")} className="mt-5 divide-y border-y">{KZ_CITIES.map((c) => { const n = list.filter((d) => d.city === c.id).length; return <button key={c.id} type="button" aria-pressed={c.id === city} onClick={() => setCity(c.id)} className="flex min-h-10 w-full items-center justify-between gap-3 px-2 text-left hover:bg-[#152033] aria-pressed:bg-blue/15"><span className={c.id === city ? "font-semibold" : ""}>{t("kz." + c.id)}</span><span className="num text-xs text-muted">{n ? t("kz.files", { n }) : t("kz.noData")}</span></button>; })}</div>
            <section className="mt-6" data-city-data><h2 className="text-base">{t("kz." + city)}</h2>
              <p className="num mt-1 text-[13px] text-muted">{t("kz.centre", { lat: place.at[1].toFixed(2), lon: place.at[0].toFixed(2) })}</p>
              {mine.length ? null : <p className="mt-2 text-[13px] text-soft">{t("kz.empty")}</p>}
              <div className="mt-3 flex flex-wrap gap-2"><Button tone="primary" onClick={() => setOpen(true)}><FileUp size={15} />{t("kz.import")}</Button><Button onClick={() => download("citymind-template.csv", TEMPLATE, "text/csv;charset=utf-8")}><Download size={15} />{t("kz.template")}</Button></div>
              <div className="mt-4 grid gap-5">{mine.map((d) => <article key={d.id} data-dataset className="border-t pt-4"><div className="mb-2 flex items-start justify-between gap-2"><h3 className="text-sm">{d.meta.title}</h3><IconButton label={t("kz.remove", { name: d.meta.title })} onClick={() => void remove(d.id)}><Trash2 size={15} /></IconButton></div>{d.kind === "series" ? <SeriesView d={d} /> : <p className="text-[13px] text-soft">{t("data.geo", { n: d.geo.features.length })}</p>}<div className="mt-3"><MetaList meta={d.meta} /></div></article>)}</div>
              {mine.some((d) => d.kind === "series") ? <Link href="/methodology#backtest" className="mt-4 inline-block text-[13px] text-cyan hover:underline">{t("kz.toBacktest")}</Link> : null}
            </section>
          </div>
          <div className="h-[62svh] min-h-[340px] lg:h-full"><KzMap city={city} onCity={setCity} geo={mine.filter((d) => d.kind === "geo")} /></div>
        </div>
        <div className="mx-auto grid max-w-[1180px] gap-x-12 gap-y-10 px-5 py-12 lg:grid-cols-[1.1fr_1fr]">
          <section><h2 className="text-lg">{t("kz.layers")}</h2><dl className="mt-3 divide-y border-y">{(["data", "assumptions", "forecasts"] as const).map((k) => <div key={k} className="grid gap-1 py-3.5 sm:grid-cols-[11rem_1fr] sm:gap-4"><dt className="font-medium">{t("kz.kind." + k)}</dt><dd className="text-soft">{t("kz.kind." + k + ".text")}</dd></div>)}</dl></section>
          <section><h2 className="text-lg">{t("kz.bundled")}</h2><p className="mt-3 mb-3 font-medium">Natural Earth 1:10m Cultural and Physical Vectors</p><MetaList meta={{ source: "Natural Earth", url: "https://www.naturalearthdata.com", year: "5.2.0-pre", coverage: t("kz.ne.coverage"), units: "WGS 84", updated: t("kz.ne.updated"), licence: t("kz.ne.licence"), limitations: t("kz.ne.limits") }} /></section>
        </div>
      </main>
      {open ? <ImportDialog city={city} onClose={() => setOpen(false)} onAdd={(d) => { void add(d); setOpen(false); }} /> : null}
    </>
  );
}
