"use client";
import { CartesianGrid, Line, LineChart, ReferenceLine, ResponsiveContainer, Tooltip, XAxis, YAxis } from "recharts";
import { useT } from "@/lib/i18n";

/** Checked for colour blindness on the panel colour, used in this fixed order. */
export const SERIES = ["#3984ff", "#e07b39", "#1ba784", "#c05fd1", "#b8921f"];
export interface Serie { id: string; name: string; color: string; dashed?: boolean }
type Point = { month: number } & Record<string, number>;

export default function TrendChart({ data, series, format, height = 180, zero, label }: { data: Point[]; series: Serie[]; format: (v: number) => string; height?: number; zero?: boolean; label: string }) {
  const { f, t } = useT();
  const span = (data.at(-1)?.month ?? 0) - (data[0]?.month ?? 0);
  const last = data.at(-1);
  return (
    <figure className="m-0" aria-label={label}>
      {series.length > 1 ? (
        <figcaption className="mb-2 flex flex-wrap gap-x-4 gap-y-1 text-xs text-soft">
          {series.map((s) => <span key={s.id} className="flex items-center gap-1.5"><svg width="14" height="4" aria-hidden="true"><line x1="0" x2="14" y1="2" y2="2" stroke={s.color} strokeWidth="2.5" strokeDasharray={s.dashed ? "4 3" : undefined} /></svg>{s.name}</span>)}
        </figcaption>
      ) : null}
      <div style={{ height }}>
        <ResponsiveContainer width="100%" height="100%" initialDimension={{ width: 300, height }}>
          <LineChart data={data} margin={{ top: 6, right: 8, bottom: 0, left: 0 }} accessibilityLayer>
            <CartesianGrid vertical={false} stroke="#1d293b" />
            <XAxis dataKey="month" type="number" domain={["dataMin", "dataMax"]} tickFormatter={span > 30 ? f.year : f.date} tick={{ fill: "#8494ab", fontSize: 11 }} tickLine={false} axisLine={{ stroke: "#2b3a50" }} minTickGap={36} allowDecimals={false} />
            <YAxis width={52} tickFormatter={format} tick={{ fill: "#8494ab", fontSize: 11 }} tickLine={false} axisLine={false} domain={zero ? [0, "auto"] : ["auto", "auto"]} tickCount={4} />
            <Tooltip cursor={{ stroke: "#52647f" }} isAnimationActive={false} content={({ active, payload, label: m }) => active && payload?.length ? (
              <div className="panel px-3 py-2 text-xs">
                <div className="mb-1 text-muted">{f.date(Number(m))}</div>
                {payload.map((p) => <div key={String(p.dataKey)} className="flex items-center gap-2"><svg width="10" height="3" aria-hidden="true"><rect width="10" height="3" fill={p.color} /></svg><b className="num font-semibold">{format(Number(p.value))}</b><span className="text-soft">{series.find((s) => s.id === p.dataKey)?.name}</span></div>)}
              </div>
            ) : null} />
            {zero === undefined ? null : <ReferenceLine y={0} stroke="#3a4b64" />}
            {series.map((s) => <Line key={s.id} dataKey={s.id} name={s.name} stroke={s.color} strokeWidth={2} strokeDasharray={s.dashed ? "5 4" : undefined} dot={false} activeDot={{ r: 4, stroke: "#101722", strokeWidth: 2 }} isAnimationActive={false} />)}
          </LineChart>
        </ResponsiveContainer>
      </div>
      {last ? <p className="sr-only">{t("chart.last")}: {series.map((s) => `${s.name} ${format(last[s.id])}`).join(", ")}</p> : null}
    </figure>
  );
}
