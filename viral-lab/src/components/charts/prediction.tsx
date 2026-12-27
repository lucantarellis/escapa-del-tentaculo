"use client";

import { CartesianGrid, ReferenceLine, ResponsiveContainer, Scatter, ScatterChart, Tooltip, XAxis, YAxis } from "recharts";
import { number } from "@/lib/utils";

export interface PredictionPoint { id: string; title: string; score: number; rate: number; platform: string }

/** Score previo contra interacción real. Un punto por publicación. */
export function PredictionChart({ data, typical }: { data: PredictionPoint[]; typical: number | null }) {
  return (
    <figure>
      <div className="h-72 w-full overflow-x-clip" role="img" aria-label={`Relación entre el score previo y la interacción real de ${data.length} publicaciones`}>
        <ResponsiveContainer width="100%" height="100%" minWidth={0} initialDimension={{ width: 600, height: 288 }}>
          <ScatterChart margin={{ top: 10, right: 16, bottom: 20, left: -8 }}>
            <CartesianGrid stroke="var(--line)" />
            <XAxis type="number" dataKey="score" domain={[0, 100]} ticks={[0, 40, 60, 75, 100]} tickLine={false} axisLine={false} tick={{ fill: "var(--faint)", fontSize: 12 }} label={{ value: "Score antes de publicar", position: "insideBottom", offset: -12, fill: "var(--faint)", fontSize: 12 }} />
            <YAxis type="number" dataKey="rate" tickLine={false} axisLine={false} tick={{ fill: "var(--faint)", fontSize: 12 }} tickFormatter={(v: number) => number(v, 1)} width={52} />
            {typical !== null && <ReferenceLine y={typical} stroke="var(--line-strong)" strokeDasharray="3 4" />}
            <Tooltip cursor={false} content={({ active, payload }) => {
              const p = payload?.[0]?.payload as PredictionPoint | undefined;
              return active && p ? <div className="max-w-56 rounded-lg border bg-surface px-3 py-2 text-[13px] shadow-pop"><p className="truncate font-medium">{p.title}</p><p className="text-muted">{p.platform}</p><p className="text-muted">Score {p.score} · {number(p.rate, 1)} interacciones cada 100 vistas</p></div> : null;
            }} />
            <Scatter data={data} isAnimationActive={false} shape={(props: { cx?: number; cy?: number }) => <g><circle cx={props.cx} cy={props.cy} r={14} fill="transparent" /><circle cx={props.cx} cy={props.cy} r={5.5} fill="var(--accent)" stroke="var(--surface)" strokeWidth={2} /></g>} />
          </ScatterChart>
        </ResponsiveContainer>
      </div>
      <figcaption className="text-[13px] text-faint">Interacciones (likes, comentarios, compartidos y guardados) cada 100 visualizaciones.{typical !== null && " La línea punteada marca lo habitual en tus publicaciones."}</figcaption>
    </figure>
  );
}
