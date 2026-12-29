"use client";
import { useState } from "react";
import { LoaderCircle, Share2 } from "lucide-react";
import { useGame } from "@/lib/game";
import { useT } from "@/lib/i18n";
import { Button, Dialog, IconButton } from "../ui";

/** Creates a link to a copy of the city and hands it to the system or to the clipboard. */
export function ShareButton({ icon }: { icon?: boolean }) {
  const { t } = useT();
  const [busy, setBusy] = useState(false), [url, setUrl] = useState<string | null>(null), [copied, setCopied] = useState(false);
  const copy = async (link: string) => { try { await navigator.clipboard.writeText(link); setCopied(true); } catch { setCopied(false); } };
  async function share() {
    if (busy) return;
    setBusy(true);
    const { share: create, toast } = useGame.getState(), link = await create();
    setBusy(false);
    if (!link) return toast("bad", "share.failed");
    setCopied(false); setUrl(link);
    await copy(link);
  }
  const Icon = busy ? LoaderCircle : Share2;
  return (
    <>
      {icon ? <IconButton label={t("share.button")} onClick={() => void share()}><Icon size={16} className={busy ? "animate-spin" : undefined} /></IconButton>
        : <Button data-share onClick={() => void share()} disabled={busy}><Icon size={15} className={busy ? "animate-spin" : undefined} />{t("share.button")}</Button>}
      <Dialog open={!!url} onClose={() => setUrl(null)} title={t("share.title")}>
        <p className="text-soft">{t("share.text")}</p>
        <input readOnly data-link aria-label={t("share.link")} className="field mt-4" value={url ?? ""} onFocus={(e) => e.target.select()} />
        <div className="mt-4 flex flex-wrap items-center justify-end gap-2">
          <span role="status" className="mr-auto text-[13px] text-good">{copied ? t("share.copied") : ""}</span>
          {typeof navigator !== "undefined" && "share" in navigator ? <Button onClick={() => void navigator.share({ title: "CityMind", url: url! }).catch(() => {})}>{t("share.send")}</Button> : null}
          <Button tone="primary" onClick={() => void copy(url!)}>{t("share.copy")}</Button>
        </div>
      </Dialog>
    </>
  );
}
