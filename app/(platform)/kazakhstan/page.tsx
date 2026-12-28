import type { Metadata } from "next";
import { KzPage } from "@/components/kz/KzPage";

export const metadata: Metadata = { title: "Kazakhstan" };
export default function Page() {
  return <KzPage />;
}
