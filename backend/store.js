import { blobStore, documentStore } from "./blob.js";
import { rpc, supabaseReady } from "./supabase.js";
import { createClient } from "@libsql/client";
import { initial } from "./engine.js";
export function supabaseStore(call) {
  return documentStore(
    async (item) => {
      const [row] = await call("kv_read", { item });
      return row ? { value: JSON.parse(row.value), etag: row.rev } : null;
    },
    (item, previous, value) => call("kv_write", { item, content: JSON.stringify(value), expected: previous?.etag ?? null }),
  );
}
export function openStore(env = process.env) {
  if (!env.TURSO_DATABASE_URL && supabaseReady(env))
    return supabaseStore(rpc(env.NEXT_PUBLIC_SUPABASE_URL, env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY, env.CITYMIND_KV_SECRET));
  if (!env.TURSO_DATABASE_URL && env.BLOB_READ_WRITE_TOKEN)
    return blobStore(env.BLOB_READ_WRITE_TOKEN);
  if (env.VERCEL && !/^libsql:\/\//.test(env.TURSO_DATABASE_URL ?? ""))
    throw Error("Vercel requires a remote Turso database");
  const db = createClient({
    url: env.TURSO_DATABASE_URL || "file:citymind.db",
    authToken: env.TURSO_AUTH_TOKEN,
  });
  let ready;
  function setup() {
    return (ready ??= db
      .batch(
        [
          "CREATE TABLE IF NOT EXISTS revisions (owner TEXT NOT NULL, version INTEGER NOT NULL, state TEXT NOT NULL, command TEXT NOT NULL, created_at TEXT DEFAULT CURRENT_TIMESTAMP, PRIMARY KEY(owner,version))",
          "CREATE TABLE IF NOT EXISTS usage (bucket TEXT PRIMARY KEY, calls INTEGER NOT NULL)",
        ],
        "write",
      )
      .catch((e) => {
        ready = null;
        throw e;
      }));
  }
  async function save(owner, version, state, command) {
    await setup();
    // A unique next revision is the compare-and-swap, including across instances.
    const result = await db.execute({
      sql: "INSERT INTO revisions(owner,version,state,command) VALUES(?,?,?,?) ON CONFLICT(owner,version) DO NOTHING",
      args: [owner, version, JSON.stringify(state), JSON.stringify(command)],
    });
    return result.rowsAffected === 1;
  }
  async function read(owner, seed = []) {
    await setup();
    const query = {
      sql: "SELECT version,state FROM revisions WHERE owner=? ORDER BY version DESC LIMIT 1",
      args: [owner],
    };
    let row = (await db.execute(query)).rows[0];
    if (!row) {
      const state = initial(seed);
      if (await save(owner, 0, state, { type: "init", seed }))
        return { version: 0, state };
      row = (await db.execute(query)).rows[0];
    }
    return { version: row.version, state: JSON.parse(row.state) };
  }
  async function log(owner) {
    await setup();
    const result = await db.execute({
      sql: "SELECT version,command,created_at FROM revisions WHERE owner=? ORDER BY version DESC LIMIT 50",
      args: [owner],
    });
    return result.rows.map((r) => ({ ...r, command: JSON.parse(r.command) }));
  }
  async function reserve(limit) {
    await setup();
    if (!(limit > 0)) return false;
    const r = await db.execute({
      sql: "INSERT INTO usage(bucket,calls) VALUES(date('now'),1) ON CONFLICT(bucket) DO UPDATE SET calls=calls+1 WHERE calls<?",
      args: [limit],
    });
    return r.rowsAffected === 1;
  }
  return { save, read, log, reserve, close: () => db.close() };
}
