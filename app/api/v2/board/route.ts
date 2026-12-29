import { z } from "zod";
import { board, verify } from "@/server/board";
import { body, handle, json, Refusal, session } from "@/server/http";
import { openKV } from "@/server/kv";

export const dynamic = "force-dynamic";
/** Letters, digits and a few signs: no addresses, no markup. */
const name = z.string().trim().regex(/^[\p{L}\p{N}][\p{L}\p{M}\p{N} _'’-]{1,23}$/u);
export const GET = handle(async (req) => {
  // Lists never start a session: two first answers with different cookies would split a new visitor in two
  return json({ rows: await board(openKV()).top(session(req).owner) });
});
/** The browser sends only a name. The city, the moves and the points come from the server. */
export const POST = handle(async (req) => {
  const input = await body(req, z.strictObject({ name }));
  const { owner, store, cookie } = session(req), { state, log } = await store.history(owner), r = verify(state, log);
  if (!r.ok) throw new Refusal(422, r.reason);
  return json({ rows: await board(openKV()).publish(owner, input.name, state, r.score) }, 200, cookie);
});
export const DELETE = handle(async (req) => {
  await body(req, z.strictObject({}));
  const { owner, cookie } = session(req);
  return json({ rows: await board(openKV()).withdraw(owner) }, 200, cookie);
});
