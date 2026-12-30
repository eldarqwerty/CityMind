// The storage functions of supabase/migrations/20261231000000_storage.sql. The publishable key only reaches the interface,
// the secret opens the space of this deployment.
export class StorageUnavailable extends Error {}

export const supabaseReady = (env) => Boolean(env.CITYMIND_KV_SECRET && env.NEXT_PUBLIC_SUPABASE_URL && env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY);

export function rpc(url, key, secret, fetcher = fetch) {
  return async (name, args) => {
    const r = await fetcher(`${url}/rest/v1/rpc/${name}`, {
      method: "POST",
      headers: { apikey: key, "Content-Type": "application/json" },
      body: JSON.stringify({ secret, ...args }),
      cache: "no-store",
      signal: AbortSignal.timeout(8000),
    });
    if (!r.ok) throw new StorageUnavailable(`${name} ${r.status}`);
    return r.status === 204 ? null : r.json();
  };
}
