import { z } from "zod";

/** Works with every service that follows the Chat Completions format with function calls. The key stays on the server. */
export interface Provider { ask: <T>(request: Ask<T>) => Promise<T> }
export interface Ask<T> {
  system: string;
  user: string;
  /** the answer arrives as arguments of this function and is checked again with zod */
  name: string; schema: z.ZodType<T>;
  tools?: { name: string; about: string; args: z.ZodType; run: (args: unknown) => unknown }[];
}
export class ProviderError extends Error { constructor(readonly code: "limit" | "timeout" | "http" | "format") { super(code); } }
interface Message { role: string; content: string | null; tool_calls?: { id: string; type: "function"; function: { name: string; arguments: string } }[]; tool_call_id?: string }

const TIMEOUT = 25_000, ROUNDS = 3;
export function provider(env: Record<string, string | undefined>, reserve: () => Promise<boolean>, fetcher: typeof fetch = fetch): Provider | null {
  if (!env.OPENAI_API_KEY) return null;
  const url = (env.OPENAI_BASE_URL || "https://api.openai.com/v1").replace(/\/$/, "") + "/chat/completions";
  const fn = (name: string, description: string, schema: z.ZodType) => ({ type: "function", function: { name, description, parameters: z.toJSONSchema(schema, { unrepresentable: "any" }) } });
  async function call(messages: Message[], tools: unknown[], force: string | null): Promise<Message> {
    for (let attempt = 0; ; attempt++) {
      if (!(await reserve())) throw new ProviderError("limit");
      let r: Response;
      try {
        r = await fetcher(url, {
          method: "POST", redirect: "error", signal: AbortSignal.timeout(TIMEOUT), headers: { "Content-Type": "application/json", Authorization: "Bearer " + env.OPENAI_API_KEY },
          body: JSON.stringify({ model: env.OPENAI_MODEL || "gpt-4o-mini", messages, tools, tool_choice: force ? { type: "function", function: { name: force } } : "auto", max_completion_tokens: 900 }),
        });
      } catch { if (attempt) throw new ProviderError("timeout"); continue; }
      if (r.ok) { const m = (await r.json().catch(() => null))?.choices?.[0]?.message; if (m) return m; throw new ProviderError("format"); }
      if (attempt || (r.status !== 429 && r.status < 500)) throw new ProviderError("http");
      await new Promise((done) => setTimeout(done, 600));
    }
  }
  return {
    async ask({ system, user, name, schema, tools = [] }) {
      const messages: Message[] = [{ role: "system", content: system }, { role: "user", content: user }];
      const specs = [...tools.map((t) => fn(t.name, t.about, t.args)), fn(name, "Final structured answer", schema)];
      for (let i = 0; i < ROUNDS; i++) {
        const m = await call(messages, specs, i === ROUNDS - 1 || !tools.length ? name : null);
        messages.push({ role: "assistant", content: m.content ?? null, ...(m.tool_calls ? { tool_calls: m.tool_calls } : {}) });
        const answer = m.tool_calls?.find((c) => c.function.name === name);
        if (answer) {
          let value: unknown;
          try { value = JSON.parse(answer.function.arguments); } catch { value = null; }
          const checked = schema.safeParse(value);
          if (checked.success) return checked.data;
          // One chance to repair the format
          if (i === ROUNDS - 1) throw new ProviderError("format");
          for (const c of m.tool_calls!) messages.push({ role: "tool", tool_call_id: c.id, content: "Invalid arguments: " + checked.error.issues.slice(0, 3).map((x) => x.path.join(".") + " " + x.message).join("; ") });
          continue;
        }
        if (!m.tool_calls?.length) { messages.push({ role: "user", content: `Call the function ${name}.` }); continue; }
        for (const [k, c] of m.tool_calls.entries()) {
          let content: string;
          try { if (k > 5) throw new Error("Too many calls in one step"); const t = tools.find((x) => x.name === c.function.name); if (!t) throw new Error("Unknown function"); content = JSON.stringify(t.run(t.args.parse(JSON.parse(c.function.arguments || "{}")))).slice(0, 6000); } catch (e) { content = "Error: " + (e as Error).message.slice(0, 200); }
          messages.push({ role: "tool", tool_call_id: c.id, content });
        }
      }
      throw new ProviderError("format");
    },
  };
}
