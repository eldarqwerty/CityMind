"use client";
import { PolarAngleAxis, PolarGrid, PolarRadiusAxis, Radar, RadarChart, ResponsiveContainer, Tooltip } from "recharts";
import type { Serie } from "./TrendChart";

/** All axes run from 0 to 100 and a larger value is always better. */
export default function RadarView({ data, series, label, height = 330 }: { data: ({ name: string } & Record<string, number | string>)[]; series: Serie[]; label: string; height?: number }) {
  return (
    <figure className="m-0" aria-label={label} style={{ height }}>
      <ResponsiveContainer width="100%" height="100%" initialDimension={{ width: 360, height }}>
        <RadarChart data={data} outerRadius="72%">
          <PolarGrid stroke="#223044" /><PolarAngleAxis dataKey="name" tick={{ fill: "#a9b6c9", fontSize: 11 }} /><PolarRadiusAxis domain={[0, 100]} tick={false} axisLine={false} />
          {series.map((s) => <Radar key={s.id} dataKey={s.id} name={s.name} stroke={s.color} strokeWidth={2} strokeDasharray={s.dashed ? "5 4" : undefined} fill={s.color} fillOpacity={0.05} isAnimationActive={false} />)}
          <Tooltip isAnimationActive={false} content={({ active, payload, label: axis }) => active && payload?.length ? <div className="panel px-3 py-2 text-xs"><div className="mb-1 text-muted">{axis}</div>{payload.map((p) => <div key={String(p.dataKey)} className="flex items-center gap-2"><svg width="10" height="3" aria-hidden="true"><rect width="10" height="3" fill={p.color} /></svg><b className="num font-medium">{Math.round(Number(p.value))}</b><span className="text-soft">{p.name}</span></div>)}</div> : null} />
        </RadarChart>
      </ResponsiveContainer>
    </figure>
  );
}
