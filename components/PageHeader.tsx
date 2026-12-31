"use client";
import Link from "next/link";
import { useT } from "@/lib/i18n";
import { LanguageMenu, SaveState } from "./city/TopBar";
import { cn, Logo } from "./ui";

export const PAGES = ["city", "council", "scenarios", "mayors", "kazakhstan", "methodology"] as const;
export function PageHeader({ current, overlay }: { current?: (typeof PAGES)[number]; overlay?: boolean }) {
  const { t } = useT();
  // Over the front page the empty parts of the header let the pointer through to the city, its links must not
  return (
    <header className={cn("top-0 z-30 w-full", overlay ? "absolute [&>*>*]:pointer-events-auto" : "sticky border-b bg-[#090d14]/94 backdrop-blur-xl")}>
      <div className={cn("mx-auto flex min-h-[52px] items-center gap-x-6 px-4 max-md:flex-wrap", overlay && "max-w-[2000px] md:min-h-[72px] md:px-10")}>
        <Link href="/" className="flex items-center gap-2 text-[15px] font-semibold"><Logo />CityMind</Link>
        <nav aria-label={t("ui.pages")} className="scroll flex gap-1 [scrollbar-width:none] max-md:order-last max-md:-mx-1 max-md:w-full max-md:pb-1.5">
          {PAGES.map((p) => <Link key={p} href={"/" + p} aria-current={p === current ? "page" : undefined} className={cn("rounded-sm px-2.5 py-1.5 text-[13px] whitespace-nowrap hover:text-ink", overlay ? "text-[#dbe4f1]" : "text-soft", " aria-[current=page]:text-ink aria-[current=page]:underline aria-[current=page]:decoration-blue aria-[current=page]:decoration-2 aria-[current=page]:underline-offset-8")}>{t(p === "council" || p === "scenarios" ? "section." + p : "page." + p)}</Link>)}
        </nav>
        <div className="ml-auto flex items-center">{overlay ? null : <SaveState />}<LanguageMenu /></div>
      </div>
    </header>
  );
}
