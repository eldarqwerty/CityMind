import { json } from "@/server/http";
export const dynamic = "force-dynamic";
export function GET() {
  const e = process.env;
  return json({ ok: true, schema: 2, storage: e.TURSO_DATABASE_URL ? "turso" : e.BLOB_READ_WRITE_TOKEN ? "blob" : e.VERCEL ? "none" : "file", ai: !!e.OPENAI_API_KEY });
}
