import { describe, expect, it } from "vitest";
import { ask } from "@/server/council/service";
import { parseIntent } from "@/server/council/intent";
import { toolbox, Workbench } from "@/server/council/tools";
import { SPECIALISTS } from "@/server/council/types";
import { createCity } from "@/sim/engine";
import { digest } from "@/sim/schema";
import { all, EXAMPLES, find, setup } from "./council";

describe("Intent without a language model", () => {
  it("reads the four questions of the brief", () => {
    expect(parseIntent(EXAMPLES.jobs)).toMatchObject({ type: "improve", goal: "employment", budget: 50, protect: ["air"] });
    expect(parseIntent(EXAMPLES.hospitals)).toMatchObject({ type: "whatIf", kind: "hospital", count: 3 });
    expect(parseIntent(EXAMPLES.school)).toMatchObject({ type: "where", kind: "school" });
    expect(parseIntent(EXAMPLES.compare)).toMatchObject({ type: "compare", themes: ["industry", "education"] });
  });
  it("reads Russian and Kazakh", () => {
    expect(parseIntent("У меня $50 млн. Как снизить безработицу без роста загрязнения воздуха?")).toMatchObject({ goal: "employment", budget: 50, protect: ["air"] });
    expect(parseIntent("Что будет, если построить три больницы?")).toMatchObject({ type: "whatIf", kind: "hospital", count: 3 });
    expect(parseIntent("Какому району больше всего нужна новая школа?")).toMatchObject({ type: "where", kind: "school" });
    expect(parseIntent("Сравни вложения в промышленность и образование.")).toMatchObject({ type: "compare", themes: ["industry", "education"] });
    expect(parseIntent("Менде $50 млн бар. Ауа ластануын арттырмай жұмыссыздықты қалай азайтуға болады?")).toMatchObject({ goal: "employment", budget: 50, protect: ["air"] });
    expect(parseIntent("Үш аурухана салсақ, не болады?")).toMatchObject({ type: "whatIf", kind: "hospital", count: 3 });
    expect(parseIntent("Қай ауданға жаңа мектеп ең қажет?")).toMatchObject({ type: "where", kind: "school" });
    expect(parseIntent("Өнеркәсіп пен білім беруге салымды салыстыр.")).toMatchObject({ type: "compare", themes: ["industry", "education"] });
  });
});

describe("Council graph", () => {
  it("runs five members, finds a conflict and waits for a person", async () => {
    const c = setup(), before = digest((await c.store.read(c.owner)).state);
    const events = await all(ask(c, EXAMPLES.jobs));
    const first = find(events, "report").filter((e) => e.report.round === 0).map((e) => e.report);
    expect(first.map((r) => r.agent).toSorted()).toEqual([...SPECIALISTS].toSorted());
    // Different inputs, tools and conclusions, not one answer under five names
    expect(new Set(first.map((r) => r.inputs.map((i) => i.key).join())).size).toBe(5);
    expect(new Set(first.map((r) => JSON.stringify(r.summary))).size).toBe(5);
    expect(new Set(first.map((r) => r.assessments.map((a) => a.vote).join())).size).toBeGreaterThan(1);
    // The parallel branch: every member starts before the merge
    const order = events.flatMap((e, i) => (e.type === "node" && e.round === 0 ? [[e.node, e.status, i] as const] : []));
    const merge = order.find(([n, s]) => n === "merge" && s === "start")![2];
    for (const a of SPECIALISTS) expect(order.find(([n, s]) => n === a && s === "done")![2]).toBeLessThan(merge);
    const starts = SPECIALISTS.map((a) => order.find(([n, s]) => n === a && s === "start")![2]), ends = SPECIALISTS.map((a) => order.find(([n, s]) => n === a && s === "done")![2]);
    expect(Math.max(...starts)).toBeLessThan(Math.min(...ends));
    expect(find(events, "disagreements")[0].list.length).toBeGreaterThan(0);
    const p = find(events, "final")[0], best = p.proposals.find((x) => x.id === p.report.recommended)!;
    expect(best.cost).toBeLessThanOrEqual(50);
    expect(best.forecast!.rows.find((r) => r.key === "unemployment")!.delta).toBeLessThan(0);
    expect(best.forecast!.rows.find((r) => r.key === "air")!.delta).toBeGreaterThan(-0.25);
    expect(events.at(-1)).toMatchObject({ type: "approval", reason: "ready" });
    const after = await c.store.read(c.owner);
    expect(digest(after.state)).toBe(before);
  });
  it("sends a disputed plan back once and compares it again", async () => {
    const events = await all(ask(setup(), EXAMPLES.compare));
    expect(find(events, "node").filter((e) => e.node === "revise" && e.status === "done")).toHaveLength(1);
    expect(find(events, "report")).toHaveLength(10);
    expect(find(events, "final")[0].proposals.some((p) => p.revised)).toBe(true);
  });
  it("answers what-if and where questions with a calculation", async () => {
    const [what, where] = await Promise.all([all(ask(setup(), EXAMPLES.hospitals)), all(ask(setup(), EXAMPLES.school))]);
    const plan = find(what, "proposals")[0].proposals[0];
    expect(plan.items).toHaveLength(3);
    expect(plan.forecast!.rows.find((r) => r.key === "healthcare")!.delta).toBeGreaterThan(3);
    expect(plan.forecast!.affordable).toBe(false);
    expect(find(where, "answer")[0].places).toHaveLength(3);
    expect(find(where, "proposals")[0].proposals[0].ghosts[0]).toMatchObject({ kind: "school" });
  });
  it("asks to rephrase an unrelated question and stops", async () => {
    const events = await all(ask(setup(), "asdf qwerty"));
    expect(find(events, "answer")).toHaveLength(1);
    expect(find(events, "report")).toHaveLength(0);
    expect(find(events, "approval")).toHaveLength(0);
  });
});

describe("Tools", () => {
  it("lets a member call only its own tools with checked arguments", () => {
    const tools = toolbox(new Workbench(createCity(7)), "economy");
    expect(tools.use("getCityMetrics", { keys: ["gdp"] })).toHaveProperty("gdp");
    expect(() => tools.use("calculateEnvironmentalImpact", { proposal: "p1" })).toThrow();
    expect(() => tools.use("getCityMetrics", { keys: ["password"] as never })).toThrow();
  });
});
