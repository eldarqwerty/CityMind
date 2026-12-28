"use client";
import { useEffect, useId, useRef, type ComponentProps, type ReactNode } from "react";
import { X } from "lucide-react";
import { clsx, type ClassValue } from "clsx";
import { twMerge } from "tailwind-merge";
import { useT } from "@/lib/i18n";

export const cn = (...v: ClassValue[]) => twMerge(clsx(v));

export function IconButton({ label, className, ...p }: ComponentProps<"button"> & { label: string }) {
  return <button type="button" aria-label={label} title={label} className={cn("icon-btn", className)} {...p} />;
}
export function Button({ tone = "quiet", className, ...p }: ComponentProps<"button"> & { tone?: "primary" | "quiet" | "danger" }) {
  return <button type="button" className={cn("btn", tone === "primary" ? "btn-primary" : tone === "danger" ? "btn-danger" : "btn-quiet", className)} {...p} />;
}
/** Logo of the first version: three towers in one silhouette. */
export function Logo({ size = 22 }: { size?: number }) {
  return <svg width={size} height={size * 1.05} viewBox="0 0 40 42" fill="currentColor" aria-hidden="true" className="flex-none"><path d="M1 32V15l8-5v27zM13 39V6l8-5v38l-4 2zM25 37V13l8-5v24z" /></svg>;
}
export function Slider({ label, value, text, onCommit, onInput, ...p }: { label: string; value: number; text: string; min: number; max: number; step: number; onInput: (v: number) => void; onCommit: (v: number) => void; disabled?: boolean }) {
  const id = useId();
  const commit = (e: { currentTarget: HTMLInputElement }) => onCommit(Number(e.currentTarget.value));
  return (
    <div>
      <div className="flex justify-between gap-3 text-[13px]"><label htmlFor={id} className="text-soft">{label}</label><output htmlFor={id} className="num font-medium">{text}</output></div>
      <input id={id} type="range" value={value} aria-valuetext={text} style={{ "--fill": `${((value - p.min) / (p.max - p.min)) * 100}%` } as object} {...p}
        onChange={(e) => onInput(Number(e.target.value))} onPointerUp={commit} onKeyUp={commit} onBlur={commit} />
    </div>
  );
}
/** Wide tables scroll inside their own box, also with the keyboard. */
export function TableBox({ label, className, children }: { label: string; className?: string; children: ReactNode }) {
  return <div role="group" aria-label={label} tabIndex={0} className={cn("scroll", className)}>{children}</div>;
}
/** Value on a fixed 0–100 scale. */
export function Meter({ label, value, text, good }: { label: string; value: number; text: string; good?: boolean | null }) {
  const v = Math.max(0, Math.min(100, value));
  const health = good === undefined || good === null ? null : good ? v : 100 - v;
  return (
    <div className="grid grid-cols-[1fr_auto] gap-x-3 text-[13px]">
      <span className="text-soft">{label}</span><span className="num font-medium">{text}</span>
      <span className="col-span-2 mt-1 h-1 overflow-hidden rounded-full bg-[#26344a]"><span className={cn("block h-full rounded-full", health === null ? "bg-blue" : health < 40 ? "bg-bad" : health < 60 ? "bg-warn" : "bg-good")} style={{ width: v + "%" }} /></span>
    </div>
  );
}
export function Sparkline({ values, className, color = "#3984ff" }: { values: number[]; className?: string; color?: string }) {
  if (values.length < 2) return <svg className={className} aria-hidden="true" />;
  const lo = Math.min(...values), hi = Math.max(...values), r = hi - lo || 1;
  const points = values.map((v, i) => `${((i / (values.length - 1)) * 100).toFixed(1)},${(hi === lo ? 14 : 26 - ((v - lo) / r) * 24).toFixed(1)}`).join(" ");
  return <svg viewBox="0 0 100 28" preserveAspectRatio="none" className={className} aria-hidden="true"><polyline points={points} fill="none" stroke={color} strokeWidth="1.6" vectorEffect="non-scaling-stroke" strokeLinejoin="round" /></svg>;
}
export function Dialog({ open, onClose, title, children, wide }: { open: boolean; onClose: () => void; title: string; children: ReactNode; wide?: boolean }) {
  const ref = useRef<HTMLDialogElement>(null);
  const { t } = useT();
  useEffect(() => { const d = ref.current!; if (open && !d.open) d.showModal(); if (!open && d.open) d.close(); }, [open]);
  return (
    <dialog ref={ref} onClose={onClose} onClick={(e) => { if (e.target === e.currentTarget) onClose(); }} className={cn("panel sheet max-h-[86svh] w-[min(92vw,440px)] p-0 backdrop:bg-black/60", wide && "w-[min(94vw,760px)]")}>
      {open ? (
        <div className="p-5">
          <div className="mb-3 flex items-start justify-between gap-4"><h2 className="text-lg">{title}</h2><IconButton label={t("ui.close")} onClick={onClose} className="-mt-1 -mr-2"><X size={18} /></IconButton></div>
          {children}
        </div>
      ) : null}
    </dialog>
  );
}
export function Segmented<T extends string | number>({ label, value, options, onChange, className }: { label: string; value: T; options: { value: T; label: string }[]; onChange: (v: T) => void; className?: string }) {
  return (
    <div role="group" aria-label={label} className={cn("flex rounded-md border bg-bg2 p-0.5", className)}>
      {options.map((o) => (
        <button key={o.value} type="button" aria-pressed={o.value === value} onClick={() => onChange(o.value)}
          className="num min-h-7 flex-1 rounded-sm px-2.5 text-[13px] whitespace-nowrap text-soft transition-colors hover:text-ink aria-pressed:bg-[#22314a] aria-pressed:text-ink">{o.label}</button>
      ))}
    </div>
  );
}
