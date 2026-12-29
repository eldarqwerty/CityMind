import { createCity, MAX_ADVANCE, reduce } from "@/sim/engine";
import { DEFAULT_SEED } from "@/sim/layout";
import { digest, migrate, parseState } from "@/sim/schema";
import type { CityState, Command, ErrorCode } from "@/sim/types";
import type { KV } from "./kv";

export interface SlotInfo { id: string; name: string; city: string; month: number; population: number; cash: number; savedAt: string; auto: boolean }
/**
 * log: every command since the first month. With it the server can play the whole game again.
 * It is missing in imported cities and in those that began before the log existed.
 */
interface Envelope { schema: 2; version: number; state: CityState; applied: string[]; savedAt: string; log?: Command[] }
interface SlotIndex { slots: SlotInfo[] }
export interface Envelop { version: number; state: CityState }
export type Applied = { ok: true; version: number; digest: string; state: CityState; repeated?: boolean } | { ok: false; status: 409 | 422; error: ErrorCode | "conflict"; version: number };
export const MAX_SLOTS = 8, MAX_AUTO = 4, MAX_LOG = 3000;

const now = () => new Date().toISOString();
const key = (owner: string, name: string) => `v2/${owner}/${name}`;
const wrap = (state: CityState, version: number, log?: Command[], applied: string[] = []): Envelope => ({ schema: 2, version, state, applied, savedAt: now(), ...(log ? { log } : {}) });
/** Continues the log. Months in a row become one entry: the clock stops at an election in both cases. */
function record(log: Command[] | undefined, commands: Command[]) {
  if (!log) return undefined;
  const out = [...log];
  for (const c of commands) {
    const last = out.at(-1);
    if (c.type === "advance" && last?.type === "advance" && last.months + c.months <= MAX_ADVANCE) out[out.length - 1] = { type: "advance", months: last.months + c.months };
    else out.push(c);
  }
  return out.length > MAX_LOG ? undefined : out;
}
/** A stored city in the current format. A city that has not begun yet gets a log. */
function current(value: Envelope): Envelope {
  const state = migrate(value.state) as CityState;
  const untouched = !value.log && state.month === 0 && !state.decisions.length && !state.mayor && digest(state) === digest(createCity(state.seed, state.name));
  return state === value.state && !untouched ? value : { ...value, state, ...(untouched ? { log: [] } : {}) };
}

