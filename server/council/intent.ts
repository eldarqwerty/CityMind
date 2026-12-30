import { z } from "zod";
import { domain as en } from "@/i18n/en/domain";
import { domain as kk } from "@/i18n/kk/domain";
import { domain as ru } from "@/i18n/ru/domain";
import { KINDS, type Kind } from "@/sim/catalog";
import { POLICIES } from "@/sim/policies";
import { GOAL_ROW, GOALS, type Goal } from "@/sim/scenario";
import { ROW, type RowKey } from "@/sim/types";
import { THEMES, type Intent, type Theme } from "./types";

/** The same schema checks the local parser and the answer of a language model. */
export const intentSchema = z.object({
  type: z.enum(["improve", "whatIf", "where", "compare", "status"]), goal: z.enum(GOALS), protect: z.array(z.enum(ROW)).max(5), budget: z.number().positive().max(100_000).nullable(),
  kind: z.enum(KINDS).nullable(), count: z.int().min(1).max(10), policy: z.string().refine((id) => POLICIES.some((p) => p.id === id)).nullable(), themes: z.array(z.enum(THEMES)).max(4), months: z.int().min(12).max(240), understood: z.boolean(),
});

const GOAL_WORDS: [Goal, RegExp][] = [
  ["employment", /unemploy|employ|\bjobs?\b|безработ|занятост|рабоч(?:ие|их|его)? мест|жұмыс/],
  ["air", /pollut|emission|\bair\b|smog|загрязн|воздух|выброс|эколог|ауа|ластан/],
  ["traffic", /traffic|congest|\bjams?\b|пробк|трафик|загруженност|кептел/],
  ["education", /educat|\bschool|образован|школ|білім|мектеп/],
  ["healthcare", /health|medic|hospital|clinic|медицин|здоров|больниц|поликлиник|денсаулық|аурухана|емхана/],
  ["finance", /deficit|revenue|debt|save money|budget balance|дефицит|доход|долг|пополнить бюджет|тапшылық|кіріс|қарыз/],
  ["housing", /housing|\brents?\b|\bhomes?\b|жиль|аренд|тұрғын үй|баспана/],
  ["infrastructure", /infrastruct|repair|износ|инфраструктур|ремонт|инфрақұрылым|жөндеу/],
  ["growth", /\bgdp\b|econom|growth|ввп|экономик|ішкі өнім|жіө/],
];
const KIND_WORDS: [Kind, RegExp][] = [
  ["techpark", /tech(?:nology)? ?(?:park|campus)|технопарк|технологическ\S* кампус|технологиялық кампус/], ["university", /universit|университет/], ["school", /school|школ|мектеп/], ["hospital", /hospital|больниц|аурухана/], ["clinic", /clinic|поликлиник|клиник|емхана/],
  ["solar", /solar|солнечн|күн электр/], ["powerplant", /power (?:plant|station)|электростанц|электр станц/], ["recycling", /recycl|переработк|қайта өңде/], ["police", /police|полиц/], ["fire", /fire station|пожарн|өрт сөндір/],
  ["oilwell", /\boil\b|нефт|мұнай/], ["mine", /\bmine\b|\bmining\b|\bore\b|шахт|рудник|кеніш|шахта/], ["quarry", /quarry|карьер/], ["farm", /\bfarm|greenhouse|теплиц|\sферм|жылыжай|шаруашылы/],
  ["carwash", /car ?wash|автомойк|мойк|көлік жуу/], ["fuel", /(?:gas|petrol|fuel|filling) station|заправк|азс|жанармай/], ["diner", /diner|burger|cafe|бургерн|кафе|дәмхана/], ["shops", /\bshops\b|corner shop|магазин|дүкен/],
  ["transit", /(?:transit|metro|bus|tram|train) (?:station|stop)|станци[яюий]|остановк|көлік станция/], ["factory", /factor(?:y|ies)|завод|фабрик|зауыт/], ["warehouse", /warehouse|склад|қойма/], ["mall", /\bmall|shopping|торгов\S* центр|сауда орталы/],
  ["skyscraper", /skyscraper|небоскр|зәулім/], ["office", /office|офис|кеңсе/], ["tower", /residential tower|жил\S* башн|тұрғын мұнара/], ["apartments", /apartment|многоэтаж|жил\S* комплекс|тұрғын үй кешен/], ["house", /\bhouses\b|жил\S* дом|тұрғын үйлер/], ["park", /\bparks?\b|(?:^|\s)парк|саябақ/], ["government", /city hall|civic|администрати|әкімшілік/],
];
const THEME_WORDS: [Theme, RegExp][] = [
  ["industry", /industr|промышл|завод|өнеркәсіп/], ["education", /educat|school|образован|школ|білім/], ["healthcare", /health|medic|медицин|здравоохр|денсаулық/], ["transport", /transport|transit|traffic|транспорт|дорог|көлік/], ["housing", /hous|жиль|тұрғын үй/],
  ["environment", /environment|green|ecolog|эколог|озелен|экология|жасыл/], ["technology", /tech|innovat|технолог|инновац/], ["energy", /energ|энерг|энергия/], ["safety", /safety|police|безопасн|қауіпсіз/], ["maintenance", /maintenance|repair|ремонт|содержани|жөндеу|күтім/],
];
const POLICY_WORDS: [string, RegExp][] = [
  ["taxReduction", /(?:cut|lower|reduc\w*|decreas\w*) (?:the )?tax|(?:сниз|уменьш|сниж|сократ)\S* налог|салық\S* (?:төменде|азайт)/], ["freeTransit", /free (?:public )?trans|бесплатн\S* (?:общественн\S* )?транспорт|тегін (?:қоғамдық )?көлік/],
];
const NUMBERS: Record<string, number> = { a: 1, one: 1, two: 2, three: 3, four: 4, five: 5, six: 6, один: 1, одну: 1, одна: 1, два: 2, две: 2, три: 3, четыре: 4, пять: 5, шесть: 6, бір: 1, екі: 2, үш: 3, төрт: 4, бес: 5, алты: 6 };
/** Parts of the question that name what must not get worse. */
const PROTECT_AFTER = /(?:without|not? (?:increas|worsen|hurt)\w*|but keep|без (?:роста|увеличения|ухудшения|повышения|вреда)|не (?:увелич|ухудш|повыш|поднима|наруш)\S*)\s+(.{3,80})/;
const PROTECT_BEFORE = /([^,.;]{3,60})\s\S*(?:арттырмай|көбейтпей|нашарлатпай|өсірмей|төмендетпей)/;

