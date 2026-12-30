import { createHash, randomBytes } from "node:crypto";
import { z } from "zod";
import { cities } from "./cities";
import { openKV, StorageUnavailable } from "./kv";

export class Refusal extends Error { constructor(readonly status: number, readonly code: string) { super(code); } }
export interface Session { owner: string; cookie: string | null; store: ReturnType<typeof cities> }

/** The anonymous session is shared with the first version: one random cookie, only its hash is stored. */
export function session(req: Request): Session {
  const token = req.headers.get("cookie")?.match(/(?:^|;\s*)cm_sid=([a-f0-9]{64})(?:;|$)/)?.[1];
  const value = token ?? randomBytes(32).toString("hex");
  const secure = !!process.env.VERCEL || req.headers.get("x-forwarded-proto") === "https" || new URL(req.url).protocol === "https:";
  return {
    owner: createHash("sha256").update(value).digest("hex"), store: cities(openKV()),
    cookie: token ? null : `cm_sid=${value}; Path=/; Max-Age=31536000; HttpOnly; SameSite=Lax${secure ? "; Secure" : ""}`,
  };
}
export async function body<T>(req: Request, schema: z.ZodType<T>, limit = 32_000): Promise<T> {
  if (req.headers.get("x-citymind") !== "1" || !req.headers.get("content-type")?.startsWith("application/json") || req.headers.get("sec-fetch-site") === "cross-site") throw new Refusal(403, "forbidden");
  if (Number(req.headers.get("content-length") ?? 0) > limit) throw new Refusal(413, "tooLarge");
  const text = await req.text();
  if (text.length > limit) throw new Refusal(413, "tooLarge");
  let json: unknown;
  try { json = JSON.parse(text); } catch { throw new Refusal(400, "invalid"); }
  return schema.parse(json);
}
export const json = (value: unknown, status = 200, cookie?: string | null) =>
  Response.json(value, { status, headers: { "Cache-Control": "no-store", ...(cookie ? { "Set-Cookie": cookie } : {}) } });

export function handle(fn: (req: Request) => Promise<Response>) {
  return async (req: Request) => {
    try { return await fn(req); } catch (e) {
      if (e instanceof Refusal) return json({ error: e.code }, e.status);
      if (e instanceof z.ZodError) return json({ error: "invalid" }, 400);
      if (e instanceof StorageUnavailable) { console.error("CityMind storage", e.message); return json({ error: "storage" }, 503); }
      // Names and codes only: messages may contain addresses or tokens
      console.error("CityMind API", (e as Error)?.name, (e as { code?: string })?.code ?? "");
      return json({ error: "server" }, 500);
    }
  };
}
