import { readFileSync } from "node:fs";
import { beforeEach, describe, expect, it } from "vitest";
import { DELETE, GET as TOP, POST as PUBLISH } from "@/app/api/v2/board/route";
import { GET as CITY, POST as COMMAND, PUT as NEW } from "@/app/api/v2/city/route";
import { POST as IMPORT } from "@/app/api/v2/import/route";
import { GET as SHARED } from "@/app/api/v2/share/[id]/route";
import { POST as SHARE } from "@/app/api/v2/share/route";
import { POST as SLOT } from "@/app/api/v2/slots/route";
import { BOARD_SIZE, MAX_SHARES } from "@/server/board";
import { memoryKV, setKV, type KV } from "@/server/kv";
import type { CityState, Command } from "@/sim/types";

let cookie = "", kv: KV, n = 0;
const call = async (fn: (r: Request) => Promise<Response>, method = "GET", data?: unknown) => {
  const r = await fn(new Request("http://localhost/api", { method, headers: { "Content-Type": "application/json", "X-CityMind": "1", ...(cookie ? { cookie } : {}) }, body: data === undefined ? undefined : JSON.stringify(data) }));
  const set = r.headers.get("set-cookie");
  if (set) cookie = set.split(";")[0];
  return { status: r.status, body: await r.json() };
};
const shared = async (id: string) => { const r = await SHARED(new Request("http://localhost/api"), { params: Promise.resolve({ id }) }); return { status: r.status, body: await r.json() }; };
const send = async (...commands: Command[]) => { const { body } = await call(CITY); const r = await call(COMMAND, "POST", { version: body.version, commands: commands.map((command) => ({ id: "board-command-" + n++, command })) }); expect(r.status).toBe(200); return r.body.state as CityState; };
const term: Command = { type: "office", pledges: ["jobs", "air", "trade"] };
/** A new visitor with a finished term. */
const mayor = async (seed: number, ...more: Command[]) => { cookie = ""; await call(NEW, "PUT", { seed, name: "City " + seed }); return send(term, ...more, { type: "advance", months: 48 }); };
/** Changes the stored city past the rules. */
const forge = async (fn: (e: { state: CityState; log?: Command[] }) => object) => {
  const { createHash } = await import("node:crypto"), key = `v2/${createHash("sha256").update(cookie.split("=")[1]).digest("hex")}/city`, r = (await kv.read<{ state: CityState; log?: Command[] }>(key))!;
  expect(await kv.write(key, { ...r.value, ...fn(r.value) }, r.tag)).toBe(true);
};
beforeEach(() => { cookie = ""; setKV((kv = memoryKV())); });

describe("table of mayors", () => {
  it("counts the points on the server and shows the best result of everyone", async () => {
    const a = await mayor(7);
    const one = await call(PUBLISH, "POST", { name: "Аружан" });
    expect(one.status).toBe(200);
    expect(one.body.rows).toEqual([expect.objectContaining({ place: 1, mine: true, name: "Аружан", score: a.mayor!.results[0].score, votes: [a.mayor!.results[0].votes], terms: 1 })]);
    const first = cookie, b = await mayor(99, { type: "policy", id: "startupGrants", on: true });
    const two = await call(PUBLISH, "POST", { name: "Second" });
    expect(two.body.rows).toHaveLength(2);
    expect(two.body.rows.map((r: { score: number }) => r.score)).toEqual([a, b].map((s) => s.mayor!.results[0].score).toSorted((x, y) => y - x));
    expect(JSON.stringify(two.body)).not.toMatch(/owner|[a-f0-9]{64}/);
    cookie = first;
    // The same person has one line, a new name replaces the old one
    const again = await call(PUBLISH, "POST", { name: "Aruzhan" });
    expect(again.body.rows.filter((r: { mine: boolean }) => r.mine)).toHaveLength(1);
    expect(again.body.rows.find((r: { mine: boolean }) => r.mine).name).toBe("Aruzhan");
    expect((await call(DELETE, "DELETE", {})).body.rows).toHaveLength(1);
    expect((await call(TOP)).body.rows).toHaveLength(1);
  });
  it("refuses a city without a finished term, a late start and an imported city", async () => {
    await call(CITY);
    expect((await call(PUBLISH, "POST", { name: "Early" })).body.error).toBe("noTerm");
    await send({ type: "advance", months: 12 }, term, { type: "advance", months: 48 });
    expect((await call(PUBLISH, "POST", { name: "Late" })).body.error).toBe("lateStart");
    const state = await mayor(7);
    await call(IMPORT, "POST", { state });
    expect((await call(PUBLISH, "POST", { name: "Import" })).body.error).toBe("noLog");
    expect((await call(TOP)).body.rows).toEqual([]);
  });
  it("finds a forged result by playing the game again", async () => {
    await mayor(7);
    await forge(({ state }) => ({ state: { ...state, mayor: { ...state.mayor!, results: state.mayor!.results.map((r) => ({ ...r, votes: 99, score: 9999 })) } } }));
    expect(await call(PUBLISH, "POST", { name: "Cheat" })).toMatchObject({ status: 422, body: { error: "changedRules" } });
    await mayor(7);
    await forge(({ log }) => ({ log: [{ type: "policy", id: "startupGrants", on: true }, ...log!] }));
    expect((await call(PUBLISH, "POST", { name: "Cheat" })).body.error).toBe("changedRules");
    await mayor(7);
    await forge(() => ({ log: [{ type: "advance", months: 241 }] }));
    expect((await call(PUBLISH, "POST", { name: "Cheat" })).body.error).toBe("changedRules");
  });
  it("does not accept points or markup from the browser", async () => {
    await mayor(7);
    expect((await call(PUBLISH, "POST", { name: "Me", score: 9999 })).status).toBe(400);
    for (const name of ["<b>x</b>", "x", "https://a.b", "a".repeat(25), "", "a\nb"]) expect((await call(PUBLISH, "POST", { name })).status, name).toBe(400);
  });
  it("keeps the log through commands in parts, saves and renaming, and drops it with an import", async () => {
    cookie = "";
    await call(NEW, "PUT", { seed: 42, name: "Slots" });
    await send(term, { type: "advance", months: 20 });
    const { body: { slots } } = await call(SLOT, "POST", { action: "save", name: "half" });
    await send({ type: "rename", name: "Other" }, { type: "advance", months: 28 });
    expect((await call(PUBLISH, "POST", { name: "Whole" })).status).toBe(200);
    expect((await call(SLOT, "POST", { action: "load", id: slots[0].id })).body.state.month).toBe(20);
    for (let i = 0; i < 4; i++) await send({ type: "advance", months: 7 });
    expect((await call(PUBLISH, "POST", { name: "Half" })).status).toBe(200);
  });
  it("holds a limited number of lines and survives simultaneous entries", async () => {
    const rows = Array.from({ length: BOARD_SIZE }, (_, i) => ({ owner: "x" + i, id: String(i), name: "N" + i, city: "C", seed: 1, score: 9000 - i, votes: [60], terms: 1, kept: 3, share: "0", at: "2027" }));
    await kv.write("v2/board", { rows }, null);
    await mayor(7);
    const low = await call(PUBLISH, "POST", { name: "Low" });
    expect(low.body.rows).toHaveLength(BOARD_SIZE);
    expect(low.body.rows.some((r: { mine: boolean }) => r.mine)).toBe(false);
    await kv.remove("v2/board");
    const cookies: string[] = [];
    for (const seed of [1, 2, 3, 4]) { await mayor(seed); cookies.push(cookie); }
    await Promise.all(cookies.map((c) => PUBLISH(new Request("http://localhost/api", { method: "POST", headers: { "Content-Type": "application/json", "X-CityMind": "1", cookie: c }, body: JSON.stringify({ name: "Together" }) }))));
    expect((await call(TOP)).body.rows).toHaveLength(4);
  });
});

