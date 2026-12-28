import { z } from "zod";
import { body, handle, json, Refusal, session } from "@/server/http";
import { ask, decide, reports, retry } from "@/server/council/service";
import type { CouncilEvent } from "@/server/council/types";
import { openKV } from "@/server/kv";
import { parseState } from "@/sim/schema";

export const dynamic = "force-dynamic";
export const maxDuration = 120;
const locale = z.enum(["en", "ru", "kk"]).default("en"), proposal = z.string().max(20), thread = z.uuid();
const input = z.discriminatedUnion("action", [
  /** `state` is sent only when the city is not on the server, for example without a connected storage */
  z.strictObject({ action: z.literal("ask"), question: z.string().trim().min(2).max(500), locale, state: z.unknown().optional() }),
  z.strictObject({ action: z.literal("decide"), thread, locale, decision: z.discriminatedUnion("action", [
    z.strictObject({ action: z.literal("approve"), proposal }), z.strictObject({ action: z.literal("reject") }), z.strictObject({ action: z.literal("adjust"), proposal, skip: z.array(z.int().min(0).max(11)).max(11) }),
  ]) }),
  z.strictObject({ action: z.literal("retry"), thread, locale }),
]);

/** One JSON object per line, sent as soon as the graph reports it. */
function stream(events: AsyncGenerator<CouncilEvent>, cookie: string | null) {
  const encoder = new TextEncoder();
  return new Response(new ReadableStream({
    async pull(controller) { const { value, done } = await events.next(); if (done) controller.close(); else controller.enqueue(encoder.encode(JSON.stringify(value) + "\n")); },
    async cancel() { await events.return(undefined); },
  }), { headers: { "Content-Type": "application/x-ndjson; charset=utf-8", "Cache-Control": "no-store, no-transform", "X-Accel-Buffering": "no", ...(cookie ? { "Set-Cookie": cookie } : {}) } });
}
export const POST = handle(async (req) => {
  const data = await body(req, input, 900_000);
  if (data.action === "ask" && data.state !== undefined) return stream(ask({ kv: null, store: null, owner: "guest", locale: data.locale }, data.question, parseState(data.state)), null);
  const { owner, store, cookie } = session(req), context = { kv: openKV(), store, owner, locale: data.locale };
  if (data.action === "ask") return stream(ask(context, data.question), cookie);
  const events = data.action === "decide" ? await decide(context, data.thread, data.decision) : await retry(context, data.thread);
  if (!events) throw new Refusal(409, "finished");
  return stream(events, cookie);
});
export const GET = handle(async (req) => { const { owner, cookie } = session(req); return json({ reports: await reports(openKV(), owner) }, 200, cookie); });
