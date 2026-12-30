"use client";
import { useState } from "react";
import Image from "next/image";
import { useT } from "@/lib/i18n";
import { cn } from "../ui";

const VIEWS = ["build", "layers", "districts", "map"] as const;
/** Real screenshots of the running application, taken by scripts/shots.mjs in every language. */
export function Platform() {
  const { t, locale } = useT();
  const [view, setView] = useState<(typeof VIEWS)[number]>("build");
  return (
    <section id="platform" aria-labelledby="land-platform" className="scroll-mt-4 overflow-x-clip pt-24 md:pt-32">
      <div className="mx-auto grid max-w-[1400px] gap-10 px-5 md:px-10 lg:grid-cols-[minmax(17rem,24rem)_minmax(0,1fr)] lg:gap-14">
        <div>
          <h2 id="land-platform" className="text-[clamp(1.8rem,3.4vw,2.8rem)] leading-[1.12]">{t("land.platform")}</h2>
          <div role="group" aria-label={t("land.platform")} className="mt-8 divide-y border-y">{VIEWS.map((v) => <button key={v} type="button" aria-pressed={v === view} onClick={() => setView(v)} className="group block w-full py-4 text-left"><span className={cn("text-lg font-medium transition-colors", v === view ? "text-ink" : "text-muted group-hover:text-soft")}>{t("land.view." + v)}</span><span className={cn("mt-1 block text-soft", v !== view && "hidden")}>{t("land.view." + v + ".text")}</span></button>)}</div>
        </div>
        <div className="relative aspect-[16/10] self-center overflow-hidden rounded-lg border bg-bg2 lg:-mr-[max(2.5rem,calc((100vw-1400px)/2+2.5rem))] lg:rounded-r-none lg:border-r-0">
          <Image key={locale + view} src={`/shots/${view}-${locale}.webp`} alt={t("land.view." + view + ".alt")} fill sizes="(min-width: 1024px) 70vw, 95vw" className="sheet object-cover object-left-top" />
        </div>
      </div>
    </section>
  );
}
