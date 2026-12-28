import type { Metadata } from "next";
import type { ReactNode } from "react";

export const metadata: Metadata = { title: "CityMind: классическая версия", robots: { index: false } };
export default function ClassicLayout({ children }: { children: ReactNode }) {
  return <html lang="ru"><body style={{ margin: 0 }}><div id="root">{children}</div></body></html>;
}
