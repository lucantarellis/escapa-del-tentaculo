"use client";

import { useMemo, useState } from "react";
import { clock } from "@/lib/utils";

/** Curva medida, alineada con la tira de fotogramas: misma escala de tiempo, una sola serie por gráfico. */
export function Curve({ label, unit, values, times, duration, cuts, format = (v) => String(Math.round(v)), onSeek }: {
  label: string; unit: string; values: (number | null)[]; times: number[]; duration: number; cuts: number[]; format?: (v: number) => string; onSeek?: (t: number) => void;
}) {
  const [hover, setHover] = useState<number | null>(null);
  const known = values.filter((v): v is number => v !== null);
  const [min, max] = useMemo(() => {
    const lo = Math.min(...known), hi = Math.max(...known);
    return hi - lo < 1e-6 ? [lo - 1, hi + 1] : [lo, hi];
  // eslint-disable-next-line react-hooks/exhaustive-deps -- `known` se deriva de `values`
  }, [values]);
  if (!known.length) return null;
  const H = 44, W = 1000;
  const x = (t: number) => (t / duration) * W;
  const y = (v: number) => H - 3 - ((v - min) / (max - min)) * (H - 6);
  // Donde no hay señal la línea se corta: un hueco es un dato, no un cero.
  let path = "";
  values.forEach((v, i) => { path += v === null ? "" : `${i === 0 || values[i - 1] === null ? "M" : "L"}${x(times[i]).toFixed(1)} ${y(v).toFixed(1)}`; });
  const at = hover === null ? null : values[hover];
  return (
    <figure className="min-w-0">
      <figcaption className="flex items-baseline justify-between text-xs">
        <span className="text-muted">{label}</span>
        <span className="tabular-nums text-faint">{hover === null ? `${format(min)} a ${format(max)} ${unit}` : <><span className="timecode">{clock(times[hover])}</span> · <span className="text-ink">{at === null ? "sin señal" : `${format(at)} ${unit}`}</span></>}</span>
      </figcaption>
      <svg viewBox={`0 0 ${W} ${H}`} preserveAspectRatio="none" className="mt-1 h-11 w-full touch-pan-y overflow-visible" role="img" aria-label={`${label}: entre ${format(min)} y ${format(max)} ${unit}`}
        onPointerMove={(e) => {
          const box = e.currentTarget.getBoundingClientRect();
          const t = ((e.clientX - box.left) / box.width) * duration;
          setHover(Math.max(0, Math.min(values.length - 1, Math.round(t / (times[1] - times[0] || 0.5)))));
        }}
        onPointerLeave={() => setHover(null)} onClick={() => hover !== null && onSeek?.(times[hover])} style={{ cursor: onSeek ? "pointer" : undefined }}>
        {cuts.map((c) => <line key={c} x1={x(c)} x2={x(c)} y1={0} y2={H} stroke="var(--line-strong)" strokeWidth={1} vectorEffect="non-scaling-stroke" />)}
        <path d={path} fill="none" stroke="var(--accent)" strokeWidth={2} strokeLinejoin="round" strokeLinecap="round" vectorEffect="non-scaling-stroke" />
        {hover !== null && <line x1={x(times[hover])} x2={x(times[hover])} y1={0} y2={H} stroke="var(--ink)" strokeWidth={1} vectorEffect="non-scaling-stroke" />}
      </svg>
    </figure>
  );
}
