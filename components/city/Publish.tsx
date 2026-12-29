"use client";
import { useState } from "react";
import Link from "next/link";
import { Trophy } from "lucide-react";
import type { BoardRow } from "@/server/board";
import { api, useGame } from "@/lib/game";
import { useT } from "@/lib/i18n";
import { Button } from "../ui";

const NAME = "cm2:mayor", KNOWN = ["noTerm", "lateStart", "noLog", "changedRules", "invalid"];
/** Sends only a name. The server plays the game again and counts the points itself. */
export function Publish({ onRows }: { onRows?: (rows: BoardRow[]) => void }) {
  const { t, f } = useT();
  const [name, setName] = useState(() => { try { return localStorage.getItem(NAME) ?? ""; } catch { return ""; } });
  const [busy, setBusy] = useState(false), [error, setError] = useState(""), [done, setDone] = useState<BoardRow | "low" | null>(null);
  async function send() {
    setBusy(true); setError("");
    try {
      if (!(await useGame.getState().settle())) throw new Error("offline");
      const { rows } = await api<{ rows: BoardRow[] }>("board", "POST", { name: name.trim() });
      try { localStorage.setItem(NAME, name.trim()); } catch { /* asked again next time */ }
      setDone(rows.find((r) => r.mine) ?? "low"); onRows?.(rows);
    } catch (e) { const code = (e as Error).message; setError(KNOWN.includes(code) ? code : "failed"); }
    setBusy(false);
  }
  if (done) return <p role="status" className="flex flex-wrap items-center gap-x-3 gap-y-1 text-[13px] text-good">{done === "low" ? t("board.low") : t("board.done", { place: done.place, score: f.int(done.score) })}{onRows ? null : <Link href="/mayors" className="text-cyan hover:underline">{t("board.open")}</Link>}</p>;
  return (
    <form className="grid gap-2" data-publish onSubmit={(e) => { e.preventDefault(); void send(); }}>
      <div className="flex gap-2"><input className="field" required minLength={2} maxLength={24} aria-label={t("board.name")} placeholder={t("board.name")} value={name} onChange={(e) => setName(e.target.value)} /><Button type="submit" tone="primary" disabled={busy}><Trophy size={15} aria-hidden="true" />{t(busy ? "board.checking" : "board.send")}</Button></div>
      {error ? <p role="alert" className="text-[13px] text-[#fca5a5]">{t("board.err." + error)}</p> : <p className="text-xs text-muted">{t("board.hint")}</p>}
    </form>
  );
}