export function cities(kv: KV) {
  async function open(owner: string): Promise<{ envelope: Envelope; tag: string }> {
    const k = key(owner, "city");
    const found = await kv.read<Envelope>(k);
    if (found) return { envelope: current(found.value), tag: found.tag };
    await kv.write(k, wrap(createCity(), 0, []), null);
    const created = await kv.read<Envelope>(k);
    if (!created) throw new Error("City was not stored");
    return { envelope: created.value, tag: created.tag };
  }

  /** Applies commands in order. A repeated request with the same command identifiers changes nothing. */
  async function apply(owner: string, version: number, commands: { id: string; command: Command }[], onlyRepeat = false): Promise<Applied> {
    const { envelope, tag } = await open(owner);
    const fresh = commands.filter((c) => !envelope.applied.includes(c.id));
    if (!fresh.length) return { ok: true, version: envelope.version, digest: digest(envelope.state), state: envelope.state, repeated: true };
    if (onlyRepeat) return { ok: false, status: 409, error: "conflict", version: envelope.version };
    if (envelope.version !== version || fresh.length !== commands.length) return { ok: false, status: 409, error: "conflict", version: envelope.version };
    let state = envelope.state;
    for (const { command } of fresh) {
      const r = reduce(state, command);
      if (!r.ok) return { ok: false, status: 422, error: r.error, version: envelope.version };
      state = r.state;
    }
    const next = wrap(state, version + 1, record(envelope.log, fresh.map((c) => c.command)), [...fresh.map((c) => c.id), ...envelope.applied].slice(0, 60));
    if (!(await kv.write(key(owner, "city"), next, tag))) return { ok: false, status: 409, error: "conflict", version: envelope.version };
    // A checkpoint at every fifth year and before council plans makes long runs reversible
    if (Math.floor(state.month / 60) > Math.floor(envelope.state.month / 60) || fresh.some((c) => c.command.type === "plan")) await save(owner, "", envelope, true).catch(() => {});
    return { ok: true, version: next.version, digest: digest(state), state };
  }

  /** Replaces the current city (new game, import, restore). The previous one stays as an automatic checkpoint. */
  async function replace(owner: string, state: CityState, log?: Command[]): Promise<Envelop> {
    for (let i = 0; i < 3; i++) {
      const { envelope, tag } = await open(owner);
      if (envelope.state.month > 0 || envelope.state.placed.length || envelope.state.policies.length) await save(owner, "", envelope, true);
      const next = wrap(state, envelope.version + 1, log);
      if (await kv.write(key(owner, "city"), next, tag)) return { version: next.version, state };
    }
    throw new Error("The city keeps changing");
  }

  const index = async (owner: string) => (await kv.read<SlotIndex>(key(owner, "slots"))) ?? { value: { slots: [] as SlotInfo[] }, tag: null };
  async function save(owner: string, name: string, { state, log }: Pick<Envelope, "state" | "log">, auto = false): Promise<SlotInfo[] | null> {
    const id = crypto.randomUUID().slice(0, 8);
    const last = state.history.at(-1)!;
    const info: SlotInfo = { id, name: name.trim().slice(0, 40), city: state.name, month: state.month, population: last[1], cash: state.cash, savedAt: now(), auto };
    for (let i = 0; i < 4; i++) {
      const { value, tag } = await index(owner);
      if (!auto && value.slots.filter((s) => !s.auto).length >= MAX_SLOTS) return null;
      if (i === 0) await kv.write(key(owner, "slot-" + id), wrap(state, 0, log), null);
      const autos = value.slots.filter((s) => s.auto), dropped = auto ? autos.slice(MAX_AUTO - 1) : [];
      const slots = [info, ...value.slots.filter((s) => !dropped.includes(s))];
      if (await kv.write(key(owner, "slots"), { slots }, tag)) {
        await Promise.all(dropped.map((s) => kv.remove(key(owner, "slot-" + s.id))));
        return slots;
      }
    }
    throw new Error("Slots keep changing");
  }
  return {
    read: async (owner: string): Promise<Envelop> => { const { envelope } = await open(owner); return { version: envelope.version, state: envelope.state }; },
    /** The city together with its log, for the leaderboard. */
    history: async (owner: string) => { const { envelope } = await open(owner); return { state: envelope.state, log: envelope.log }; },
    apply, replace: (owner: string, state: CityState) => replace(owner, state),
    create: (owner: string, seed = DEFAULT_SEED, name?: string) => replace(owner, createCity(seed, name || undefined), []),
    slots: async (owner: string) => (await index(owner)).value.slots,
    save: async (owner: string, name: string) => save(owner, name, (await open(owner)).envelope),
    async load(owner: string, id: string) {
      const slot = (await index(owner)).value.slots.find((s) => s.id === id);
      const found = slot && (await kv.read<Envelope>(key(owner, "slot-" + id)));
      return found ? replace(owner, parseState(found.value.state), found.value.log) : null;
    },
    async remove(owner: string, id: string) {
      for (let i = 0; i < 4; i++) {
        const { value, tag } = await index(owner);
        if (!value.slots.some((s) => s.id === id)) return value.slots;
        const slots = value.slots.filter((s) => s.id !== id);
        if (await kv.write(key(owner, "slots"), { slots }, tag)) { await kv.remove(key(owner, "slot-" + id)); return slots; }
      }
      throw new Error("Slots keep changing");
    },
    /** Shared daily limit for external model calls. */
    async reserve(limit: number) {
      const k = "v2/usage/" + now().slice(0, 10);
      for (let i = 0; i < 4; i++) {
        const r = await kv.read<{ calls: number }>(k), calls = (r?.value.calls ?? 0) + 1;
        if (calls > limit) return false;
        if (await kv.write(k, { calls }, r?.tag ?? null)) return true;
      }
      return false;
    },
  };
}
