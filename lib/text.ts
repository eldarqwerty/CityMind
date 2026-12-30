"use client";
import { CONFIG } from "@/sim/config";
import { DISTRICT_IDS } from "@/sim/layout";
import type { Decision, News } from "@/sim/types";
import type { Formats, Params } from "./i18n";

type T = (key: string, params?: Params) => string;
export const districtName = (t: T, i: number | string | undefined) => t("district." + DISTRICT_IDS[Number(i ?? 0)]);
export function newsText(n: News, t: T, f: Formats) {
  const p = n.params ?? {};
  if (n.key.startsWith("event.start.")) return t("news.eventStart", { event: t("event." + n.key.slice(12)), district: districtName(t, p.district) });
  if (n.key.startsWith("event.over.")) return t("news.eventOver", { event: t("event." + n.key.slice(11)) });
  return t("news." + n.key, {
    ...p, ...(p.kind ? { kind: t("kind." + p.kind) } : {}), ...(p.district !== undefined ? { district: districtName(t, p.district) } : {}),
    ...(p.policy ? { policy: t("policy." + p.policy) } : {}), ...(p.value ? { value: f.int(Number(p.value)) } : {}),
    ...(p.reward !== undefined ? { reward: f.money(Number(p.reward)) } : {}), ...(p.votes !== undefined ? { votes: f.percent(Number(p.votes)) } : {}),
  });
}
export function decisionText(d: Decision, t: T, f: Formats) {
  const p = d.params ?? {};
  const amount = (v: string | number) => (d.type === "tax" ? f.two(Number(v) * 100) + "%" : f.money(Number(v)));
  const name = d.type === "tax" ? t("tax." + d.key) : d.type === "fund" ? t("fund." + d.key) : d.type === "respond" ? t("event." + d.key) : d.type === "land" ? t("deposit." + d.key) : d.type.startsWith("policy") ? t("policy." + d.key) : t("kind." + d.key);
  return t("decision." + d.type, {
    name, ...(p.from !== undefined ? { from: amount(p.from), to: amount(p.to) } : {}), ...(p.district !== undefined ? { district: districtName(t, p.district) } : {}), ...(p.option ? { option: t("option." + p.option) } : {}),
  });
}
/** Annual share of the base that the player sees, for example 3% of wages. */
export const taxText = (v: number, f: Formats) => f.two(v * 100) + "%";
export const MODEL_VERSION = CONFIG.version;
