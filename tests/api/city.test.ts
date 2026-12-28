import { beforeEach, describe, expect, it } from "vitest";
import { GET, POST, PUT } from "@/app/api/v2/city/route";
import { POST as IMPORT } from "@/app/api/v2/import/route";
import { GET as SLOTS, POST as SLOT } from "@/app/api/v2/slots/route";
import { memoryKV, setKV } from "@/server/kv";
import { findSites } from "@/sim/scenario";
import { digest } from "@/sim/schema";
import { reduce } from "@/sim/engine";
import type { CityState, Command } from "@/sim/types";

let cookie = "";
const call = async (fn: (r: Request) => Promise<Response>, method = "GET", data?: unknown, headers: Record<string, string> = {}) => {
  const r = await fn(new Request("http://localhost/api", { method, headers: { "Content-Type": "application/json", "X-CityMind": "1", ...(cookie ? { cookie } : {}), ...headers }, body: data === undefined ? undefined : JSON.stringify(data) }));
  const set = r.headers.get("set-cookie");
  if (set) cookie = set.split(";")[0];
  return { status: r.status, body: await r.json(), set };
};
let n = 0;
const wrap = (command: Command) => ({ id: "test-command-" + n++, command });
beforeEach(() => { cookie = ""; setKV(memoryKV()); });

describe("city API", () => {
  it("creates one city per anonymous session and hides the cookie from scripts", async () => {
    const a = await call(GET);
    expect(a.status).toBe(200);
    expect(a.set).toMatch(/HttpOnly; SameSite=Lax/);
    expect((await call(GET)).set).toBeNull();
    await call(POST, "POST", { version: a.body.version, commands: [wrap({ type: "advance", months: 3 })] });
    const first = cookie;
    cookie = "";
    expect((await call(GET)).body.state.month).toBe(0);
    cookie = first;
    expect((await call(GET)).body.state.month).toBe(3);
  });
  it("charges for a building exactly once, also when the request is repeated", async () => {
    const { body: { state, version } } = await call(GET);
    const s = findSites(state, "clinic", 1)[0];
    const commands = [wrap({ type: "build", kind: "clinic", x: s.x, z: s.z, rot: s.rot })];
    const one = await call(POST, "POST", { version, commands }), two = await call(POST, "POST", { version, commands });
    expect([one.status, two.status]).toEqual([200, 200]);
    expect(two.body.version).toBe(version + 1);
    expect(two.body.state.cash).toBe(state.cash - 13);
    expect(two.body.state.placed).toHaveLength(1);
  });
  it("rejects overlap, overspending and unknown commands without a change", async () => {
    const { body: { state, version } } = await call(GET);
    const s = findSites(state, "clinic", 1)[0], build = { type: "build", kind: "clinic", x: s.x, z: s.z, rot: s.rot } as const;
    const twice = await call(POST, "POST", { version, commands: [wrap(build), wrap(build)] });
    expect([twice.status, twice.body.error]).toEqual([422, "occupied"]);
    const poor = await call(POST, "POST", { version, commands: [wrap({ type: "policy", id: "renewableTransition", on: true }), wrap({ type: "policy", id: "technologyPark", on: true }), wrap({ type: "policy", id: "downtownRedevelopment", on: true }), wrap({ type: "policy", id: "universityDevelopment", on: true })] });
    expect([poor.status, poor.body.error]).toEqual([422, "funds"]);
    expect((await call(POST, "POST", { version, commands: [{ id: "abcdefgh", command: { type: "cash", value: 1e9 } }] })).status).toBe(400);
    expect((await call(GET)).body).toMatchObject({ version, state: { cash: state.cash } });
  });
  it("lets only one of several concurrent commands through", async () => {
    const { body: { version } } = await call(GET);
    const results = await Promise.all(Array.from({ length: 6 }, () => call(POST, "POST", { version, commands: [wrap({ type: "advance", months: 1 })] })));
    expect(results.filter((r) => r.status === 200)).toHaveLength(1);
    expect(results.filter((r) => r.status === 409)).toHaveLength(5);
    expect((await call(GET)).body.state.month).toBe(1);
  });
  it("gives the browser and the server the same result", async () => {
    const { body: { state, version } } = await call(GET);
    const commands: Command[] = [{ type: "tax", key: "business", value: 0.09 }, { type: "policy", id: "greenCity", on: true }, { type: "advance", months: 60 }];
    const local = commands.reduce((s: CityState, c) => { const r = reduce(s, c); if (!r.ok) throw new Error(r.error); return r.state; }, state);
    const r = await call(POST, "POST", { version, digest: digest(local), commands: commands.map(wrap) });
    expect(r.body.digest).toBe(digest(local));
    expect(r.body.state).toBeUndefined();
  });
  it("refuses foreign pages, large bodies and broken JSON", async () => {
    const data = { version: 0, commands: [wrap({ type: "advance", months: 1 })] };
    expect((await call(POST, "POST", data, { "sec-fetch-site": "cross-site" })).status).toBe(403);
    expect((await call(POST, "POST", data, { "X-CityMind": "0" })).status).toBe(403);
    expect((await call(POST, "POST", { ...data, junk: "x".repeat(40_000) })).status).toBe(413);
  });
});

