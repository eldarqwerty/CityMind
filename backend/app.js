import express from "express";
import { createHash, randomBytes } from "node:crypto";
import { z } from "zod";
import { openStore } from "./store.js";
import { advance, compare, snapshot, toggle } from "./engine.js";
import { createCouncil, narrator } from "./council.js";

const id = z.int().min(0).max(4),
  version = z.int().nonnegative(),
  days = z.int().min(1).max(365);
const session = z.strictObject({
  seed: z
    .array(id)
    .max(5)
    .refine((s) => new Set(s).size === s.length)
    .default([]),
});
const command = z.discriminatedUnion("type", [
  z.strictObject({ version, type: z.literal("toggle"), id }),
  z.strictObject({ version, type: z.literal("advance"), days }),
]);
const scenario = z.strictObject({ version, id, days: days.default(30) });
const analysis = scenario.extend({ llm: z.boolean().default(false) });
export function createApp({
  env = process.env,
  store = openStore(env),
  fetcher = fetch,
} = {}) {
  const app = express();
  app.disable("x-powered-by");
  const council = createCouncil(narrator(env, fetcher));
  const llmEnabled = Boolean(env.OPENAI_API_KEY);
  const conflict = (res) =>
    res
      .status(409)
      .json({ error: "Город изменился в другой вкладке. Обновите данные." });
  app.use(
    "/api",
    (req, res, next) => {
      res.set("Cache-Control", "no-store");
      if (
        req.method === "POST" &&
        (!req.is("application/json") ||
          req.get("X-CityMind") !== "1" ||
          req.get("Sec-Fetch-Site") === "cross-site")
      )
        return res
          .status(403)
          .json({ error: "Нужен запрос из приложения CityMind." });
      next();
    },
    express.json({ limit: "4kb" }),
  );
  app.get("/api/health", (_, res) => res.json({ ok: true }));
  app.use("/api", (req, res, next) => {
    let token = req.headers.cookie?.match(
      /(?:^|;\s*)cm_sid=([a-f0-9]{64})(?:;|$)/,
    )?.[1];
    if (!token) {
      if (req.method !== "POST" || req.path !== "/session")
        return res.status(401).json({ error: "Откройте новую сессию города." });
      token = randomBytes(32).toString("hex");
      res.cookie("cm_sid", token, {
        httpOnly: true,
        secure:
          Boolean(env.VERCEL) ||
          req.secure ||
          req.get("x-forwarded-proto") === "https",
        sameSite: "lax",
        maxAge: 31536000000,
      });
    }
    req.owner = createHash("sha256").update(token).digest("hex");
    next();
  });
  function respond(res, state, v) {
    return res.json({ ...snapshot(state, v), llmEnabled });
  }
  app.post("/api/session", async (req, res) => {
    const { seed } = session.parse(req.body);
    const { state, version } = await store.read(req.owner, seed);
    respond(res, state, version);
  });
  app.get("/api/state", async (req, res) => {
    const { state, version } = await store.read(req.owner);
    respond(res, state, version);
  });
  app.get("/api/history", async (req, res) =>
    res.json(await store.log(req.owner)),
  );
  app.post("/api/commands", async (req, res) => {
    const cmd = command.parse(req.body);
    const { state, version } = await store.read(req.owner);
    if (cmd.version !== version) return conflict(res);
    const next =
      cmd.type === "advance" ? advance(state, cmd.days) : toggle(state, cmd.id);
    if (!(await store.save(req.owner, version + 1, next, cmd)))
      return conflict(res);
    respond(res, next, version + 1);
  });
  app.post("/api/forecast", async (req, res) => {
    const { version, id, days } = scenario.parse(req.body);
    const current = await store.read(req.owner);
    if (current.version !== version) return conflict(res);
    res.json(compare(current.state, id, days));
  });
  app.post("/api/council", async (req, res) => {
    const { version, id, days, llm } = analysis.parse(req.body);
    const current = await store.read(req.owner);
    if (current.version !== version) return conflict(res);
    const useLLM =
      llm &&
      llmEnabled &&
      (await store.reserve(Number(env.LLM_DAILY_LIMIT ?? 50)));
    const { reports, decision, summary, mode, forecast } = await council.invoke(
      { city: current.state, id, days, useLLM },
    );
    res.json({
      version,
      id,
      days,
      reports: reports.sort((a, b) => a.i - b.i),
      decision,
      summary,
      mode: llm && !useLLM ? "unavailable" : mode,
      now: forecast.timeline[0],
      end: forecast.timeline.at(-1),
    });
  });
  app.use("/api", (_, res) =>
    res.status(404).json({ error: "Маршрут не найден." }),
  );
  app.use((err, req, res, next) => {
    if (err instanceof z.ZodError || err.type === "entity.parse.failed")
      return res.status(400).json({ error: "Проверьте параметры запроса." });
    if (err.status === 413)
      return res.status(413).json({ error: "Слишком большой запрос." });
    console.error("CityMind API", err.name, err.code);
    res
      .status(500)
      .json({ error: "Сервер не смог обработать запрос. Повторите попытку." });
  });
  return app;
}
