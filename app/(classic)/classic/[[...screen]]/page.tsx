import { notFound } from "next/navigation";
import { ClassicApp } from "@/classic/ClassicApp";

const SCREENS = ["", "dashboard", "map", "council"];
/** The complete first version with its own daily model and its own saves. */
export default async function Classic({ params }: { params: Promise<{ screen?: string[] }> }) {
  const screen = (await params).screen?.join("/") ?? "";
  if (!SCREENS.includes(screen)) notFound();
  return <ClassicApp />;
}