describe("a new visitor", () => {
  it("gets a session only with the city, not with a list", async () => {
    const { GET: COUNCIL } = await import("@/app/api/v2/council/route"), { GET: SLOTS } = await import("@/app/api/v2/slots/route");
    for (const list of [TOP, COUNCIL, SLOTS]) { const r = await list(new Request("http://localhost/api")); expect(r.status).toBe(200); expect(r.headers.get("set-cookie")).toBeNull(); }
    expect((await CITY(new Request("http://localhost/api"))).headers.get("set-cookie")).toMatch(/^cm_sid=/);
  });
});

describe("link to a city", () => {
  it("shows a copy that does not change and is the same for the same city", async () => {
    await call(CITY);
    const state = await send({ type: "advance", months: 5 }), one = await call(SHARE, "POST", {}), two = await call(SHARE, "POST", {});
    expect(one.body.id).toMatch(/^[a-f0-9]{12}$/);
    expect(two.body.id).toBe(one.body.id);
    await send({ type: "advance", months: 5 });
    cookie = "";
    const seen = await shared(one.body.id);
    expect(seen.body.state).toEqual(state);
    expect(Object.keys(seen.body).toSorted()).toEqual(["at", "state"]);
    expect((await shared("000000000000")).status).toBe(404);
    expect((await shared("../../etc")).status).toBe(404);
  });
  it("replaces the oldest links but keeps the one from the table", async () => {
    await mayor(7);
    const { body: { rows } } = await call(PUBLISH, "POST", { name: "Keeper" });
    const ids: string[] = [];
    for (let i = 0; i < MAX_SHARES + 3; i++) { await send({ type: "rename", name: "City v" + i }); ids.push((await call(SHARE, "POST", {})).body.id); }
    expect((await shared(rows[0].share)).status).toBe(200);
    expect((await shared(ids[0])).status).toBe(404);
    expect((await shared(ids.at(-1)!)).status).toBe(200);
  });
});

describe("cities stored before elections", () => {
  it("open in the new format and take commands, but have no log", async () => {
    await call(CITY);
    const state = JSON.parse(readFileSync("tests/fixtures/city-v2.json", "utf8"));
    await forge(() => ({ state, log: undefined }));
    const { body } = await call(CITY);
    expect(body.state).toMatchObject({ schema: 4, mayor: null, month: state.month });
    expect((await send({ type: "advance", months: 1 })).month).toBe(state.month + 1);
    await send(term, { type: "advance", months: 48 });
    expect((await call(PUBLISH, "POST", { name: "Veteran" })).body.error).toBe("noLog");
  });
  it("count from the first month when nothing has happened yet", async () => {
    await call(CITY);
    await forge(({ state }) => { const { mayor: _, requests: __, land: ____, ledger: { trade: ___, resources: _____, ...ledger }, ...rest } = state; return { state: { ...rest, ledger, schema: 2 }, log: undefined }; });
    await send(term, { type: "advance", months: 48 });
    expect((await call(PUBLISH, "POST", { name: "Fresh" })).status).toBe(200);
  });
});
