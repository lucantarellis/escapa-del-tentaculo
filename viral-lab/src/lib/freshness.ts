import type { TrendCategory } from "./domain";

export type FreshnessLevel = "fresh" | "aging" | "stale";

const DAY = 86_400_000;

/** Cada cuánto envejece cada tipo de dato. Un audio dura días; una guía oficial, meses. */
const LIMITS = {
  viral_audio: { fresh: 3, stale: 10 },
  meme: { fresh: 3, stale: 10 },
  challenge: { fresh: 3, stale: 10 },
  emerging_topic: { fresh: 2, stale: 7 },
  trend: { fresh: 7, stale: 21 },
  signal: { fresh: 45, stale: 180 },
} as const;

export function freshness(date: Date | string, kind: TrendCategory | "signal", now = new Date(), verb = "verificado"): { level: FreshnessLevel; days: number; label: string; warning: string | null } {
  const days = Math.max(0, Math.floor((now.getTime() - new Date(date).getTime()) / DAY));
  const limits = LIMITS[kind as keyof typeof LIMITS] ?? LIMITS.trend;
  const level: FreshnessLevel = days <= limits.fresh ? "fresh" : days <= limits.stale ? "aging" : "stale";
  const label = days === 0 ? `${verb} hoy` : days === 1 ? `${verb} ayer` : `${verb} hace ${days} días`;
  return {
    level,
    days,
    label,
    warning: level === "stale" ? "Dato sin verificar hace tiempo: confirmalo en la fuente antes de usarlo." : level === "aging" ? "Conviene volver a verificarlo pronto." : null,
  };
}
