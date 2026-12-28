"use client";
import { useState } from "react";
import { FileUp } from "lucide-react";
import { DataError, META_FIELDS, metaSchema, parseFile, type Content, type Dataset, type KzCity, type Meta } from "@/lib/datasets";
import { useT } from "@/lib/i18n";
import { Button, Dialog } from "../ui";

const EMPTY = Object.fromEntries(META_FIELDS.map((k) => [k, ""])) as Record<keyof Meta, string>;
/** The file is read in the browser. It is accepted only together with a source, a period and limitations. */
export function ImportDialog({ city, onClose, onAdd }: { city: KzCity; onClose: () => void; onAdd: (d: Dataset) => void }) {
  const { t, f } = useT();
  const [file, setFile] = useState(""), [content, setContent] = useState<Content | null>(null), [meta, setMeta] = useState(EMPTY), [error, setError] = useState<{ key: string; line: number } | null>(null), [bad, setBad] = useState<string[]>([]);
  const read = async (chosen: File | undefined) => {
    if (!chosen) return;
    setFile(chosen.name); setError(null); setContent(null);
    try { if (chosen.size > 6_000_000) throw new DataError("size"); const r = parseFile(chosen.name, await chosen.text()); setContent(r.content); setMeta((m) => ({ ...m, ...Object.fromEntries(Object.entries(r.meta).filter(([k]) => !m[k as keyof Meta])), title: m.title || r.meta.title || chosen.name.replace(/\.\w+$/, "") })); }
    catch (e) { setError(e instanceof DataError ? { key: "data." + e.code, line: e.line } : { key: "data.format", line: 0 }); }
  };
  const submit = () => {
    const r = metaSchema.safeParse(meta);
    if (!r.success) { setBad([...new Set(r.error.issues.map((i) => String(i.path[0])))]); return; }
    if (content) onAdd({ ...content, id: crypto.randomUUID(), city, meta: r.data, file, addedAt: new Date().toISOString() });
  };
  return (
    <Dialog open onClose={onClose} title={t("kz.import")} wide>
      <form className="grid gap-4" noValidate onSubmit={(e) => { e.preventDefault(); submit(); }}>
        <p className="text-[13px] text-soft">{t("kz.importHelp")}</p>
        <label className="flex min-h-16 cursor-pointer items-center justify-center gap-2 rounded-md border border-dashed border-[#3a4c67] text-[13px] hover:bg-[#152033] has-[:focus-visible]:outline-2 has-[:focus-visible]:outline-cyan"><FileUp size={17} aria-hidden="true" />{file || t("kz.pick")}<input type="file" accept=".csv,.tsv,.txt,.json,.geojson" className="sr-only" onChange={(e) => void read(e.target.files?.[0])} /></label>
        {error ? <p role="alert" className="text-[13px] text-bad">{t(error.key)}{error.line ? " " + t("data.line", { n: error.line }) : ""}</p> : null}
        {content ? <p role="status" className="text-[13px] text-good">{content.kind === "geo" ? t("data.geo", { n: f.int(content.geo.features.length) }) : t("data.series", { n: f.int(content.series.length), points: f.int(content.series.reduce((a, s) => a + s.points.length, 0)) })}</p> : null}
        <div className="grid gap-x-4 gap-y-3 sm:grid-cols-2">{META_FIELDS.map((k) => (
          <label key={k} className={"text-[13px] text-soft" + (k === "limitations" ? " sm:col-span-2" : "")}>{t("meta." + k)}{k === "limitations" ? <textarea rows={2} className="field mt-1 text-ink" value={meta[k]} aria-invalid={bad.includes(k)} onChange={(e) => setMeta({ ...meta, [k]: e.target.value })} /> : <input className="field mt-1 text-ink" value={meta[k]} aria-invalid={bad.includes(k)} placeholder={k === "year" ? "2019-2023" : k === "updated" ? "2024-05" : undefined} onChange={(e) => setMeta({ ...meta, [k]: e.target.value })} />}</label>
        ))}</div>
        {bad.length ? <p role="alert" className="text-[13px] text-bad">{t("kz.metaMissing", { list: bad.map((k) => t("meta." + k)).join(", ") })}</p> : null}
        <div className="flex gap-2"><Button type="submit" tone="primary" disabled={!content}>{t("kz.add")}</Button><Button onClick={onClose}>{t("ui.cancel")}</Button></div>
      </form>
    </Dialog>
  );
}
