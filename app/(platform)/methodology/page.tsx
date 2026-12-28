import type { Metadata } from "next";
import { MethodPage } from "@/components/method/MethodPage";

export const metadata: Metadata = { title: "Methodology" };
export default function Page() {
  return <MethodPage />;
}
