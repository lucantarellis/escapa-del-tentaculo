"use client";

import { Area, AreaChart, CartesianGrid, ResponsiveContainer, Tooltip, XAxis, YAxis } from "recharts";
import { dateTime, number, shortDate } from "@/lib/utils";

/** Las mediciones tal como llegaron. En un ranking, el primer puesto va arriba. */
export function ObservationsChart({ data, label, reversed }: { data: { at: string; value: number }[]; label: string; reversed?: boolean }) {
  const points = data.map((d) => ({ ...d, time: new Date(d.at).getTime() }));
  return (
    <figure>
      <figcaption className="mb-2 text-[13px] text-muted">{label}</figcaption>
      <div className="h-56 w-full overflow-x-clip" role="img" aria-label={`${label}: ${data.length} mediciones, de ${number(data[0].value)} a ${number(data.at(-1)!.value)}`}>
        <ResponsiveContainer width="100%" height="100%" minWidth={0} initialDimension={{ width: 600, height: 224 }}>
          <AreaChart data={points} margin={{ top: 8, right: 8, bottom: 0, left: 0 }}>
            <CartesianGrid vertical={false} stroke="var(--line)" />
            <XAxis dataKey="time" type="number" scale="time" domain={["dataMin", "dataMax"]} tickFormatter={(v: number) => shortDate(new Date(v))} tickLine={false} axisLine={false} tick={{ fill: "var(--faint)", fontSize: 12 }} minTickGap={48} />
            <YAxis reversed={reversed} width={56} tickLine={false} axisLine={false} tick={{ fill: "var(--faint)", fontSize: 12 }} tickFormatter={(v: number) => new Intl.NumberFormat("es-AR", { notation: "compact" }).format(v)} />
            <Tooltip cursor={{ stroke: "var(--line-strong)" }} content={({ active, payload }) => { const p = payload?.[0]?.payload as { at: string; value: number } | undefined; return active && p ? <div className="rounded-lg border bg-surface px-3 py-2 text-[13px] shadow-pop"><p className="font-medium tabular-nums">{number(p.value)}</p><p className="text-faint">{dateTime(p.at)}</p></div> : null; }} />
            <Area dataKey="value" stroke="var(--accent)" strokeWidth={2} fill="var(--accent)" fillOpacity={reversed ? 0 : 0.08} isAnimationActive={false} dot={data.length < 15 ? { r: 3.5, fill: "var(--accent)", stroke: "var(--surface)", strokeWidth: 2, fillOpacity: 1 } : false} />
          </AreaChart>
        </ResponsiveContainer>
      </div>
    </figure>
  );
}
