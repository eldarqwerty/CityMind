import { z } from "zod";
import { body, handle, json, session } from "@/server/http";
import { commandSchema, seedSchema } from "@/sim/schema";

export const dynamic = "force-dynamic";
const ai = () => !!process.env.OPENAI_API_KEY;

export const GET = handle(async (req) => {
  const { owner, store, cookie } = session(req);
  return json({ ...(await store.read(owner)), ai: ai() }, 200, cookie);
});
/** Runs commands on the server. The answer carries a fingerprint, the full state only when the browser asks for it. */
export const POST = handle(async (req) => {
  const { version, commands, digest } = await body(req, z.strictObject({
    version: z.int().min(0), digest: z.string().max(20).optional(),
    commands: z.array(z.strictObject({ id: z.string().min(8).max(40), command: commandSchema })).min(1).max(40),
  }));
  const { owner, store, cookie } = session(req);
  const r = await store.apply(owner, version, commands);
  if (!r.ok) return json({ error: r.error, version: r.version }, r.status, cookie);
  return json({ version: r.version, digest: r.digest, ...(digest === r.digest ? {} : { state: r.state }) }, 200, cookie);
});
export const PUT = handle(async (req) => {
  const { seed, name } = await body(req, z.strictObject({ seed: seedSchema, name: z.string().trim().max(40).optional() }));
  const { owner, store, cookie } = session(req);
  return json(await store.create(owner, seed, name), 200, cookie);
});
