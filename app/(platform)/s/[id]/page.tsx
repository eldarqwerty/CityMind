import type { Metadata } from "next";
import { VisitPage } from "@/components/social/VisitPage";
import { board } from "@/server/board";
import { openKV } from "@/server/kv";
import { col } from "@/sim/types";

interface Props { params: Promise<{ id: string }> }
/** The preview in a messenger names the city. */
export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const { id } = await params, robots = { index: false };
  const found = /^[a-f0-9]{12}$/.test(id) ? await board(openKV()).shared(id).catch(() => null) : null;
  if (!found) return { title: "Shared city", robots };
  const { state } = found, row = state.history.at(-1)!, people = Math.round(col(row, "population")).toLocaleString("en-US");
  const description = `${2027 + Math.floor(state.month / 12)}: ${people} residents, satisfaction ${Math.round(col(row, "satisfaction"))} of 100. Look around the city or build your own.`;
  return { title: state.name, description, openGraph: { title: `${state.name} · CityMind`, description }, robots };
}
export default async function Page({ params }: Props) {
  return <VisitPage id={(await params).id} />;
}
