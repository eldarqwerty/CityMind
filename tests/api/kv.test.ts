import { BlobPreconditionFailedError, type get, type put } from "@vercel/blob";
import { expect, it } from "vitest";
import { cities } from "@/server/cities";
import { blobKV, StorageUnavailable, storageKind, supabaseKV } from "@/server/kv";

/** Behaves like private Vercel Blob: files above 1 KB are compressed by the CDN and get a weak ETag. */
function fakeBlob() {
  const files = new Map<string, { body: string; etag: string }>();
  let revision = 0;
  return {
    get: (async (key: string) => {
      const f = files.get(key);
      return f ? { statusCode: 200, stream: new Response(f.body).body, blob: { etag: f.body.length > 1024 ? "W/" + f.etag : f.etag } } : null;
    }) as unknown as typeof get,
    put: (async (key: string, body: string, o: { ifMatch?: string }) => {
      if (files.get(key)?.etag !== o.ifMatch) throw new BlobPreconditionFailedError();
      files.set(key, { body, etag: `"${++revision}"` });
    }) as unknown as typeof put,
  };
}

it("saves a city larger than 1 KB in private Blob and still refuses the slower of two writers", async () => {
  const store = cities(blobKV("test", fakeBlob()));
  const advance = (id: string) => [{ id, command: { type: "advance" as const, months: 1 } }];
  for (let v = 0; v < 5; v++) expect((await store.apply("a", v, advance("step-" + v))).ok).toBe(true);
  const race = await Promise.all([store.apply("a", 5, advance("left")), store.apply("a", 5, advance("right"))]);
  expect(race.map((r) => r.ok).sort()).toEqual([false, true]);
  expect((await store.read("a")).state.month).toBe(6);
});

it("stores cities in Supabase, sends the secret only in the body and reports a refusal", async () => {
  const rows = new Map<string, { rev: number; value: string }>(), seen: string[] = [];
  const fake = (async (url: string, o: RequestInit) => {
    const a = JSON.parse(String(o.body)), row = rows.get(a.item);
    seen.push(url + JSON.stringify(o.headers));
    if (a.secret !== "hidden") return new Response("{}", { status: 401 });
    if (url.endsWith("kv_read")) return Response.json(row ? [row] : []);
    if ((row?.rev ?? null) !== a.expected) return Response.json(false);
    rows.set(a.item, { rev: (row?.rev ?? 0) + 1, value: a.content });
    return Response.json(true);
  }) as unknown as typeof fetch;
  const store = cities(supabaseKV("https://db.test", "public", "hidden", fake)), go = (id: string) => [{ id, command: { type: "advance" as const, months: 1 } }];
  const race = await store.read("a").then(() => Promise.all([store.apply("a", 0, go("left-one")), store.apply("a", 0, go("right-one"))]));
  expect(race.map((r) => r.ok).sort()).toEqual([false, true]);
  expect((await store.read("a")).version).toBe(1);
  expect(seen.join()).not.toContain("hidden");
  await expect(cities(supabaseKV("https://db.test", "public", "wrong", fake)).read("a")).rejects.toThrow(StorageUnavailable);
});
it("prefers Supabase to Blob only when the secret is set", () => {
  const e = { VERCEL: "1", BLOB_READ_WRITE_TOKEN: "x", NEXT_PUBLIC_SUPABASE_URL: "x", NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY: "x" };
  expect(storageKind(e)).toBe("blob"); expect(storageKind({ ...e, CITYMIND_KV_SECRET: "x" })).toBe("supabase"); expect(storageKind({ VERCEL: "1" })).toBe("none");
});
