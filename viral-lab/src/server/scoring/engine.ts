import { EVALUATED_CATEGORIES, SCORE_CATEGORIES, criteriaOf, type Confidence, type ContentCategory, type EvaluatedCategory, type Goal } from "@/lib/domain";
import type { CategoryCriterion, CategoryResult, EligibilityCheck, ScoringWeights, TechnicalReport } from "@/lib/types";
import { measuredCriteria } from "./measured";
import { effectiveWeights } from "./weights";

/** Lo que aporta la IA por categoría, ya saneado. Las notas son por criterio (0-4), nunca un score final. */
export interface CategoryEvaluation {
  key: EvaluatedCategory;
  applicable: boolean;
  notApplicableReason: string | null;
  confidence: Confidence;
  summary: string;
  criteria: { key: string; rating: number | null; evidence: string; timestamps: number[] }[];
  strengths: string[];
  weaknesses: string[];
}

export interface ScoreOutcome {
  score: number;
  low: number;
  high: number;
  level: string;
  confidence: Confidence;
  categories: CategoryResult[];
}

/** Margen de cada categoría según la confianza de la evaluación. */
const MARGIN: Record<Confidence, number> = { high: 4, medium: 7, low: 12 };
const MIN_CRITERIA = 2;

export function computeScore(input: {
  evaluations: CategoryEvaluation[];
  technical: TechnicalReport;
  weights: ScoringWeights;
  goal: Goal;
  category: ContentCategory;
  eligibility: EligibilityCheck[];
}): ScoreOutcome {
  const measured = measuredCriteria(input.technical);
  const byKey = new Map(input.evaluations.map((e) => [e.key, e]));

  const partial = EVALUATED_CATEGORIES.map((key) => {
    const evaluation = byKey.get(key);
    const criteria = mergeCriteria(key, evaluation?.criteria ?? [], measured[key] ?? []);
    const rated = criteria.filter((c) => c.rating !== null);
    // Una categoría sin evidencia suficiente no puntúa: es preferible decirlo antes que adivinar.
    const enough = rated.length >= MIN_CRITERIA;
    const applicable = Boolean(evaluation?.applicable) && enough;
    const exact = applicable ? (rated.reduce((s, c) => s + c.rating!, 0) / (rated.length * 4)) * 100 : null;
    return { key, evaluation, criteria, applicable, exact, enough };
  });

  const applies = new Map(partial.map((p) => [p.key, p.applicable]));
  const weights = effectiveWeights(input.weights, input, (key) => applies.get(key) ?? false);

  let total = 0, margin = 0;
  const categories: CategoryResult[] = partial.map(({ key, evaluation, criteria, applicable, exact, enough }) => {
    const confidence = evaluation?.confidence ?? "low";
    if (exact !== null) {
      total += (exact * weights[key]) / 100;
      margin += (MARGIN[confidence] * weights[key]) / 100;
    }
    return {
      key,
      applicable,
      score: exact === null ? null : toStep(exact),
      weight: Math.round(weights[key] * 10) / 10,
      confidence,
      summary: evaluation?.summary ?? "",
      notApplicableReason: applicable ? null : evaluation?.applicable && !enough
        ? "No hubo evidencia suficiente para puntuarla."
        : evaluation?.notApplicableReason ?? "No corresponde a este tipo de contenido.",
      criteria,
      strengths: evaluation?.strengths ?? [],
      weaknesses: evaluation?.weaknesses ?? [],
    };
  });

  const score = Math.round(total);
  categories.push(performance(categories, input.eligibility));
  return {
    score,
    low: Math.max(0, Math.round(total - margin)),
    high: Math.min(100, Math.round(total + margin)),
    level: scoreLevel(score),
    confidence: margin <= 5.5 ? "high" : margin <= 8.5 ? "medium" : "low",
    categories,
  };
}

function mergeCriteria(key: EvaluatedCategory, fromAI: CategoryEvaluation["criteria"], measured: CategoryCriterion[]): CategoryCriterion[] {
  const overridden = new Set(measured.map((m) => m.key));
  const labels = criteriaOf(key);
  return [
    ...measured,
    ...fromAI.filter((c) => !overridden.has(c.key) && labels[c.key]).map((c) => ({ ...c, label: labels[c.key], source: "ai" as const })),
  ];
}

/** Las categorías se muestran de 5 en 5: una nota por rúbrica no justifica más precisión. */
const toStep = (value: number) => Math.round(value / 5) * 5;

export function scoreLevel(score: number): string {
  if (score >= 88) return "Excepcional";
  if (score >= 75) return "Muy bueno";
  if (score >= 60) return "Sólido";
  if (score >= 40) return "En desarrollo";
  return "Para rearmar";
}

/** Categoría 12: se deriva de las otras y no suma al score, para no contar dos veces lo mismo. */
const PERFORMANCE_MIX: [EvaluatedCategory, number][] = [
  ["hook_visual", 0.17], ["hook_script", 0.13], ["retention", 0.3], ["engagement", 0.22], ["discovery", 0.18],
];

function performance(categories: CategoryResult[], eligibility: EligibilityCheck[]): CategoryResult {
  const parts = PERFORMANCE_MIX.flatMap(([key, share]) => {
    const found = categories.find((c) => c.key === key);
    return found?.score != null ? [{ share, score: found.score, label: SCORE_CATEGORIES[key].label, confidence: found.confidence }] : [];
  });
  const share = parts.reduce((s, p) => s + p.share, 0);
  const fails = eligibility.filter((c) => c.status === "fail");
  const warns = eligibility.filter((c) => c.status === "warn");
  const base = share >= 0.5 ? parts.reduce((s, p) => s + p.score * p.share, 0) / share : null;
  const penalty = Math.min(30, fails.length * 12 + warns.length * 4);
  return {
    key: "performance",
    applicable: base !== null,
    score: base === null ? null : toStep(Math.max(0, base - penalty)),
    weight: 0,
    confidence: parts.some((p) => p.confidence === "low") ? "low" : "medium",
    summary: "Estimación construida con hook, retención, engagement, descubrimiento y elegibilidad. No es una probabilidad de viralizarse.",
    notApplicableReason: base === null ? "Faltan categorías evaluadas para estimarlo." : null,
    criteria: [
      ...parts.map((p) => ({ key: p.label, label: p.label, rating: Math.round((p.score / 25) * 2) / 2, evidence: `Aporta ${Math.round((p.share / share) * 100)}% de la estimación con ${p.score} puntos.`, timestamps: [], source: "measured" as const })),
      ...[...fails, ...warns].map((c) => ({ key: c.key + c.platform, label: c.label, rating: c.status === "fail" ? 0 : 2, evidence: c.detail, timestamps: [], source: "measured" as const })),
    ],
    strengths: parts.filter((p) => p.score >= 75).map((p) => `${p.label}: ${p.score}`),
    weaknesses: parts.filter((p) => p.score < 55).map((p) => `${p.label}: ${p.score}`),
  };
}

export function performanceLabel(score: number | null): string {
  if (score === null) return "Sin datos suficientes";
  if (score >= 75) return "Bases fuertes";
  if (score >= 55) return "Bases aceptables";
  return "Bases débiles";
}

export function dimensionScore(categories: CategoryResult[], dimension: "technical" | "creative"): number | null {
  const parts = categories.filter((c) => c.score !== null && SCORE_CATEGORIES[c.key].dimension === dimension && c.weight > 0);
  const total = parts.reduce((s, c) => s + c.weight, 0);
  return total ? toStep(parts.reduce((s, c) => s + c.score! * c.weight, 0) / total) : null;
}
