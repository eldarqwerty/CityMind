"use client";
import { create } from "zustand";
import { en, type Dictionary, type Key } from "@/i18n/en";

export const LOCALES = ["en", "ru", "kk"] as const;
export type Locale = (typeof LOCALES)[number];
export const LOCALE_NAME: Record<Locale, string> = { en: "English", ru: "Русский", kk: "Қазақша" };
/** Browsers without Kazakh formats use the Russian ones, which write numbers in the same way. */
const TAG: Record<Locale, string[]> = { en: ["en-US"], ru: ["ru-RU"], kk: ["kk-KZ", "ru-RU"] };
const LOAD: Record<Locale, () => Promise<Dictionary>> = {
  en: async () => en, ru: () => import("@/i18n/ru").then((m) => m.ru), kk: () => import("@/i18n/kk").then((m) => m.kk),
};

interface State { locale: Locale; words: Dictionary; setLocale: (l: Locale) => Promise<void> }
/** Only words change with the language. The city, the selection and the date live in other stores. */
export const useLocale = create<State>()((set) => ({
  locale: "en", words: en,
  setLocale: async (locale) => {
    const words = await LOAD[locale]();
    set({ locale, words });
    document.documentElement.lang = locale;
    try { localStorage.setItem("cm2:locale", locale); } catch { /* storage may be blocked */ }
  },
}));
export function restoreLocale() {
  try {
    const saved = localStorage.getItem("cm2:locale") as Locale | null;
    if (saved && LOCALES.includes(saved) && saved !== "en") void useLocale.getState().setLocale(saved);
  } catch { /* English stays */ }
}

export type Params = Record<string, string | number>;
export function translate(words: Dictionary, key: string, params?: Params): string {
  const text = words[key as Key] ?? en[key as Key] ?? key;
  return params ? text.replace(/\{(\w+)\}/g, (_: string, k: string) => String(params[k] ?? "")) : text;
}
export function formats(locale: Locale) {
  const tag = TAG[locale];
  const plain = new Intl.NumberFormat(tag, { maximumFractionDigits: 0 }), one = new Intl.NumberFormat(tag, { maximumFractionDigits: 1 }), two = new Intl.NumberFormat(tag, { maximumFractionDigits: 2 });
  const sign = (v: number, text: string) => (v > 0 ? "+" : v < 0 ? "−" : "") + text;
  const money = (v: number) => {
    const a = Math.abs(v);
    return (v < 0 ? "−" : "") + "$" + (a >= 1000 ? two.format(a / 1000) + "B" : a >= 100 ? plain.format(a) + "M" : a >= 1 || a === 0 ? one.format(a) + "M" : plain.format(a * 1000) + "K");
  };
  const months = locale === "kk"
    ? ["қаң", "ақп", "нау", "сәу", "мам", "мау", "шіл", "там", "қыр", "қаз", "қар", "жел"]
    : Array.from({ length: 12 }, (_, i) => new Intl.DateTimeFormat(tag, { month: "short", timeZone: "UTC" }).format(Date.UTC(2027, i, 15)).replace(".", ""));
  return {
    int: (v: number) => plain.format(v), one: (v: number) => one.format(v), two: (v: number) => two.format(v), money,
    delta: (v: number, digits: 0 | 1 = 1) => { const r = digits ? Math.round(v * 10) / 10 : Math.round(v); return sign(r, (digits ? one : plain).format(Math.abs(r))); },
    moneyDelta: (v: number) => (v > 0 ? "+" : "") + money(v),
    percent: (v: number, digits: 0 | 1 = 0) => (digits ? one : plain).format(v) + "%",
    compact: (v: number) => (v >= 1e6 ? two.format(v / 1e6) + "M" : v >= 1e3 ? one.format(v / 1e3) + "K" : plain.format(v)),
    /** Months are counted from January 2027. */
    date: (m: number) => `${months[((m % 12) + 12) % 12]} ${2027 + Math.floor(m / 12)}`,
    year: (m: number) => String(2027 + Math.floor(m / 12)),
    stamp: (iso: string) => new Intl.DateTimeFormat(tag, { dateStyle: "medium", timeStyle: "short" }).format(new Date(iso)),
  };
}
export type Formats = ReturnType<typeof formats>;
const cache = new Map<Locale, Formats>();
export function useT() {
  const { locale, words } = useLocale();
  let f = cache.get(locale);
  if (!f) cache.set(locale, (f = formats(locale)));
  return { t: (key: string, params?: Params) => translate(words, key, params), f, locale };
}
