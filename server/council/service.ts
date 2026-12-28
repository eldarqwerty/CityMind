import { randomUUID } from "node:crypto";
import { Command } from "@langchain/langgraph";
import type { CityState } from "@/sim/types";
import type { cities } from "../cities";
import type { KV } from "../kv";
import { CouncilCheckpoints } from "./checkpoint";
import { buildCouncil, type Run } from "./graph";
import { provider } from "./llm";
import type { CouncilEvent, Decision, FinalReport } from "./types";

export interface Archived { month: number; question: string; final: FinalReport; approved: string | null; at: string }
interface Context { kv: KV | null; store: ReturnType<typeof cities> | null; owner: string; locale: Run["locale"]; env?: Record<string, string | undefined>; fetcher?: typeof fetch }

const archiveKey = (owner: string) => `v2/${owner}/reports`;
async function archive(kv: KV, owner: string, entry: Omit<Archived, "at">) {
  for (let i = 0; i < 3; i++) {
    const found = await kv.read<{ list: Archived[] }>(archiveKey(owner));
    if (await kv.write(archiveKey(owner), { list: [{ ...entry, at: new Date().toISOString() }, ...(found?.value.list ?? [])].slice(0, 10) }, found?.tag ?? null)) return;
  }
}
export const reports = async (kv: KV, owner: string) => (await kv.read<{ list: Archived[] }>(archiveKey(owner)))?.value.list ?? [];

function setup(c: Context, thread: string, city?: CityState) {
  const env = c.env ?? process.env, daily = Number(env.LLM_DAILY_LIMIT ?? 50), checkpoints = new CouncilCheckpoints(c.kv, c.owner);
  // Without a shared counter the limit cannot be guaranteed, so the paid service is not called
  const llm = c.store ? provider(env, () => c.store!.reserve(Number.isFinite(daily) ? daily : 50), c.fetcher) : null;
  const run: Run = { thread, owner: c.owner, locale: c.locale, store: city ? null : c.store, city, llm, archive: c.kv ? (entry) => archive(c.kv!, c.owner, entry) : undefined };
  return { graph: buildCouncil(run, checkpoints.saver), checkpoints, llm, config: { configurable: { thread_id: thread }, recursionLimit: 60 } };
}
type Council = ReturnType<typeof setup>;
async function* follow({ graph, checkpoints, config }: Council, input: Parameters<Council["graph"]["stream"]>[0], thread: string, stored: boolean): AsyncGenerator<CouncilEvent> {
  try {
    for await (const event of await graph.stream(input, { ...config, streamMode: "custom" })) yield event as CouncilEvent;
    const s = await graph.getState(config);
    if (stored) await checkpoints.save(thread);
    if (s.next.includes("approval")) yield { type: "approval", reason: s.values.notice, proposal: s.values.decision?.action === "adjust" && s.values.notice === "ready" ? "edited" : (s.values.final?.recommended ?? null) };
  } catch (e) {
    console.error("CityMind council", (e as Error)?.name);
    // Finished steps stay available for a retry
    if (stored) await checkpoints.save(thread).catch(() => {});
    yield { type: "error", code: "council" };
  }
}
export async function* ask(c: Context, question: string, city?: CityState): AsyncGenerator<CouncilEvent> {
  const thread = randomUUID(), council = setup(c, thread, city);
  yield { type: "thread", id: thread, mode: council.llm ? "ai" : "local" };
  yield* follow(council, { question }, thread, !city);
}
/** Returns null when there is nothing to decide: the thread is finished, replaced or unknown. */
export async function decide(c: Context, thread: string, decision: Decision): Promise<AsyncGenerator<CouncilEvent> | null> {
  const council = setup(c, thread);
  if (!(await council.checkpoints.load(thread))) return null;
  const s = await council.graph.getState(council.config);
  if (!s.next.includes("approval")) return null;
  return follow(council, new Command({ resume: decision }), thread, true);
}
/** Continues a question that failed in the middle, from the last finished step. */
export async function retry(c: Context, thread: string): Promise<AsyncGenerator<CouncilEvent> | null> {
  const council = setup(c, thread);
  if (!(await council.checkpoints.load(thread))) return null;
  const s = await council.graph.getState(council.config);
  if (!s.next.length || s.next.includes("approval")) return null;
  return follow(council, null as never, thread, true);
}
