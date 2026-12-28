"use client";
import type { Text, TextParam } from "@/server/council/types";
import { useT, type Formats } from "./i18n";
import { deltaText, rowText } from "./view";

type T = ReturnType<typeof useT>["t"];
/** Council texts arrive as keys with typed values, so a finished report also changes language. */
export function rich(text: Text, t: T, f: Formats): string {
  if ("raw" in text) return text.raw;
  const value = (p: TextParam): string => {
    if (typeof p === "string") return p;
    if (typeof p === "number") return Number.isInteger(p) ? f.int(p) : f.two(p);
    if ("money" in p) return f.money(p.money);
    if ("list" in p) return p.list.map((x) => rich(x, t, f)).join(", ");
    if ("row" in p) return p.delta ? deltaText(p.row, p.value, f) : rowText(p.row, p.value, f);
    return rich(p, t, f);
  };
  return t(text.key, text.params && Object.fromEntries(Object.entries(text.params).map(([k, v]) => [k, value(v)])));
}
export function useRich() {
  const { t, f } = useT();
  return (text: Text) => rich(text, t, f);
}
