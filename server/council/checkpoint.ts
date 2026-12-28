import { MemorySaver } from "@langchain/langgraph";
import type { KV } from "../kv";

interface Stored { thread: string; storage: [string, string, string, string, string | undefined][]; writes: [string, string, [string, string, string, string?]][] }
const pack = (v: Uint8Array | string) => (typeof v === "string" ? v : Buffer.from(v).toString("base64"));
const open = (v: string) => new Uint8Array(Buffer.from(v, "base64"));

/**
 * Checkpoints of the last council question, kept next to the city. The newest checkpoint is enough to continue after
 * a restart of the server or to wait for the decision of the user for days.
 */
export class CouncilCheckpoints {
  readonly saver = new MemorySaver();
  private tag: string | null = null;
  constructor(private readonly kv: KV | null, private readonly owner: string) {}
  private get key() { return `v2/${this.owner}/council`; }

  /** Returns false when another question replaced this one. */
  async load(thread: string): Promise<boolean> {
    const found = await this.kv?.read<Stored>(this.key);
    if (!found || found.value.thread !== thread) return false;
    this.tag = found.tag;
    for (const [ns, id, checkpoint, metadata, parent] of found.value.storage) ((this.saver.storage[thread] ??= {})[ns] ??= {})[id] = [open(checkpoint), open(metadata), parent];
    for (const [outer, inner, [task, channel, value, path]] of found.value.writes) (this.saver.writes[outer] ??= {})[inner] = [task, channel, open(value), path];
    return true;
  }
  async save(thread: string): Promise<void> {
    if (!this.kv) return;
    const storage: Stored["storage"] = [], writes: Stored["writes"] = [];
    for (const [ns, all] of Object.entries(this.saver.storage[thread] ?? {})) {
      const id = Object.keys(all).toSorted().at(-1);
      if (!id) continue;
      const [checkpoint, metadata, parent] = all[id];
      storage.push([ns, id, pack(checkpoint), pack(metadata), parent]);
      for (const [outer, inner] of Object.entries(this.saver.writes)) if (outer.includes(id)) for (const [k, [task, channel, value, path]] of Object.entries(inner)) writes.push([outer, k, [task, channel, pack(value), path]]);
    }
    const value: Stored = { thread, storage, writes };
    // The newest question wins, a parallel older one may lose its checkpoint
    for (let i = 0; i < 3; i++) {
      if (await this.kv.write(this.key, value, this.tag)) return;
      this.tag = (await this.kv.read<Stored>(this.key))?.tag ?? null;
    }
  }
}
