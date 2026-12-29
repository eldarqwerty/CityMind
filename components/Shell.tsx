"use client";
import { useEffect, type ReactNode } from "react";
import { usePathname } from "next/navigation";
import { restoreLocale, useT } from "@/lib/i18n";
import { useGame } from "@/lib/game";
import { useCloud } from "@/lib/cloud";
import { loadPrefs } from "@/lib/ui";
import { CityStage } from "./CityStage";
import { Toasts } from "./Toasts";

/** Stays mounted on every page of the platform, so the 3D scene is created once and survives navigation. */
export function Shell({ children }: { children: ReactNode }) {
  const path = usePathname();
  const { t } = useT();
  useEffect(() => { restoreLocale(); /* a guest who only looks at a shared city needs no own one */ if (!location.pathname.startsWith("/s/")) void useGame.getState().boot(); useCloud.getState().start(); return loadPrefs(); }, []);
  return (
    <>
      <a href="#main" className="btn btn-primary fixed top-2 left-2 z-50 -translate-y-20 focus:translate-y-0">{t("ui.skip")}</a>
      <CityStage mode={path === "/" ? "landing" : path === "/city" || path?.startsWith("/s/") ? "city" : "idle"} />
      {children}
      <Toasts />
    </>
  );
}
