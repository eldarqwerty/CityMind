"use client";
import { useEffect, useRef, useState } from "react";
import { z } from "zod";
import { BUILDABLE } from "@/sim/catalog";
import { planItemSchema } from "@/sim/schema";
import { STRATEGY, type Strategy } from "@/sim/scenario";
import type { CityState, RowKey } from "@/sim/types";
import type { LabRequest, LabResponse, LabResult, Sensitivity } from "./lab.worker";

type Payload = LabRequest extends infer R ? (R extends LabRequest ? Omit<R, "n"> : never) : never;
/** One worker per page. An answer to an outdated request is ignored. */
function useWorker(onAnswer: (r: LabResponse) => void) {
  const worker = useRef<Worker | null>(null), n = useRef(0), handler = useRef(onAnswer);
  useEffect(() => { handler.current = onAnswer; });
  useEffect(() => () => { worker.current?.terminate(); worker.current = null; }, []);
  return (request: Payload) => {
    if (!worker.current) {
      worker.current = new Worker(new URL("./lab.worker.ts", import.meta.url), { type: "module" });
      worker.current.onmessage = (e: MessageEvent<LabResponse>) => { if (e.data.n === n.current) handler.current(e.data); };
      worker.current.onerror = () => handler.current({ n: n.current, type: "error", ms: 0 });
    }
    worker.current.postMessage({ ...request, n: ++n.current });
  };
}
export function useScenarios(source: CityState | null, strategies: Strategy[], months: number) {
  const [state, setState] = useState<{ results: LabResult[]; months: number; ms: number; failed: boolean }>({ results: [], months: 0, ms: 0, failed: false });
  const send = useWorker((r) => { if (r.type === "run") setState({ results: r.results, months, ms: r.ms, failed: false }); else if (r.type === "error") setState((s) => ({ ...s, failed: true })); });
  const key = JSON.stringify(strategies);
  useEffect(() => { if (source) send({ type: "run", source, strategies: JSON.parse(key), months }); /* `send` only uses refs */ // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [source, key, months]);
  return state;
}
export function useSensitivity() {
  const [state, setState] = useState<{ busy: boolean; result: Sensitivity | null; failed: boolean }>({ busy: false, result: null, failed: false });
  const send = useWorker((r) => setState({ busy: false, result: r.type === "sensitivity" ? r.result : null, failed: r.type === "error" }));
  return { ...state, clear: () => setState({ busy: false, result: null, failed: false }), run: (source: CityState, strategy: Strategy, months: number, key: RowKey) => { setState({ busy: true, result: null, failed: false }); send({ type: "sensitivity", source, strategy, months, key }); } };
}

export interface Custom extends Strategy { name: string }
const KEY = "cm2:strategies";
const customSchema = z.array(z.object({
  id: z.string().regex(/^own-[\w-]{1,40}$/), name: z.string().trim().min(1).max(40), reserve: z.number().min(0).max(200).optional(),
  actions: z.array(z.union([z.object({ type: z.literal("site"), kind: z.enum(BUILDABLE), district: z.int().min(0).max(9).optional() }), planItemSchema])).max(20),
})).max(8);
export function loadCustom(): Custom[] {
  try { const r = customSchema.safeParse(JSON.parse(localStorage.getItem(KEY) ?? "[]")); return r.success ? (r.data as Custom[]) : []; } catch { return []; }
}
export function saveCustom(list: Custom[]) { try { localStorage.setItem(KEY, JSON.stringify(list)); } catch { /* private mode: strategies live until the page closes */ } }
export const strategyOf = (id: string, custom: Custom[]): Strategy | undefined => STRATEGY.get(id) ?? custom.find((c) => c.id === id);
