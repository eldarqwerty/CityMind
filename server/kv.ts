import { BlobPreconditionFailedError, del, get, list, put } from "@vercel/blob";
import { createClient } from "@libsql/client";
import { plain, strongTag } from "@/backend/blob.js";

/** Small versioned key-value store. A write succeeds only when the record has not changed since it was read. */
export interface KV {
  read<T>(key: string): Promise<{ value: T; tag: string } | null>;
  /** tag null means "create only". Returns false on a conflict. */
  write(key: string, value: unknown, tag: string | null): Promise<boolean>;
  remove(key: string): Promise<void>;
}
export class StorageUnavailable extends Error {}

export function memoryKV(): KV {
  const data = new Map<string, { text: string; rev: number }>();
  return {
    async read(key) { const r = data.get(key); return r ? { value: JSON.parse(r.text), tag: String(r.rev) } : null; },
    async write(key, value, tag) {
      const r = data.get(key);
      if ((r ? String(r.rev) : null) !== tag) return false;
      data.set(key, { text: JSON.stringify(value), rev: (r?.rev ?? 0) + 1 });
      return true;
    },
    async remove(key) { data.delete(key); },
  };
}

export function blobKV(token: string, io = { get, put }): KV {
  const options = { token, access: "private" as const };
  const read: KV["read"] = async (key) => {
    const r = await io.get(key + ".json", { ...options, useCache: false, headers: plain });
    return r?.stream ? { value: await new Response(r.stream).json(), tag: strongTag(r.blob.etag) } : null;
  };
  return {
    read,
    async write(key, value, tag) {
      try {
        await io.put(key + ".json", JSON.stringify(value), { ...options, contentType: "application/json", addRandomSuffix: false, ...(tag ? { ifMatch: tag, allowOverwrite: true } : { allowOverwrite: false }) });
        return true;
      } catch (e) {
        if (e instanceof BlobPreconditionFailedError || (!tag && (await read(key)))) return false;
        throw e;
      }
    },
    async remove(key) {
      const found = await list({ token, prefix: key + ".json", limit: 1 });
      if (found.blobs[0]) await del(found.blobs[0].url, { token });
    },
  };
}

export function sqlKV(url: string, authToken?: string): KV {
  const db = createClient({ url, authToken });
  let ready: Promise<unknown> | undefined;
  const setup = () => (ready ??= db.execute("CREATE TABLE IF NOT EXISTS kv (key TEXT PRIMARY KEY, rev INTEGER NOT NULL, value TEXT NOT NULL, updated_at TEXT DEFAULT CURRENT_TIMESTAMP)").catch((e) => { ready = undefined; throw e; }));
  return {
    async read(key) {
      await setup();
      const row = (await db.execute({ sql: "SELECT rev, value FROM kv WHERE key = ?", args: [key] })).rows[0];
      return row ? { value: JSON.parse(String(row.value)), tag: String(row.rev) } : null;
    },
    async write(key, value, tag) {
      await setup();
      const text = JSON.stringify(value);
      const r = tag === null
        ? await db.execute({ sql: "INSERT INTO kv(key, rev, value) VALUES(?, 1, ?) ON CONFLICT(key) DO NOTHING", args: [key, text] })
        : await db.execute({ sql: "UPDATE kv SET rev = rev + 1, value = ?, updated_at = CURRENT_TIMESTAMP WHERE key = ? AND rev = ?", args: [text, key, Number(tag)] });
      return r.rowsAffected === 1;
    },
    async remove(key) { await setup(); await db.execute({ sql: "DELETE FROM kv WHERE key = ?", args: [key] }); },
  };
}

let kv: KV | undefined;
/** The same precedence as in the first version: Turso, then private Blob, then a local file. */
export function openKV(env: NodeJS.ProcessEnv = process.env): KV {
  if (kv) return kv;
  if (env.TURSO_DATABASE_URL) kv = sqlKV(env.TURSO_DATABASE_URL, env.TURSO_AUTH_TOKEN);
  else if (env.BLOB_READ_WRITE_TOKEN) kv = blobKV(env.BLOB_READ_WRITE_TOKEN);
  else if (env.VERCEL) throw new StorageUnavailable();
  else kv = sqlKV("file:" + (env.CITYMIND_DB ?? "citymind.db"));
  return kv;
}
export const setKV = (value: KV | undefined) => { kv = value; };
