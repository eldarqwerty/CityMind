import type { Metadata } from "next";
import { BoardPage } from "@/components/social/BoardPage";

export const metadata: Metadata = { title: "Best mayors" };
export default function Page() {
  return <BoardPage />;
}
