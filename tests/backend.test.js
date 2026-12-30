import { test } from "node:test";
import assert from "node:assert/strict";
import { mkdtemp } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { once } from "node:events";
import { createServer } from "node:http";
import {
  initial,
  advance,
  toggle,
  measure,
  compare,
  snapshot,
} from "../backend/engine.js";
import { createCouncil } from "../backend/council.js";
import { createApp } from "../backend/app.js";
import { openStore } from "../backend/store.js";

test("All project combinations stay bounded and forecasts match committed days", () => {
  for (let mask = 0; mask < 32; mask++) {
    const city = initial([0, 1, 2, 3, 4].filter((i) => mask & (1 << i)));
    const saved = structuredClone(city);
    const end = advance(city, 365);
    for (const row of snapshot(end, 0).history) {
      assert.ok(row[0] > 0 && row.slice(1).every((x) => x >= 0 && x <= 100));
    }
    const forecast = compare(city, 1, 365).timeline;
    assert.equal(forecast.length, 366);
    assert.deepEqual(
      forecast.at(-1).scenario,
      measure(advance(toggle(city, 1), 365)),
    );
    assert.deepEqual(forecast.at(-1).baseline, measure(end));
    assert.deepEqual(city, saved);
  }
});
test("Coupling, reversible same-day choices and frozen history", () => {
  const city = initial();
  assert.deepEqual(measure(city), [1248500, 74, 86, 92, 81]);
  assert.equal(measure(toggle(city, 2))[2], 93);
  const housing = toggle(city, 0);
  assert.deepEqual(toggle(housing, 0), city);
  assert.ok(
    measure(toggle(housing, 1))[1] - measure(housing)[1] >
      measure(toggle(city, 1))[1] - measure(city)[1],
  );
  const tomorrow = advance(housing, 1);
  assert.deepEqual(toggle(tomorrow, 0).past.at(-1), measure(housing));
  assert.notEqual(tomorrow.residents, advance(city, 1).residents);
  assert.deepEqual(advance(tomorrow, 29), advance(housing, 30));
});
test("Compiled LangGraph executes five specialists and joins before chair", async () => {
  const graph = createCouncil();
  const nodes = [];
  for await (const step of await graph.stream(
    { city: initial(), id: 0, days: 30, useLLM: false },
    { streamMode: "updates" },
  ))
    nodes.push(...Object.keys(step));
  assert.equal(nodes[0], "simulate");
  assert.deepEqual(nodes.slice(1, -1).sort(), [
    "environment",
    "health",
    "housing",
    "mobility",
    "power",
  ]);
  assert.equal(nodes.at(-1), "chair");
  const { reports, mode } = await graph.invoke({
    city: initial(),
    id: 0,
    days: 30,
    useLLM: false,
  });
  assert.equal(mode, "local");
  assert.equal(reports.find((r) => r.i === 1).mitigation.id, 1);
});
test("Durable SQLite survives closing the connection and rejects stale writes", async () => {
  const dir = await mkdtemp(join(tmpdir(), "citymind-"));
  const env = { TURSO_DATABASE_URL: "file:" + join(dir, "test.db") };
  const store = openStore(env);
  const { state } = await store.read("a", [2]);
  const next = advance(state, 7);
  assert.equal(
    await store.save("a", 1, next, { type: "advance", days: 7 }),
    true,
  );
  store.close();
  const reopened = openStore(env);
  assert.deepEqual(await reopened.read("a"), { version: 1, state: next });
  assert.equal(await reopened.save("a", 1, state, {}), false);
  reopened.close();
  assert.throws(() => openStore({ VERCEL: "1" }), /remote/);
});
async function listen(t, server) {
  server.listen(0, "127.0.0.1");
  await once(server, "listening");
  t.after(() => new Promise((resolve) => server.close(resolve)));
  return "http://127.0.0.1:" + server.address().port;
}
async function fixture(t, env = {}) {
  const store = openStore({ TURSO_DATABASE_URL: "file::memory:" });
  t.after(() => store.close());
  const url = await listen(t, createServer(createApp({ store, env })));
  return () => {
    let cookie = "";
    return async (path, body, status = 200, headers = {}) => {
      const r = await fetch(url + "/api/" + path, {
        method: body ? "POST" : "GET",
        headers: {
          cookie,
          "content-type": "application/json",
          "x-citymind": "1",
          ...headers,
        },
        body: JSON.stringify(body),
      });
      const value = await r.json();
      assert.equal(r.status, status, JSON.stringify(value));
      if (r.headers.has("set-cookie")) {
        const field = r.headers.get("set-cookie");
        assert.match(field, /HttpOnly/);
        cookie = field.split(";")[0];
      }
      return value;
    };
  };
}
test("HTTP session migration, isolation, input and origin checks", async (t) => {
  const client = await fixture(t);
  const a = client(),
    b = client();
  await a("state", undefined, 401);
  await a("session", {}, 403, { "x-citymind": "" });
  await a("session", { seed: [3, 3] }, 400);
  assert.deepEqual((await a("session", { seed: [3] })).chosen, [3]);
  assert.deepEqual((await a("session", { seed: [1] })).chosen, [3]);
  assert.deepEqual((await b("session", {})).chosen, []);
  for (const bad of [
    { type: "toggle", id: 5 },
    { type: "advance", days: -5 },
    { type: "advance", days: 366 },
    { type: "advance", days: 2.2 },
    { type: "toggle", id: 0, residents: 1 },
  ]) {
    await a("commands", { version: 0, ...bad }, 400);
  }
  assert.equal((await a("state")).version, 0);
});
test("Concurrent commands commit once, council and forecast are read-only", async (t) => {
  const a = (await fixture(t))();
  await a("session", {});
  const request = { version: 0, id: 2, days: 7 };
  const plan = await a("forecast", request);
  const analysis = await a("council", request);
  assert.deepEqual(analysis.end, plan.timeline.at(-1));
  assert.equal(analysis.reports.length, 5);
  const cmd = { version: 0, type: "toggle", id: 2 };
  const results = await Promise.allSettled([
    a("commands", cmd),
    a("commands", cmd),
  ]);
  assert.equal(results.filter((r) => r.status === "fulfilled").length, 1);
  assert.match(
    results.find((r) => r.status === "rejected").reason.message,
    /409/,
  );
  await a("council", request, 409);
  assert.deepEqual(
    (await a("commands", { type: "advance", version: 1, days: 7 })).numbers,
    analysis.end.scenario,
  );
  assert.deepEqual(
    (await a("history")).map((r) => r.version),
    [2, 1, 0],
  );
});
test("Server-only Chat Completions over HTTP, failure fallback and shared quota", async (t) => {
  const calls = [];
  const endpoint = await listen(
    t,
    createServer(async (req, res) => {
      let body = "";
      for await (const part of req) body += part;
      calls.push({
        url: req.url,
        auth: req.headers.authorization,
        body: JSON.parse(body),
      });
      res.writeHead(calls.length === 1 ? 200 : 503, {
        "Content-Type": "application/json",
      });
      res.end(
        JSON.stringify({
          choices: [{ message: { content: "Ответ тестового сервера" } }],
        }),
      );
    }),
  );
  const client = await fixture(t, {
    OPENAI_BASE_URL: endpoint + "/v1",
    OPENAI_API_KEY: "test-key",
    LLM_DAILY_LIMIT: "2",
  });
  const a = client();
  const session = await a("session", {});
  assert.ok(!JSON.stringify(session).includes("test-key"));
  const data = { version: 0, id: 2, llm: true };
  const local = await a("council", { ...data, llm: false });
  assert.equal(calls.length, 0);
  const ai = await a("council", data);
  assert.equal(ai.mode, "llm");
  assert.equal(ai.summary, "Ответ тестового сервера");
  assert.equal(calls[0].url, "/v1/chat/completions");
  assert.equal(calls[0].auth, "Bearer test-key");
  assert.equal(JSON.parse(calls[0].body.messages[1].content).reports.length, 5);
  const fallback = await a("council", data);
  assert.equal(fallback.mode, "fallback");
  assert.equal(fallback.summary, local.summary);
  const b = client();
  await b("session", {});
  assert.equal((await b("council", data)).mode, "unavailable");
  assert.equal(calls.length, 2);
});
test("Private blob storage keeps a command log and conditional writes", async () => {
  const { blobStore } = await import("../backend/blob.js");
  const { BlobPreconditionFailedError } = await import("@vercel/blob");
  const files = new Map();
  let revision = 0;
  const store = blobStore("test", {
    async get(k, opts) {
      assert.equal(opts.useCache, false);
      const file = files.get(k);
      return (
        file && {
          stream: new Response(file.body).body,
          // The CDN compresses files above 1 KB and marks their ETag as weak
          blob: {
            etag: file.body.length > 1024 ? `W/${file.etag}` : file.etag,
          },
        }
      );
    },
    async put(k, body, opts) {
      assert.equal(opts.access, "private");
      if (files.get(k)?.etag !== opts.ifMatch)
        throw new BlobPreconditionFailedError();
      files.set(k, { body, etag: `"${++revision}"` });
    },
  });
  const { state } = await store.read("foo");
  const save = () =>
    store.save("foo", 1, advance(state, 1), { type: "advance", days: 1 });
  assert.deepEqual((await Promise.all([save(), save()])).sort(), [false, true]);
  assert.equal((await store.log("foo")).length, 2);
  assert.equal((await store.read("foo")).state.day, 1);
  for (let v = 2; v < 30; v++)
    assert.ok(await store.save("foo", v, state, { type: "toggle", id: 0 }));
  assert.equal(await store.reserve(1), true);
  assert.equal(await store.reserve(1), false);
});

test("The database storage keeps classic cities with conditional writes", async () => {
  const { supabaseStore } = await import("../backend/store.js");
  const rows = new Map();
  const store = supabaseStore(async (name, { item, content, expected }) => {
    const row = rows.get(item);
    if (name === "kv_read") return row ? [row] : [];
    if ((row?.rev ?? null) !== expected) return false;
    rows.set(item, { rev: (row?.rev ?? 0) + 1, value: content });
    return true;
  });
  const { state } = await store.read("foo", [2]);
  const save = () => store.save("foo", 1, advance(state, 1), { type: "advance", days: 1 });
  assert.deepEqual((await Promise.all([save(), save()])).sort(), [false, true]);
  assert.equal((await store.read("foo")).state.day, 1);
  assert.equal((await store.log("foo")).length, 2);
  assert.equal(await store.reserve(1), true);
  assert.equal(await store.reserve(1), false);
});
