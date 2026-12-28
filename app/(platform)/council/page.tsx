import type { Metadata } from "next";
import { CouncilPage } from "@/components/council/CouncilPage";

export const metadata: Metadata = { title: "AI Council" };
export default function Page() {
  return <CouncilPage />;
}
