import type { TrendState } from "@/lib/domain";
import type { TrendEvidence, TrendSaturation } from "@/lib/types";

export interface Observation { metric: "views_total" | "searches" | "mentions" | "uses_total" | "rank"; value: number; observedAt: Date }

const HOUR = 3_600_000;
export const RULES = {
  minObservations: 3,
  minSpanHours: 48,
  windowDays: 45,
  growing: 3,
  emerging: 8,
  emergingMaxAgeDays: 10,
  declining: -3,
  saturatedMinAgeDays: 21,
};

const METRIC_LABEL: Record<Observation["metric"], string> = {
  views_total: "visualizaciones por día", searches: "búsquedas estimadas", mentions: "videos distintos que la usan",
  uses_total: "usos por día", rank: "posición en el ranking",
};

/**
 * Clasifica con reglas fijas sobre mediciones propias. Si no alcanzan los datos, el estado queda
 * vacío y se explica qué falta: nunca lo decide un modelo de lenguaje.
 */
export function classifyTrend(all: Observation[], now = new Date()): { state: TrendState | null; evidence: TrendEvidence; saturation: TrendSaturation } {
  const recent = all.filter((o) => now.getTime() - o.observedAt.getTime() <= RULES.windowDays * 24 * HOUR);
  const metric = mostObserved(recent);
  const series = recent.filter((o) => o.metric === metric).sort((a, b) => a.observedAt.getTime() - b.observedAt.getTime());
  const span = series.length ? (series[series.length - 1].observedAt.getTime() - series[0].observedAt.getTime()) / HOUR : 0;
  const base = { observations: series.length, spanHours: Math.round(span), metric, latestValue: series.at(-1)?.value ?? null };

  const insufficient = (explanation: string) => ({
    state: null,
    evidence: { ...base, growthPerDayPct: null, explanation },
    saturation: { level: null, explanation: "Sin mediciones suficientes para estimarla." },
  });

  if (!metric || series.length < RULES.minObservations || span < RULES.minSpanHours) {
    return insufficient(series.length
      ? `Hay ${series.length} ${series.length === 1 ? "medición" : "mediciones"} en ${Math.round(span)} horas. Hacen falta al menos ${RULES.minObservations} separadas por ${RULES.minSpanHours} horas para clasificarla.`
      : "Todavía no hay mediciones de esta tendencia.");
  }

  const levels = toActivity(series, metric);
  if (levels.length < 2) return insufficient("Las mediciones no alcanzan para calcular su evolución.");

  const third = Math.max(1, Math.floor(levels.length / 3));
  const early = average(levels.slice(0, third).map((l) => l.value));
  const late = average(levels.slice(-third).map((l) => l.value));
  const days = Math.max(1, (average(levels.slice(-third).map((l) => l.at)) - average(levels.slice(0, third).map((l) => l.at))) / (24 * HOUR));
  const growth = early > 0 ? ((late / early) ** (1 / days) - 1) * 100 : late > 0 ? 100 : 0;
  const growthPct = Math.round(Math.max(-100, Math.min(999, growth)) * 10) / 10;
  const ageDays = (now.getTime() - Math.min(...all.map((o) => o.observedAt.getTime()))) / (24 * HOUR);
  const peak = Math.max(...levels.map((l) => l.value));

  let state: TrendState;
  if (growthPct <= RULES.declining) state = "declining";
  else if (growthPct >= RULES.emerging && ageDays <= RULES.emergingMaxAgeDays) state = "emerging";
  else if (growthPct >= RULES.growing) state = "growing";
  else state = ageDays >= RULES.saturatedMinAgeDays && late >= peak * 0.7 ? "saturated" : "popular";

  const saturation: TrendSaturation =
    state === "saturated" ? { level: "high", explanation: `Lleva ${Math.round(ageDays)} días cerca de su pico sin crecer.` }
    : state === "declining" ? { level: "medium", explanation: "Ya pasó su mejor momento: mucho contenido disponible y menos interés." }
    : state === "popular" ? { level: "medium", explanation: "Se mantiene estable: hay demanda y también competencia." }
    : { level: "low", explanation: "Todavía crece y no mostró señales de agotamiento." };

  const sign = growthPct > 0 ? "+" : "";
  return {
    state,
    saturation,
    evidence: {
      ...base,
      growthPerDayPct: growthPct,
      explanation: `${sign}${growthPct.toLocaleString("es-AR")}% diario en ${METRIC_LABEL[metric]}, con ${series.length} mediciones a lo largo de ${Math.round(span / 24)} días.`,
    },
  };
}

function mostObserved(obs: Observation[]): Observation["metric"] | null {
  const counts = new Map<Observation["metric"], number>();
  for (const o of obs) counts.set(o.metric, (counts.get(o.metric) ?? 0) + 1);
  return [...counts].sort((a, b) => b[1] - a[1])[0]?.[0] ?? null;
}

/** Convierte cada métrica en "actividad": los totales acumulados pasan a ritmo diario y el ranking se invierte. */
function toActivity(series: Observation[], metric: Observation["metric"]): { at: number; value: number }[] {
  if (metric === "rank") return series.map((o) => ({ at: o.observedAt.getTime(), value: Math.max(1, 101 - o.value) }));
  if (metric !== "views_total" && metric !== "uses_total") return series.map((o) => ({ at: o.observedAt.getTime(), value: o.value }));
  return series.slice(1).flatMap((o, i) => {
    const prev = series[i];
    const hours = (o.observedAt.getTime() - prev.observedAt.getTime()) / HOUR;
    return hours < 1 ? [] : [{ at: o.observedAt.getTime(), value: Math.max(0, o.value - prev.value) / (hours / 24) }];
  });
}

const average = (v: number[]) => v.reduce((a, b) => a + b, 0) / (v.length || 1);