describe("saves", () => {
  it("keeps slots, restores them and leaves a checkpoint of the replaced city", async () => {
    const { body: { version } } = await call(GET);
    await call(POST, "POST", { version, commands: [wrap({ type: "advance", months: 12 })] });
    const { body: { slots } } = await call(SLOT, "POST", { action: "save", name: "Year one" });
    await call(POST, "POST", { version: version + 1, commands: [wrap({ type: "advance", months: 24 })] });
    const loaded = await call(SLOT, "POST", { action: "load", id: slots[0].id });
    expect(loaded.body.state.month).toBe(12);
    const after = (await call(SLOTS)).body.slots;
    expect(after.map((s: { auto: boolean; month: number }) => [s.auto, s.month])).toEqual([[true, 36], [false, 12]]);
    expect((await call(SLOT, "POST", { action: "delete", id: slots[0].id })).body.slots).toHaveLength(1);
    expect((await call(SLOT, "POST", { action: "load", id: slots[0].id })).status).toBe(404);
  });
  it("limits manual slots and isolates owners", async () => {
    await call(GET);
    for (let i = 0; i < 8; i++) expect((await call(SLOT, "POST", { action: "save", name: "s" + i })).status).toBe(200);
    expect((await call(SLOT, "POST", { action: "save", name: "s8" })).body.error).toBe("slotsFull");
    const id = (await call(SLOTS)).body.slots[0].id;
    cookie = "";
    expect((await call(SLOTS)).body.slots).toHaveLength(0);
    expect((await call(SLOT, "POST", { action: "load", id })).status).toBe(404);
  });
  it("imports valid cities, migrates classic saves and rejects damaged files", async () => {
    const { body: { state } } = await call(PUT, "PUT", { seed: 77, name: "Test" });
    const damaged = [{ ...state, cash: "a lot" }, { ...state, month: -1 }, { ...state, mods: { nothing: { level: 2 } } }, { ...state, policies: [{ id: "freeMoney", startedAt: 0 }] }, { hello: 1 }, null];
    for (const bad of damaged) expect((await call(IMPORT, "POST", { state: bad })).status).toBe(400);
    expect((await call(GET)).body.state.name).toBe("Test");
    expect((await call(IMPORT, "POST", { state: { ...state, name: "Copy" } })).body.state.name).toBe("Copy");
    const classic = await call(IMPORT, "POST", { state: { chosen: [0, 2], day: 40, history: [] } });
    expect(classic.body.state.policies.map((p: { id: string }) => p.id)).toEqual(["affordableHousing", "greenCity"]);
  });
});
