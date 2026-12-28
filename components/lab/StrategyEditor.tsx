"use client";
import { useState } from "react";
import { ArrowDown, ArrowUp, Plus, Trash2, X } from "lucide-react";
import { BUILDABLE, CATALOG } from "@/sim/catalog";
import { FUND_LIMITS, TAX_LIMITS } from "@/sim/config";
import { DISTRICT_IDS as DISTRICTS } from "@/sim/layout";
import { POLICIES } from "@/sim/policies";
import type { StrategyAction } from "@/sim/scenario";
import { FUNDS, TAXES, type Fund, type Tax } from "@/sim/types";
import { useT } from "@/lib/i18n";
import type { Custom } from "@/lib/lab";
import { Button, Dialog, IconButton, Slider } from "../ui";

export function useActionText() {
  const { t, f } = useT();
  return (a: StrategyAction, district?: number) => a.type === "site" || a.type === "build" ? t("council.step.build", { kind: t("kind." + a.kind), district: district === undefined ? t("lab.bestSite") : t("district." + DISTRICTS[district]) }) : a.type === "policy" ? t("council.step.policy", { name: t("policy." + a.id) }) : a.type === "fund" ? t("council.step.fund", { name: t("fund." + a.key), value: f.money(a.value) }) : a.type === "tax" ? t("council.step.tax", { name: t("tax." + a.key), value: f.two(a.value * 100) }) : t("council.step.other");
}

/** A strategy is an ordered list. The city launches the next step as soon as money above the reserve allows it. */
export function StrategyEditor({ initial, onSave, onDelete, onClose }: { initial: Custom; onSave: (c: Custom) => void; onDelete?: () => void; onClose: () => void }) {
  const { t, f } = useT();
  const text = useActionText();
  const [draft, setDraft] = useState(initial);
  const [pick, setPick] = useState("policy:" + POLICIES[0].id), [value, setValue] = useState(0);
  const [group, id] = pick.split(":") as [string, string];
  const limits = group === "fund" ? FUND_LIMITS[id as Fund] : group === "tax" ? TAX_LIMITS[id as Tax] : null;
  const amount = limits ? Math.min(limits.max, value || limits.start) : 0;
  const add = () => {
    const a: StrategyAction = group === "policy" ? { type: "policy", id, on: true } : group === "site" ? { type: "site", kind: id as Extract<StrategyAction, { type: "site" }>["kind"] } : group === "fund" ? { type: "fund", key: id as Fund, value: amount } : { type: "tax", key: id as Tax, value: amount };
    setDraft({ ...draft, actions: [...draft.actions, a] });
  };
  const move = (i: number, by: number) => { const actions = [...draft.actions]; [actions[i], actions[i + by]] = [actions[i + by], actions[i]]; setDraft({ ...draft, actions }); };
  return (
    <Dialog open onClose={onClose} title={t("lab.editor")} wide>
      <form className="grid gap-4" onSubmit={(e) => { e.preventDefault(); if (draft.name.trim() && draft.actions.length) onSave({ ...draft, name: draft.name.trim() }); }}>
        <label className="grid gap-1 text-[13px]">{t("lab.name")}<input className="field" required maxLength={40} value={draft.name} onChange={(e) => setDraft({ ...draft, name: e.target.value })} /></label>
        <div className="grid gap-2">
          <div className="flex gap-2">
            <select aria-label={t("lab.action")} className="field" value={pick} onChange={(e) => { setPick(e.target.value); setValue(0); }}>
              <optgroup label={t("lab.group.policy")}>{POLICIES.map((p) => <option key={p.id} value={"policy:" + p.id}>{t("policy." + p.id)} · {f.money(p.cost)}</option>)}</optgroup>
              <optgroup label={t("lab.group.build")}>{BUILDABLE.map((k) => <option key={k} value={"site:" + k}>{t("kind." + k)} · {f.money(CATALOG[k].cost)}</option>)}</optgroup>
              <optgroup label={t("lab.group.fund")}>{FUNDS.map((k) => <option key={k} value={"fund:" + k}>{t("fund." + k)}</option>)}</optgroup>
              <optgroup label={t("lab.group.tax")}>{TAXES.map((k) => <option key={k} value={"tax:" + k}>{t("tax." + k)}</option>)}</optgroup>
            </select>
            <Button onClick={add} disabled={draft.actions.length >= 20}><Plus size={15} />{t("lab.add")}</Button>
          </div>
          {limits ? <Slider label={t(group + "." + id)} value={amount} min={"min" in limits ? limits.min : 0} max={limits.max} step={limits.step} text={group === "tax" ? f.two(amount * 100) + "%" : f.money(amount)} onInput={setValue} onCommit={setValue} /> : null}
        </div>
        {draft.actions.length ? (
          <ol className="scroll grid max-h-64 gap-0.5">{draft.actions.map((a, i) => <li key={i} className="flex items-center gap-1 rounded-sm bg-bg2 py-0.5 pr-1 pl-3 text-[13px]"><span className="num mr-2 text-muted">{i + 1}</span><span className="flex-1">{text(a)}</span><IconButton label={t("lab.up")} disabled={!i} onClick={() => move(i, -1)}><ArrowUp size={15} /></IconButton><IconButton label={t("lab.down")} disabled={i === draft.actions.length - 1} onClick={() => move(i, 1)}><ArrowDown size={15} /></IconButton><IconButton label={t("lab.remove")} onClick={() => setDraft({ ...draft, actions: draft.actions.filter((_, k) => k !== i) })}><X size={15} /></IconButton></li>)}</ol>
        ) : <p className="text-[13px] text-soft">{t("lab.noActions")}</p>}
        <Slider label={t("lab.reserve")} value={draft.reserve ?? 25} min={0} max={200} step={5} text={f.money(draft.reserve ?? 25)} onInput={(reserve) => setDraft({ ...draft, reserve })} onCommit={(reserve) => setDraft({ ...draft, reserve })} />
        <div className="flex gap-2"><Button type="submit" tone="primary" disabled={!draft.actions.length || !draft.name.trim()}>{t("lab.save")}</Button><Button onClick={onClose}>{t("ui.cancel")}</Button>{onDelete ? <Button tone="danger" className="ml-auto" onClick={onDelete}><Trash2 size={15} />{t("lab.delete")}</Button> : null}</div>
      </form>
    </Dialog>
  );
}
