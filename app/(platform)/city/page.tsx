import type { Metadata } from "next";
import { CommandCentre } from "@/components/city/CommandCentre";

export const metadata: Metadata = { title: "City" };
export default function CityPage() {
  return <CommandCentre />;
}
