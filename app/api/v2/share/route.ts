import { z } from "zod";
import { board } from "@/server/board";
import { body, handle, json, session } from "@/server/http";
import { openKV } from "@/server/kv";

export const dynamic = "force-dynamic";
/** Publishes a copy of the current city of this session. */
export const POST = handle(async (req) => {
  await body(req, z.strictObject({}));
  const { owner, store, cookie } = session(req);
  return json({ id: await board(openKV()).share(owner, (await store.read(owner)).state) }, 200, cookie);
});
