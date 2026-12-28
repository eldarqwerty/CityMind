import { z } from "zod";
import { body, handle, json, session } from "@/server/http";
import { parseState } from "@/sim/schema";

export const dynamic = "force-dynamic";
/** A damaged file is rejected before anything is written. */
export const POST = handle(async (req) => {
  const { state } = await body(req, z.strictObject({ state: z.unknown() }), 900_000);
  const valid = parseState(state);
  const { owner, store, cookie } = session(req);
  return json(await store.replace(owner, valid), 200, cookie);
});
