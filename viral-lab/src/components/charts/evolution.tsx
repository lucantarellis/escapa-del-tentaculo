"use client";

import { useRouter } from "next/navigation";
import { Area, CartesianGrid, ComposedChart, Line, ReferenceLine, ResponsiveContainer, Tooltip, XAxis, YAxis } from "recharts";
import { shortDate } from "@/lib/utils";

export interface EvolutionPoint { id: string; videoId: string; title: string; score: number; low: number; high: number; date: string }

/** Una serie: el score. La banda es su rango estimado, no otro dato. */
export function EvolutionChart({ data, average }: { data: EvolutionPoint[]; average: number | null }) {
  const router = useRouter();
  const points = data.map((d) => ({ ...d, range: [d.low, d.high] }));
  return (
    <figure>
      <div className="h-60 w-full overflow-x-clip" role="img" aria-label={`Evolución del score en ${data.length} análisis, de ${data[0]?.score} a ${data.at(-1)?.score}`}>
        <ResponsiveContainer width="100%" height="100%" minWidth={0} initialDimension={{ width: 600, height: 240 }}>
          <ComposedChart data={points} margin={{ top: 8, right: 12, bottom: 0, left: -18 }}>
            <CartesianGrid vertical={false} stroke="var(--line)" />
            <XAxis dataKey="id" tickFormatter={(id: string) => shortDate(points.find((p) => p.id === id)!.date)} tickLine={false} axisLine={false} tick={{ fill: "var(--faint)", fontSize: 12 }} minTickGap={36} tickMargin={8} padding={{ left: 12, right: 12 }} />
            <YAxis domain={[0, 100]} ticks={[0, 40, 60, 75, 100]} tickLine={false} axisLine={false} tick={{ fill: "var(--faint)", fontSize: 12 }} />
            {average !== null && <ReferenceLine y={average} stroke="var(--line-strong)" strokeDasharray="3 4" />}
            <Tooltip cursor={{ stroke: "var(--line-strong)" }} content={({ active, payload }) => {
              const p = payload?.[0]?.payload as EvolutionPoint | undefined;
              return active && p ? <div className="max-w-56 rounded-lg border bg-surface px-3 py-2 text-[13px] shadow-pop"><p className="truncate font-medium">{p.title}</p><p className="text-muted">{p.score} puntos <span className="text-faint">({p.low}–{p.high})</span></p><p className="text-faint">{shortDate(p.date)}</p></div> : null;
            }} />
            <Area dataKey="range" stroke="none" fill="var(--lilac)" fillOpacity={0.22} isAnimationActive={false} activeDot={false} />
            <Line dataKey="score" stroke="var(--accent)" strokeWidth={2} isAnimationActive={false}
              dot={{ r: 4, fill: "var(--accent)", stroke: "var(--surface)", strokeWidth: 2 }}
              activeDot={{ r: 6, stroke: "var(--surface)", strokeWidth: 2, cursor: "pointer", onClick: (_e: unknown, d: unknown) => { const p = (d as { payload?: EvolutionPoint }).payload; if (p) router.push(`/videos/${p.videoId}?a=${p.id}`); } }} />
          </ComposedChart>
        </ResponsiveContainer>
      </div>
      <figcaption className="mt-2 flex flex-wrap justify-between gap-2 text-[13px] text-faint"><span>La banda es el rango estimado de cada score.{average !== null && " La línea punteada, tu promedio."}</span></figcaption>
      <details className="mt-1 text-[13px]">
        <summary className="text-accent-ink underline-offset-4 hover:underline">Ver como tabla</summary>
        <table className="mt-2 w-full text-left"><thead className="text-faint"><tr><th className="py-1 font-normal">Fecha</th><th className="font-normal">Video</th><th className="text-right font-normal">Score</th></tr></thead>
          <tbody>{[...data].reverse().map((d) => <tr key={d.id} className="border-t"><td className="py-1.5 pr-3 whitespace-nowrap">{shortDate(d.date)}</td><td className="max-w-0 truncate pr-3">{d.title}</td><td className="text-right tabular-nums">{d.score}</td></tr>)}</tbody></table>
      </details>
    </figure>
  );
}
