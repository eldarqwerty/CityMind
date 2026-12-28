import { BlobPreconditionFailedError, type get, type put } from "@vercel/blob";
import { expect, it } from "vitest";
import { cities } from "@/server/cities";
import { blobKV } from "@/server/kv";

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
