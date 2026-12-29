"use client";
import type { ReactNode } from "react";
import type { CityState } from "@/sim/types";
import { useT } from "@/lib/i18n";
import { Button } from "../ui";
import { CommandEffects } from "./Effects";
import { run } from "./Inspector";

export function Block({ title, children, action }: { title: string; children: ReactNode; action?: ReactNode }) {
  return <section className="border-t px-4 py-4 first:border-t-0"><div className="mb-2.5 flex items-center justify-between gap-2"><h3 className="text-sm">{title}</h3>{action}</div>{children}</section>;
}
/** A change is applied only after the reader has seen its short and long forecast. */
export function Draft({ state, command, onDone }: { state: CityState; command: Parameters<typeof run>[0]; onDone: () => void }) {
  const { t } = useT();
  return (
    <div className="sheet grid gap-3 rounded-md border border-blue/50 bg-bg2 p-3">
      <CommandEffects state={state} command={command} months={12} /><CommandEffects state={state} command={command} months={60} />
      <div className="flex gap-2"><Button tone="primary" className="flex-1" onClick={() => { run(command); onDone(); }}>{t("ui.apply")}</Button><Button onClick={onDone}>{t("ui.cancel")}</Button></div>
    </div>
  );
}
