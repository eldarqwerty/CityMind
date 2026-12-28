import { describe, expect, it } from "vitest";
import { ask } from "@/server/council/service";
import { parseIntent } from "@/server/council/intent";
import { all, EXAMPLES, find, setup } from "./council";

/** A small local stand-in for the provider. It checks the protocol and never leaves the process. */
function fakeProvider(change?: (name: string, args: Record<string, unknown>, n: number) => unknown) {
  const calls: { name: string; body: Record<string, unknown>; auth: string }[] = [];
  const fetcher = (async (_url: string, init: RequestInit) => {
    const body = JSON.parse(String(init.body)), last = body.tools.at(-1).function.name as string;
    calls.push({ name: last, body, auth: new Headers(init.headers).get("authorization")! });
    const args: Record<string, unknown> = {
      set_parameters: { ...parseIntent(EXAMPLES.jobs) }, submit_report: { votes: [{ proposal: "p1", vote: "support" }], summary: "The forecast shows a clear change.", risks: ["Slow start"], recommendation: "Choose the first plan.", alternative: null },
      submit_review: { summary: "The plan relies on one programme.", issues: [{ proposal: "p1", text: "One programme carries the effect" }] }, submit_recommendation: { summary: "The plan helps employment.", recommendation: "Approve and watch the budget." },
    }[last] as Record<string, unknown>;
    const answer = change?.(last, args, calls.length) ?? args;
    if (answer instanceof Response) return answer;
    return Response.json({ choices: [{ message: { content: null, tool_calls: [{ id: "c1", type: "function", function: { name: last, arguments: JSON.stringify(answer) } }] } }] });
  }) as unknown as typeof fetch;
  return { fetcher, calls };
}
describe("Language model", () => {
  const env = { OPENAI_API_KEY: "test-key", OPENAI_BASE_URL: "http://provider.test/v1" };
  it("uses structured answers and never receives the city or the owner", async () => {
    const { fetcher, calls } = fakeProvider(), events = await all(ask(setup(env, fetcher), EXAMPLES.jobs));
    expect(find(events, "report").every((e) => e.report.source === "ai")).toBe(true);
    expect(find(events, "final")[0].report).toMatchObject({ source: "ai", summary: { raw: "The plan helps employment." } });
    const sent = JSON.stringify(calls.map((c) => c.body));
    expect(sent).not.toContain("owner-a");
    expect(sent).not.toContain("test-key");
    expect(sent).not.toContain('"objects"');
    // Numbers and the choice stay with the simulator
    expect(find(events, "final")[0].report.recommended).toMatch(/^p\d$/);
  });
  it("falls back to local rules after an error or a wrong format", async () => {
    for (const change of [() => new Response("no", { status: 400 }), (n: string, a: unknown) => (n === "submit_report" ? { votes: "yes" } : a)]) {
      const events = await all(ask(setup(env, fakeProvider(change).fetcher), EXAMPLES.jobs));
      expect(find(events, "mode")[0].mode).toBe("fallback");
      expect(find(events, "final")).toHaveLength(1);
      expect(events.at(-1)!.type).toBe("approval");
    }
  });
  it("respects the daily limit", async () => {
    const { fetcher, calls } = fakeProvider(), events = await all(ask(setup({ ...env, LLM_DAILY_LIMIT: "3" }, fetcher), EXAMPLES.jobs));
    expect(calls).toHaveLength(3);
    expect(find(events, "mode")[0].mode).toBe("fallback");
    expect(find(events, "final")).toHaveLength(1);
  });
  it("ignores commands inside an answer", async () => {
    const c = setup(env, fakeProvider((n, a) => (n === "submit_recommendation" ? { ...a, command: { type: "tax", key: "income", value: 0 }, recommended: "p9" } : a)).fetcher), before = await c.store.read(c.owner);
    const events = await all(ask(c, EXAMPLES.jobs));
    expect(find(events, "final")[0].report.recommended).not.toBe("p9");
    expect((await c.store.read(c.owner)).state).toEqual(before.state);
  });
});
