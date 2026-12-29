import { board } from "@/server/board";
import { handle, json, Refusal } from "@/server/http";
import { openKV } from "@/server/kv";

export const dynamic = "force-dynamic";
export const GET = (req: Request, { params }: { params: Promise<{ id: string }> }) => handle(async () => {
  const { id } = await params;
  const found = /^[a-f0-9]{12}$/.test(id) ? await board(openKV()).shared(id) : null;
  if (!found) throw new Refusal(404, "notFound");
  return json(found);
})(req);
