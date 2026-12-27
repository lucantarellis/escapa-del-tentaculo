import { EVALUATED_CATEGORIES, criteriaOf, type EvaluatedCategory } from "@/lib/domain";
import type { PriorityItem } from "@/lib/types";
import type { CategoryEvaluation } from "@/server/scoring/engine";
import type { RawEvaluation } from "./schemas";

export interface CleanEvaluation {
  summary: string;
  categories: CategoryEvaluation[];
  hookSynergy: { rating: number | null; explanation: string };
  timeline: Map<number, Omit<RawEvaluation["timeline"][number], "segment">>;
  priorities: PriorityItem[];
  performance: RawEvaluation["performance"];
}

/**
 * La IA devuelve datos con la forma correcta, pero eso no garantiza que sean ciertos.
 * Acá se descarta lo que no se puede anclar al video: segundos fuera de duración, intervalos o
 * criterios inexistentes, notas sin evidencia y referencias a fuentes que nunca se le dieron.
 */
export function sanitizeEvaluation(raw: RawEvaluation, ctx: { durationSec: number; segments: number; signalRefs: Map<string, string> }): CleanEvaluation {
  const times = (values: number[]) => [...new Set(values.filter((t) => Number.isFinite(t) && t >= 0 && t <= ctx.durationSec).map((t) => Math.round(t * 10) / 10))].sort((a, b) => a - b);
  const rating = (value: string) => (value === "na" ? null : Number(value));
  const list = (values: string[]) => values.map((v) => v.trim()).filter(Boolean).slice(0, 5);

  const seen = new Set<EvaluatedCategory>();
  const categories = raw.categories.flatMap((c): CategoryEvaluation[] => {
    if (seen.has(c.key)) return [];
    seen.add(c.key);
    const known = criteriaOf(c.key);
    const used = new Set<string>();
    return [{
      key: c.key,
      applicable: c.applicable,
      notApplicableReason: c.notApplicableReason,
      confidence: c.confidence,
      summary: c.summary.trim(),
      criteria: c.criteria.flatMap((k) => {
        if (!known[k.key] || used.has(k.key)) return [];
        used.add(k.key);
        const evidence = k.evidence.trim();
        // Sin evidencia no hay nota.
        return [{ key: k.key, rating: evidence ? rating(k.rating) : null, evidence, timestamps: times(k.timestamps) }];
      }),
      strengths: list(c.strengths),
      weaknesses: list(c.weaknesses),
    }];
  });

  for (const key of EVALUATED_CATEGORIES) {
    if (!seen.has(key)) {
      categories.push({ key, applicable: false, notApplicableReason: "La evaluación no la cubrió.", confidence: "low", summary: "", criteria: [], strengths: [], weaknesses: [] });
    }
  }

  const timeline: CleanEvaluation["timeline"] = new Map();
  for (const { segment, ...rest } of raw.timeline) {
    if (segment < 0 || segment >= ctx.segments || timeline.has(segment)) continue;
    timeline.set(segment, { ...rest, priority: rest.recommendation ? rest.priority : "none" });
  }

  const order = { high: 0, medium: 1, low: 2 };
  return {
    summary: raw.summary.trim(),
    categories,
    hookSynergy: { rating: rating(raw.hookSynergy.rating), explanation: raw.hookSynergy.explanation.trim() },
    timeline,
    priorities: raw.priorities
      .map(({ signalRefs, ...p }) => ({ ...p, timestamps: times(p.timestamps), signalIds: signalRefs.flatMap((r) => ctx.signalRefs.get(r.trim().toUpperCase()) ?? []) }))
      .sort((a, b) => order[a.priority] - order[b.priority])
      .slice(0, 8),
    performance: { drivers: list(raw.performance.drivers), risks: list(raw.performance.risks), statement: raw.performance.statement.trim() },
  };
}
