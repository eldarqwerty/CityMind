import { cities } from "@/server/cities";
import type { CouncilEvent } from "@/server/council/types";
import { memoryKV } from "@/server/kv";

export const setup = (env: Record<string, string> = {}, fetcher?: typeof fetch) => { const kv = memoryKV(), store = cities(kv); return { kv, store, owner: "owner-a", locale: "en" as const, env, fetcher }; };
export const all = async (events: AsyncGenerator<CouncilEvent> | null) => { const list: CouncilEvent[] = []; for await (const e of events!) list.push(e); return list; };
export const find = <T extends CouncilEvent["type"]>(list: CouncilEvent[], type: T) => list.filter((e) => e.type === type) as Extract<CouncilEvent, { type: T }>[];
export const EXAMPLES = { jobs: "I have $50 million. How can I reduce unemployment without increasing air pollution?", hospitals: "What happens if we build three hospitals?", school: "Which district needs a new school the most?", compare: "Compare investments in industry and education." };
