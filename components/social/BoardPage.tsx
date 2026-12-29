"use client";
import { useEffect, useState } from "react";
import Link from "next/link";
import { Eye, Trash2 } from "lucide-react";
import { totalScore } from "@/sim/term";
import type { BoardRow } from "@/server/board";
import { api, useGame } from "@/lib/game";
import { useT } from "@/lib/i18n";
import { Publish } from "../city/Publish";
import { PageHeader } from "../PageHeader";
import { Button, cn, TableBox } from "../ui";

export function BoardPage() {
  const { t, f } = useT();
  const [rows, setRows] = useState<BoardRow[] | null>(null), [failed, setFailed] = useState(false);
  const mayor = useGame((s) => s.state?.mayor);
  useEffect(() => { let on = true; api<{ rows: BoardRow[] }>("board").then((r) => { if (on) setRows(r.rows); }, () => { if (on) setFailed(true); }); return () => { on = false; }; }, []);
  const mine = rows?.find((r) => r.mine), fresh = !!mayor?.results.length && mine?.score !== totalScore(mayor);
  return (
    <>
      <PageHeader current="mayors" />
      <main id="main" className="mx-auto max-w-[980px] px-4 py-8 md:px-6" data-board={rows ? "ready" : failed ? "failed" : "loading"}>
        <h1 className="text-2xl">{t("board.title")}</h1><p className="mt-1 max-w-[68ch] text-soft">{t("board.intro")}</p>
        <section className="my-6 max-w-[520px]">
          {fresh ? <><h2 className="mb-2 text-sm">{t("board.publish")}</h2><Publish onRows={setRows} /></> : mine ? null : <><p className="mb-3 text-[13px] text-soft">{t("board.how")}</p><Link href="/city" className="btn btn-primary">{t("board.play")}</Link></>}
        </section>
        {failed ? <p role="alert" className="text-[#fca5a5]">{t("board.err.load")}</p> : !rows ? <p role="status" className="py-10 text-soft">{t("board.loading")}</p> : !rows.length ? <p className="border-t py-10 text-soft">{t("board.empty")}</p> : (
          <TableBox label={t("board.title")}>
            <table className="w-full sm:min-w-[620px] text-[13px]">
              <thead className="text-left text-xs text-muted"><tr>{["place", "mayor", "city", "votes", "kept", "score"].map((k) => <th key={k} scope="col" className={cn("px-2 pb-2 font-normal", (k === "score" || k === "kept" || k === "votes") && "text-right", (k === "city" || k === "kept") && "max-sm:hidden")}>{t("board.col." + k)}</th>)}<th scope="col"><span className="sr-only">{t("board.view")}</span></th></tr></thead>
              <tbody>
                {rows.map((r) => (
                  <tr key={r.id} data-mine={r.mine || undefined} className={cn("border-t", r.mine && "bg-blue/12")}>
                    <td className="num w-12 px-2 py-2.5 text-base font-semibold">{r.place}</td><th scope="row" className="px-2 text-left font-medium">{r.name}{r.mine ? <span className="ml-2 text-xs font-normal text-cyan">{t("board.you")}</span> : null}</th><td className="px-2 text-soft max-sm:hidden">{r.city}</td>
                    <td className="num px-2 text-right">{r.votes.map((v) => f.percent(v)).join(" · ")}</td><td className="num px-2 text-right max-sm:hidden">{r.kept}/{r.terms * 3}</td><td className="num px-2 text-right text-[15px] font-semibold">{f.int(r.score)}</td>
                    <td className="w-10 px-1 text-right"><Link href={"/s/" + r.share} className="icon-btn" aria-label={t("board.viewOf", { city: r.city, name: r.name })} title={t("board.view")}><Eye size={16} /></Link></td>
                  </tr>
                ))}
              </tbody>
            </table>
          </TableBox>
        )}
        {mine ? <Button className="mt-4" onClick={() => void api<{ rows: BoardRow[] }>("board", "DELETE", {}).then((r) => setRows(r.rows), () => useGame.getState().toast("bad", "board.err.failed"))}><Trash2 size={15} />{t("board.remove")}</Button> : null}
        <section className="mt-10 max-w-[68ch] border-t pt-5"><h2 className="text-base">{t("board.fairTitle")}</h2><p className="mt-1.5 text-soft">{t("board.fair")}</p></section>
      </main>
    </>
  );
}
