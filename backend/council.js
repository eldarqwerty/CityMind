import { StateGraph, Annotation, START, END } from "@langchain/langgraph";
import { projects } from "../classic/catalog.js";
import { compare, toggle } from "./engine.js";

const roles = [
  ["housing", "Демография", 500, 1248000],
  ["mobility", "Транспорт", 1, 70],
  ["environment", "Экология", 1, 82],
  ["power", "Энергетика", 1, 89],
  ["health", "Здоровье", 1, 78],
];
const mean = (rows, i) =>
  rows.reduce((sum, r) => sum + r.scenario[i] - r.baseline[i], 0) / rows.length;
const round = (x) => Math.round(x * 10) / 10;
// Each specialist can search for a compensating intervention if its own service deteriorates.
function specialist(i) {
  const [, name, scale, floor] = roles[i];
  return ({ city, forecast }) => {
    const { timeline, id, days } = forecast;
    const delta = mean(timeline, i);
    const worst = Math.min(...timeline.map((r) => r.scenario[i]));
    const score = delta / scale;
    const vote = score < -0.2 ? "против" : score > 0.2 ? "за" : "нейтрально";
    let mitigation = null;
    if (score < -0.2) {
      const proposed = toggle(city, id);
      const options = projects.flatMap(([label], j) => {
        if (j === id || proposed.chosen.includes(j)) return [];
        const gain = mean(compare(proposed, j, days).timeline, i);
        return gain > 0 ? [{ id: j, label, gain: round(gain) }] : [];
      });
      mitigation = options.sort((a, b) => b.gain - a.gain)[0] ?? null;
    }
    return {
      reports: [
        {
          i,
          name,
          vote,
          delta: round(delta),
          worst,
          floor,
          risk: worst < floor,
          mitigation,
          score: round(score),
        },
      ],
    };
  };
}
const State = Annotation.Root({
  city: Annotation(),
  id: Annotation(),
  days: Annotation(),
  useLLM: Annotation(),
  forecast: Annotation(),
  reports: Annotation({ reducer: (a, b) => a.concat(b), default: () => [] }),
  decision: Annotation(),
  summary: Annotation(),
  mode: Annotation(),
});
function chair({ reports }) {
  const risks = reports.filter((r) => r.risk && r.delta < 0);
  const balance = reports.reduce(
    (sum, r) => sum + Math.max(-4, Math.min(4, r.score)),
    0,
  );
  const decision = risks.length
    ? "Сначала снизить риски"
    : balance > 0
      ? "Поддержать изменение"
      : "Сохранить текущий план";
  const positive = reports.filter((r) => r.vote === "за").length;
  const negative = reports.filter((r) => r.vote === "против").length;
  return {
    decision,
    mode: "local",
    summary:
      decision +
      ". За — " +
      positive +
      ", против — " +
      negative +
      ", воздержались — " +
      (reports.length - positive - negative) +
      ".",
  };
}
export function createCouncil(narrate) {
  const graph = new StateGraph(State)
    .addNode("simulate", ({ city, id, days }) => ({
      forecast: compare(city, id, days),
    }))
    .addEdge(START, "simulate");
  for (const [i, [key]] of roles.entries()) {
    graph.addNode(key, specialist(i)).addEdge("simulate", key);
  }
  return graph
    .addNode("chair", chair)
    .addEdge(
      roles.map((r) => r[0]),
      "chair",
    )
    .addConditionalEdges("chair", (s) => (s.useLLM ? "explain" : END), [
      "explain",
      END,
    ])
    .addNode("explain", async (state) => {
      try {
        const summary = await narrate({
          project: projects[state.id][0],
          action: state.forecast.action,
          days: state.days,
          decision: state.decision,
          reports: state.reports,
        });
        return { summary, mode: "llm" };
      } catch {
        return { mode: "fallback" };
      }
    })
    .addEdge("explain", END)
    .compile();
}
export function narrator(env, fetcher = fetch) {
  return async (data) => {
    const response = await fetcher(
      (env.OPENAI_BASE_URL || "https://api.openai.com/v1").replace(/\/$/, "") +
        "/chat/completions",
      {
        method: "POST",
        signal: AbortSignal.timeout(12000),
        redirect: "error",
        headers: {
          "Content-Type": "application/json",
          Authorization: "Bearer " + env.OPENAI_API_KEY,
        },
        body: JSON.stringify({
          model: env.OPENAI_MODEL || "gpt-4o-mini",
          max_completion_tokens: 350,
          messages: [
            {
              role: "system",
              content:
                "Ты секретарь совета. Объясни на русском принятое решение в трёх предложениях. apply означает запуск проекта, remove означает отмену. Назови главный компромисс и возможную компенсацию из отчётов. Не выдумывай показатели и не меняй решение.",
            },
            { role: "user", content: JSON.stringify(data) },
          ],
        }),
      },
    );
    if (!response.ok) throw Error("Provider unavailable");
    const text = (await response.json()).choices?.[0]?.message?.content?.trim();
    if (!text) throw Error("Empty response");
    return text.slice(0, 1600);
  };
}
