import { get, put, BlobPreconditionFailedError } from "@vercel/blob";
import { initial } from "./engine.js";

// A compressed answer carries a weak ETag (W/"…"), which never matches in a conditional write.
// So the file is requested without compression and a weak mark is removed.
export const plain = { "Accept-Encoding": "identity" };
export const strongTag = (etag) => etag.replace(/^W\//, "");

// Keep one current state and the last 50 commands together for atomic replacement.
export function blobStore(token, io = { get, put }) {
  const options = { token, access: "private" };
  async function load(key) {
    const data = await io.get(key, {
      ...options,
      useCache: false,
      headers: plain,
    });
    if (!data) return null;
    return {
      value: await new Response(data.stream).json(),
      etag: strongTag(data.blob.etag),
    };
  }
  async function replace(key, previous, value) {
    try {
      await io.put(key, JSON.stringify(value), {
        ...options,
        contentType: "application/json",
        addRandomSuffix: false,
        ...(previous
          ? { ifMatch: previous.etag, allowOverwrite: true }
          : { allowOverwrite: false }),
      });
      return true;
    } catch (e) {
      if (e instanceof BlobPreconditionFailedError) return false;
      if (!previous && (await load(key))) return false;
      throw e;
    }
  }
  return documentStore(load, replace);
}

/** The same city document over any storage with conditional writes. */
export function documentStore(load, replace) {
  const path = (owner) => "cities/" + owner + ".json";
  const event = (version, command) => ({
    version,
    command,
    created_at: new Date().toISOString(),
  });
  async function read(owner, seed = []) {
    const key = path(owner);
    const existing = await load(key);
    if (existing) return existing.value;
    const start = {
      state: initial(seed),
      version: 0,
      events: [event(0, { type: "init", seed })],
    };
    if (await replace(key, null, start)) return start;
    return (await load(key)).value;
  }
  async function save(owner, version, state, command) {
    const key = path(owner);
    const previous = await load(key);
    if (previous?.value.version !== version - 1) return false;
    return replace(key, previous, {
      state,
      version,
      events: [event(version, command), ...previous.value.events.slice(0, 49)],
    });
  }
  async function reserve(limit) {
    const key = "usage/" + new Date().toISOString().slice(0, 10) + ".json";
    const previous = await load(key);
    const calls = (previous?.value.calls ?? 0) + 1;
    return calls <= limit && replace(key, previous, { calls });
  }
  return {
    read,
    save,
    reserve,
    log: async (owner) => (await read(owner)).events,
    close() {},
  };
}
