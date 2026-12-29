import type { Metadata, Viewport } from "next";
import type { ReactNode } from "react";
import { GeistMono } from "geist/font/mono";
import { GeistSans } from "geist/font/sans";
import { Shell } from "@/components/Shell";
import "./globals.css";

export const metadata: Metadata = {
  metadataBase: new URL("https://citymind-omega.vercel.app"),
  title: { default: "CityMind: urban decision simulator", template: "%s · CityMind" },
  description: "Build in a 3D city, change its policies and compare the consequences over twenty years with a council of specialist agents.",
  openGraph: { title: "CityMind", description: "Build the future. Understand the consequences.", type: "website" },
  twitter: { card: "summary_large_image" },
};
export const viewport: Viewport = { themeColor: "#070a10", width: "device-width", initialScale: 1, viewportFit: "cover" };

export default function RootLayout({ children }: { children: ReactNode }) {
  return (
    <html lang="en" className={`${GeistSans.variable} ${GeistMono.variable}`} suppressHydrationWarning>
      <body><Shell>{children}</Shell></body>
    </html>
  );
}
