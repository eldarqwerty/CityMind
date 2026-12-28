import { describe, expect, it } from "vitest";
import { ask, decide, reports, retry } from "@/server/council/service";
import { createCity } from "@/sim/engine";
import { all, EXAMPLES, find, setup } from "./council";

describe("Decision of the user", () => {
  it("applies the approved plan once, exactly as in the forecast", async () => {
    const c = setup(), events = await all(ask(c, EXAMPLES.jobs)), { id } = find(events, "thread")[0];
    const chosen = find(events, "approval")[0].proposal!, plan = find(events, "final")[0].proposals.find((p) => p.id === chosen)!;
    const cash = (await c.store.read(c.owner)).state.cash;
    const done = await all(await decide(c, id, { action: "approve", proposal: chosen }));
    expect(find(done, "applied")).toHaveLength(1);
    const { state, version } = await c.store.read(c.owner);
    expect(state.cash).toBeCloseTo(cash - plan.cost, 1);
    expect(await decide(c, id, { action: "approve", proposal: chosen })).toBeNull();
    expect((await c.store.read(c.owner)).version).toBe(version);
    expect((await reports(c.kv, c.owner))[0]).toMatchObject({ approved: chosen, question: EXAMPLES.jobs });
  });
  it("keeps the city after a rejection", async () => {
    const c = setup(), events = await all(ask(c, EXAMPLES.school)), before = await c.store.read(c.owner);
    const done = await all(await decide(c, find(events, "thread")[0].id, { action: "reject" }));
    expect(find(done, "rejected")).toHaveLength(1);
    expect(await c.store.read(c.owner)).toEqual(before);
    expect((await reports(c.kv, c.owner))[0].approved).toBeNull();
  });
  it("recalculates a plan changed by the user and asks again", async () => {
    const c = setup(), events = await all(ask(c, EXAMPLES.jobs)), { id } = find(events, "thread")[0], proposal = find(events, "approval")[0].proposal!;
    const source = find(events, "final")[0].proposals.find((p) => p.id === proposal)!;
    const changed = await all(await decide(c, id, { action: "adjust", proposal, skip: [0] }));
    expect(changed.at(-1)).toMatchObject({ type: "approval", proposal: "edited" });
    const edited = find(changed, "proposals")[0].proposals.find((p) => p.id === "edited")!;
    expect(edited.items).toEqual(source.items.slice(1));
    expect(edited.forecast!.rows).not.toEqual(source.forecast!.rows);
    expect(find(await all(await decide(c, id, { action: "approve", proposal: "edited" })), "applied")).toHaveLength(1);
  });
  it("asks for a new approval when the city changed", async () => {
    const c = setup(), events = await all(ask(c, EXAMPLES.jobs)), { id } = find(events, "thread")[0], proposal = find(events, "approval")[0].proposal!;
    const now = await c.store.read(c.owner);
    await c.store.apply(c.owner, now.version, [{ id: "00000000-0000-4000-8000-000000000001", command: { type: "advance", months: 1 } }]);
    const again = await all(await decide(c, id, { action: "approve", proposal }));
    expect(find(again, "applied")).toHaveLength(0);
    expect(again.at(-1)).toMatchObject({ type: "approval", reason: "changed" });
    expect(find(await all(await decide(c, id, { action: "approve", proposal })), "applied")).toHaveLength(1);
  });
  it("does not open a thread of another owner", async () => {
    const c = setup(), events = await all(ask(c, EXAMPLES.school)), { id } = find(events, "thread")[0];
    expect(await decide({ ...c, owner: "owner-b" }, id, { action: "approve", proposal: "p1" })).toBeNull();
  });
  it("continues from the last finished step after a storage error", async () => {
    const c = setup(), store = { ...c.store };
    const events = await all(ask({ ...c, store }, EXAMPLES.school)), { id } = find(events, "thread")[0], proposal = find(events, "approval")[0].proposal!;
    let broken = true;
    store.apply = async (...a) => { if (broken) throw new Error("storage"); return c.store.apply(...a); };
    const failed = await all(await decide({ ...c, store }, id, { action: "approve", proposal }));
    expect(failed.at(-1)).toMatchObject({ type: "error" });
    broken = false;
    expect(find(await all(await retry({ ...c, store }, id)), "applied")).toHaveLength(1);
  });
  it("works without server storage and does not wait there", async () => {
    const events = await all(ask({ kv: null, store: null, owner: "guest", locale: "en", env: { OPENAI_API_KEY: "test" } }, EXAMPLES.jobs, createCity(7)));
    expect(find(events, "thread")[0].mode).toBe("local");
    expect(find(events, "approval")).toMatchObject([{ reason: "ready" }]);
  });
});
