"use client";
import { CircleAlert, CircleCheck, Info, X } from "lucide-react";
import { useGame } from "@/lib/game";
import { useT } from "@/lib/i18n";
import { IconButton } from "./ui";

const ICON = { good: CircleCheck, bad: CircleAlert, info: Info };
const TONE = { good: "text-good", bad: "text-bad", info: "text-cyan" };
export function Toasts() {
  const toasts = useGame((s) => s.toasts), dismiss = useGame((s) => s.dismiss);
  const { t } = useT();
  return (
    <div role="status" aria-live="polite" className="pointer-events-none fixed inset-x-3 top-16 z-50 flex flex-col items-center gap-2">
      {toasts.map((x) => {
        const Icon = ICON[x.tone];
        return (
          <div key={x.id} className="panel sheet pointer-events-auto flex items-center gap-2.5 py-1 pr-1 pl-3 text-[13px]">
            <Icon size={16} className={TONE[x.tone]} aria-hidden="true" />{t(x.key, x.params)}<IconButton label={t("ui.close")} onClick={() => dismiss(x.id)}><X size={15} /></IconButton>
          </div>
        );
      })}
    </div>
  );
}
