"use client";
import { useEffect, useRef, useState, type ReactNode } from "react";
import { cn } from ".";

/** A button with a small panel. Closes with Escape, with a click outside and when the focus leaves. */
export function Menu({ label, trigger, children, className, buttonClass = "icon-btn", up }: { label: string; trigger: ReactNode; children: (close: () => void) => ReactNode; className?: string; buttonClass?: string; up?: boolean }) {
  const [open, setOpen] = useState(false);
  const root = useRef<HTMLDivElement>(null), button = useRef<HTMLButtonElement>(null);
  useEffect(() => {
    if (!open) return;
    const outside = (e: Event) => { if (!root.current?.contains(e.target as Node)) setOpen(false); };
    const key = (e: KeyboardEvent) => { if (e.key === "Escape") { e.stopPropagation(); setOpen(false); button.current?.focus(); } };
    document.addEventListener("pointerdown", outside); document.addEventListener("focusin", outside); document.addEventListener("keydown", key, true);
    return () => { document.removeEventListener("pointerdown", outside); document.removeEventListener("focusin", outside); document.removeEventListener("keydown", key, true); };
  }, [open]);
  return (
    <div ref={root} className="relative">
      <button ref={button} type="button" aria-label={label} title={label} aria-expanded={open} className={buttonClass} onClick={() => setOpen(!open)}>{trigger}</button>
      {open ? <div className={cn("panel sheet absolute right-0 z-30 min-w-44 bg-[#0d131d] p-1.5 shadow-2xl", up ? "bottom-full mb-2" : "top-full mt-2", className)}>{children(() => setOpen(false))}</div> : null}
    </div>
  );
}
export function MenuItem({ children, onClick, pressed }: { children: ReactNode; onClick: () => void; pressed?: boolean }) {
  return <button type="button" aria-pressed={pressed} onClick={onClick} className="flex min-h-8 w-full items-center gap-2 rounded-sm px-2.5 text-left text-[13px] whitespace-nowrap hover:bg-[#1a2536] aria-pressed:text-[#8fbaff]">{children}</button>;
}
