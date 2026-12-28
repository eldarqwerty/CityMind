import { z } from "zod";
import { body, handle, json, Refusal, session } from "@/server/http";

export const dynamic = "force-dynamic";
const id = z.string().regex(/^[a-f0-9-]{8}$/);
export const GET = handle(async (req) => {
  const { owner, store, cookie } = session(req);
  return json({ slots: await store.slots(owner) }, 200, cookie);
});
export const POST = handle(async (req) => {
  const input = await body(req, z.discriminatedUnion("action", [
    z.strictObject({ action: z.literal("save"), name: z.string().max(40) }), z.strictObject({ action: z.literal("load"), id }), z.strictObject({ action: z.literal("delete"), id }),
  ]));
  const { owner, store, cookie } = session(req);
  if (input.action === "save") {
    const slots = await store.save(owner, input.name);
    if (!slots) throw new Refusal(409, "slotsFull");
    return json({ slots }, 200, cookie);
  }
  if (input.action === "delete") return json({ slots: await store.remove(owner, input.id) }, 200, cookie);
  const loaded = await store.load(owner, input.id);
  if (!loaded) throw new Refusal(404, "notFound");
  return json(loaded, 200, cookie);
});
