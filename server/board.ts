import { randomBytes } from "node:crypto";
import { createCity, reduce } from "@/sim/engine";
import { digest, parseState } from "@/sim/schema";
import { TERM, totalScore } from "@/sim/term";
import type { CityState, Command } from "@/sim/types";
import type { KV } from "./kv";

/** One line of the table of mayors. The owner never leaves the server. */
interface Row { owner: string; id: string; name: string; city: string; seed: number; score: number; votes: number[]; terms: number; kept: number; share: string; at: string }
export type BoardRow = Omit<Row, "owner"> & { place: number; mine: boolean };
interface Share { state: CityState; at: string }
interface ShareIndex { list: { id: string; digest: string }[] }
export const BOARD_SIZE = 100, MAX_SHARES = 12;
const BOARD = "v2/board", shareKey = (id: string) => "v2/share/" + id, indexKey = (owner: string) => `v2/${owner}/shares`;

/** Why a city cannot be in the table. */
export type Unranked = "noTerm" | "lateStart" | "noLog" | "changedRules";
/**
 * Plays the whole game again from the first month and counts the points itself.
 * A number sent by the browser is never used, an edited file has no log.
 */
export function verify(state: CityState, log: Command[] | undefined): { ok: true; score: number } | { ok: false; reason: Unranked } {
  const results = state.mayor?.results ?? [];
  if (!results.length) return { ok: false, reason: "noTerm" };
  if (!log) return { ok: false, reason: "noLog" };
  if (results[0].month !== TERM) return { ok: false, reason: "lateStart" };
  let s: CityState | null = createCity(state.seed);
  for (const c of log) { const r = reduce(s, c); if (!r.ok) { s = null; break; } s = r.state; }
  // The name of a new city is chosen before the first command and is not part of the log
  if (!s || digest({ ...s, name: "" }) !== digest({ ...state, name: "" })) return { ok: false, reason: "changedRules" };
  return { ok: true, score: totalScore(s.mayor!) };
}

export function board(kv: KV) {
  const read = async () => (await kv.read<{ rows: Row[] }>(BOARD)) ?? { value: { rows: [] as Row[] }, tag: null };
  const show = (rows: Row[], owner: string): BoardRow[] => rows.map(({ owner: o, ...r }, i) => ({ ...r, place: i + 1, mine: o === owner }));
  async function change(owner: string, fn: (rows: Row[]) => Row[]) {
    for (let i = 0; i < 6; i++) {
      const { value, tag } = await read(), rows = fn(value.rows);
      if (rows === value.rows || (await kv.write(BOARD, { rows }, tag))) return show(rows, owner);
      await new Promise((r) => setTimeout(r, 20 + Math.random() * 60 * i));
    }
    throw new Error("The board keeps changing");
  }

  /** Stores a copy that anyone with the link can look at. The same city always gets the same link. */
  async function share(owner: string, state: CityState): Promise<string> {
    const print = digest(state);
    for (let i = 0; i < 4; i++) {
      const found = await kv.read<ShareIndex>(indexKey(owner)), list = found?.value.list ?? [], known = list.find((s) => s.digest === print);
      if (known) return known.id;
      const id = randomBytes(6).toString("hex");
      // A link from the table stays alive, otherwise the oldest one gives way
      const kept = new Set((await read()).value.rows.map((r) => r.share)), spare = list.filter((s) => !kept.has(s.id)).slice(MAX_SHARES - 1);
      await kv.write(shareKey(id), { state, at: new Date().toISOString() } satisfies Share, null);
      if (await kv.write(indexKey(owner), { list: [{ id, digest: print }, ...list.filter((s) => !spare.includes(s))] }, found?.tag ?? null)) {
        await Promise.all(spare.map((s) => kv.remove(shareKey(s.id))));
        return id;
      }
      await kv.remove(shareKey(id));
    }
    throw new Error("Links keep changing");
  }
  return {
    share,
    async shared(id: string) { const r = await kv.read<Share>(shareKey(id)); return r ? { state: parseState(r.value.state), at: r.value.at } : null; },
    top: async (owner: string) => show((await read()).value.rows, owner),
    /** Adds the best result of an owner. A weaker one changes only the name. */
    async publish(owner: string, name: string, state: CityState, score: number) {
      const results = state.mayor!.results, link = await share(owner, state);
      const row: Row = {
        owner, id: randomBytes(6).toString("hex"), name, city: state.name, seed: state.seed, score, votes: results.map((r) => r.votes), terms: results.length,
        kept: results.reduce((a, r) => a + r.pledges.filter((p) => p.kept).length, 0), share: link, at: new Date().toISOString(),
      };
      return change(owner, (rows) => {
        const mine = rows.find((r) => r.owner === owner), next = mine && mine.score >= score ? { ...mine, name } : row;
        return [...rows.filter((r) => r.owner !== owner), next].toSorted((a, b) => b.score - a.score || a.at.localeCompare(b.at)).slice(0, BOARD_SIZE);
      });
    },
    withdraw: (owner: string) => change(owner, (rows) => (rows.some((r) => r.owner === owner) ? rows.filter((r) => r.owner !== owner) : rows)),
  };
}