const find = <T,>(text: string, list: [T, RegExp][]) => list.map(([id, re]) => ({ id, at: text.search(re) })).filter((x) => x.at >= 0).toSorted((a, b) => a.at - b.at).map((x) => x.id);

export function parseIntent(question: string): Intent {
  const text = " " + question.toLowerCase().replace(/ё/g, "е").replace(/\s+/g, " ") + " ";
  const guard = text.match(PROTECT_AFTER) ?? text.match(PROTECT_BEFORE);
  const main = guard ? text.replace(guard[0], " ") : text;
  const goals = find(main, GOAL_WORDS), protect = guard ? find(guard[1], GOAL_WORDS).map((g) => GOAL_ROW[g]) : [];
  const money = text.match(/([\d][\d\s.,]*)\s*(million|mln|\bm\b|billion|bln|\bbn\b|млн|миллион|млрд|миллиард)/);
  const amount = money ? Number(money[1].replace(/\s/g, "").replace(",", ".")) * (/^(b|млрд|миллиард)/.test(money[2]) ? 1000 : 1) : NaN;
  const kind = find(main, KIND_WORDS)[0] ?? null;
  const counted = main.replace(money?.[0] ?? "\0", " ").match(/(?:^|\s)(\d{1,2}|a|one|two|three|four|five|six|один|одну|одна|два|две|три|четыре|пять|шесть|бір|екі|үш|төрт|бес|алты)\s/);
  const years = text.match(/(\d{1,2})\s*(?:years?|лет|год|жыл)/);
  let policy: string | null = POLICIES.find((p) => [en, ru, kk].some((d) => text.includes((d as Record<string, string>)["policy." + p.id].toLowerCase().replace(/ё/g, "е"))))?.id ?? find(main, POLICY_WORDS)[0] ?? null;
  const themes = find(main, THEME_WORDS).slice(0, 4);
  const comparing = /compar|versus|\bvs\b|\bor\b.*\?|сравн|или|салыстыр|әлде/.test(main) && themes.length > 1;
  const where = /which district|where|what district|какому? район|в каком|какой район|где |қай аудан|қайда|қай жер/.test(main);
  const what = /what (?:happens|if|would)|should|\bbuild\b|что будет|что если|если|стоит ли|построить|не болады|егер|салсақ|салу керек/.test(main);
  const type: Intent["type"] = comparing ? "compare" : where && kind ? "where" : what && (kind || policy) ? "whatIf" : goals.length ? "improve" : policy || kind ? "whatIf" : "status";
  if (type !== "whatIf") policy = null;
  const goal = goals[0] ?? "balanced";
  const status = /status|how is|how's|advice|advise|recommend|improve|help|next|как дела|что делать|совет|посовет|улучш|порекоменд|не істеу|кеңес|жақсарт/.test(text);
  return {
    type, goal: type === "compare" ? "balanced" : goal, protect: protect.filter((k) => k !== GOAL_ROW[goal]), budget: Number.isFinite(amount) && amount > 0 ? amount : null,
    kind: kind && kind !== "road" ? kind : null, count: Math.min(10, Math.max(1, counted ? (NUMBERS[counted[1]] ?? Number(counted[1])) || 1 : 1)), policy, themes,
    months: years ? Math.min(240, Math.max(12, Number(years[1]) * 12)) : 60, understood: type !== "status" || status,
  };
}
export type { RowKey };
