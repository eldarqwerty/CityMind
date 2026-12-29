"use client";
import { useState } from "react";
import { CloudDownload, CloudUpload, Trash2 } from "lucide-react";
import { cloudConfigured, useCloud } from "@/lib/cloud";
import { useGame } from "@/lib/game";
import { useT } from "@/lib/i18n";
import { Button, IconButton } from "../ui";

/** Optional account. Without a configured Supabase project the block does not exist and the guest mode has everything else. */
export function Account() {
  const { t, f } = useT();
  const c = useCloud(), city = useGame((s) => s.state), toast = useGame((s) => s.toast);
  const [email, setEmail] = useState(""), [password, setPassword] = useState(""), [message, setMessage] = useState(""), [busy, setBusy] = useState(false);
  if (!cloudConfigured) return null;
  const submit = async (create: boolean) => { setBusy(true); const r = await c.signIn(email.trim(), password, create); setBusy(false); setPassword(""); setMessage(r === "ok" ? "" : "account." + r); };
  return (
    <section data-account className="grid grid-cols-1 gap-2.5 border-t px-4 py-4"><h3 className="text-sm">{t("account.title")}</h3>
      {!c.user ? (
        <form className="grid gap-2" onSubmit={(e) => { e.preventDefault(); void submit(false); }}>
          <p className="text-[13px] text-soft">{t("account.intro")}</p>
          <label className="text-[13px] text-soft">{t("account.email")}<input className="field mt-1 text-ink" type="email" required autoComplete="email" value={email} onChange={(e) => setEmail(e.target.value)} /></label>
          <label className="text-[13px] text-soft">{t("account.password")}<input className="field mt-1 text-ink" type="password" required minLength={8} autoComplete="current-password" value={password} onChange={(e) => setPassword(e.target.value)} /></label>
          <div className="flex gap-2"><Button type="submit" tone="primary" disabled={busy}>{t("account.signIn")}</Button><Button disabled={busy || !email || password.length < 8} onClick={() => void submit(true)}>{t("account.create")}</Button></div>
          {message ? <p role="status" className="text-[13px] text-warn">{t(message)}</p> : null}
        </form>
      ) : (
        <>
          <p className="text-[13px] wrap-anywhere text-soft">{c.user.email}. {t("account.sync." + c.sync)}</p>
          {c.sync === "choice" && c.remote && city ? (
            <div role="alert" className="grid grid-cols-1 gap-2 rounded-md border border-warn/50 p-3 text-[13px]"><p>{t("account.choice", { cloud: `${c.remote.name}, ${f.date(c.remote.month)}`, local: `${city.name}, ${f.date(city.month)}` })}</p><Button className="h-auto whitespace-normal py-2" onClick={() => void c.choose("cloud")}><CloudDownload size={15} />{t("account.useCloud")}</Button><Button className="h-auto whitespace-normal py-2" onClick={() => void c.choose("local")}><CloudUpload size={15} />{t("account.useLocal")}</Button></div>
          ) : null}
          {c.saves.length ? <ul className="grid gap-0.5">{c.saves.map((s) => <li key={s.slot} className="flex items-center gap-1 py-1"><div className="mr-auto min-w-0"><span className="block truncate text-[13px]">{s.title || s.name}</span><span className="num block text-xs text-muted">{f.date(s.month)} · {f.stamp(s.updated_at)}</span></div><IconButton label={t("save.restore", { name: s.title || s.name })} onClick={async () => { const ok = await c.restore(s.slot); toast(ok ? "good" : "bad", ok ? "toast.loaded" : "toast.loadFailed"); }}><CloudDownload size={16} /></IconButton><IconButton label={t("save.delete", { name: s.title || s.name })} onClick={() => void c.remove(s.slot)}><Trash2 size={16} /></IconButton></li>)}</ul> : null}
          <div className="flex flex-wrap gap-2"><Button onClick={async () => { const ok = await c.saveCopy(f.date(city!.month)); toast(ok ? "good" : "bad", ok ? "toast.saved" : "account.error"); }}><CloudUpload size={15} />{t("account.saveCopy")}</Button><Button onClick={() => void c.signOut()}>{t("account.signOut")}</Button></div>
        </>
      )}
    </section>
  );
}
