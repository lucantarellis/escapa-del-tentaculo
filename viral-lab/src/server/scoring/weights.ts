import { EVALUATED_CATEGORIES, type ContentCategory, type EvaluatedCategory, type Goal } from "@/lib/domain";
import type { ScoringWeights } from "@/lib/types";

/**
 * Pesos iniciales. "Hook visual y verbal" vale 15 y se reparte entre sus dos categorías.
 *
 * Los multiplicadores por objetivo y categoría son un criterio editorial de VIRAL LAB:
 * ninguna plataforma publica los pesos de su algoritmo y acá no se afirma lo contrario.
 */
export const DEFAULT_WEIGHTS: ScoringWeights = {
  base: {
    hook_visual: 7.5, hook_script: 7.5, retention: 15, storytelling: 10, visual_quality: 10, audio: 5,
    captions: 5, engagement: 10, authenticity: 10, discovery: 10, cta: 10,
  },
  goals: {
    views: { hook_visual: 1.3, hook_script: 1.2, retention: 1.3, cta: 0.6 },
    followers: { authenticity: 1.3, cta: 1.1, retention: 1.1 },
    comments: { engagement: 1.6, cta: 1.1, storytelling: 1.1 },
    shares: { engagement: 1.5, storytelling: 1.2, cta: 0.8 },
    saves: { engagement: 1.2, discovery: 1.3, captions: 1.2 },
    sales: { cta: 1.7, hook_script: 1.1, visual_quality: 1.1 },
    personal_brand: { authenticity: 1.6, storytelling: 1.1 },
    educate: { storytelling: 1.1, captions: 1.4, discovery: 1.3, audio: 1.2 },
    community: { engagement: 1.4, authenticity: 1.3, cta: 0.9 },
  },
  categories: {
    lifestyle: { visual_quality: 1.2, authenticity: 1.2, cta: 0.7 },
    vlog: { authenticity: 1.3, storytelling: 1.2, cta: 0.6 },
    storytime: { hook_script: 1.4, storytelling: 1.5, audio: 1.3, visual_quality: 0.7 },
    tutorial: { captions: 1.3, discovery: 1.3, storytelling: 0.8 },
    educational: { captions: 1.3, discovery: 1.3, hook_script: 1.2 },
    entertainment: { retention: 1.2, engagement: 1.2, cta: 0.5 },
    humor: { retention: 1.3, storytelling: 1.2, cta: 0.4, visual_quality: 0.8 },
    fashion: { hook_visual: 1.4, visual_quality: 1.4, hook_script: 0.7 },
    beauty: { visual_quality: 1.3, hook_visual: 1.2 },
    fitness: { visual_quality: 1.1, captions: 1.2 },
    food: { hook_visual: 1.4, visual_quality: 1.3, hook_script: 0.8 },
    travel: { visual_quality: 1.4, hook_visual: 1.3, discovery: 1.1 },
    motherhood: { authenticity: 1.4, engagement: 1.2 },
    entrepreneurship: { hook_script: 1.2, authenticity: 1.1, cta: 1.1 },
    advertising: { cta: 1.5, visual_quality: 1.2, authenticity: 0.8 },
    personal_brand: { authenticity: 1.4 },
  },
};

const LIMITS = { min: 0.25, max: 2.5 };

/**
 * Pesos efectivos que suman 100: base × objetivo × categoría, sin las categorías que no aplican.
 * Lo que no corresponde al tipo de contenido no resta: su peso se reparte entre las demás.
 */
export function effectiveWeights(
  weights: ScoringWeights,
  ctx: { goal: Goal; category: ContentCategory },
  applicable: (key: EvaluatedCategory) => boolean = () => true,
): Record<EvaluatedCategory, number> {
  const raw = EVALUATED_CATEGORIES.map((key) => {
    if (!applicable(key)) return [key, 0] as const;
    const factor = (weights.goals[ctx.goal]?.[key] ?? 1) * (weights.categories[ctx.category]?.[key] ?? 1);
    return [key, weights.base[key] * Math.min(LIMITS.max, Math.max(LIMITS.min, factor))] as const;
  });
  const total = raw.reduce((sum, [, w]) => sum + w, 0);
  return Object.fromEntries(raw.map(([key, w]) => [key, total ? (w / total) * 100 : 0])) as Record<EvaluatedCategory, number>;
}

export function assertValidWeights(weights: ScoringWeights): string | null {
  const values = EVALUATED_CATEGORIES.map((k) => weights.base[k]);
  if (values.some((v) => !Number.isFinite(v) || v < 0)) return "Cada peso tiene que ser un número mayor o igual a cero.";
  const total = values.reduce((a, b) => a + b, 0);
  if (Math.abs(total - 100) > 0.01) return `Los pesos base suman ${Math.round(total * 10) / 10} y tienen que sumar 100.`;
  return null;
}
