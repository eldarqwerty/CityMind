import { json } from "@/server/http";
import { storageKind } from "@/server/kv";
export const dynamic = "force-dynamic";
export function GET() {
  return json({ ok: true, schema: 2, storage: storageKind(), ai: !!process.env.OPENAI_API_KEY });
}
