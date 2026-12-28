import { DISTRICT_IDS } from "@/sim/layout";
import { ROW, type CityState } from "@/sim/types";

export function download(name: string, text: string, type: string) {
  const a = document.createElement("a"), url = URL.createObjectURL(new Blob([text], { type }));
  a.href = url; a.download = name; a.click();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}
/** Monthly history as a table. Column names stay in English in every language, so scripts can rely on them. */
export function toCsv(s: CityState) {
  const date = (m: number) => `${2027 + Math.floor(m / 12)}-${String((m % 12) + 1).padStart(2, "0")}`;
  return ["date," + ROW.join(","), ...s.history.map((r) => [date(r[0]), ...r].join(","))].join("\r\n") + "\r\n";
}
export function districtsCsv(s: CityState) {
  const keys = Object.keys(s.districts[0]) as (keyof CityState["districts"][number])[];
  return ["district," + keys.join(","), ...s.districts.map((d, i) => [DISTRICT_IDS[i], ...keys.map((k) => d[k])].join(","))].join("\r\n") + "\r\n";
}
