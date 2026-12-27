export type PlanId = "free" | "pro" | "business";

export type Feature = "full_timeline" | "optimizer" | "comparison" | "trend_matching" | "reports";

export interface Plan {
  id: PlanId;
  name: string;
  tagline: string;
  monthlyCredits: number;
  features: Feature[];
  includes: string[];
  /** Comprometido para el plan pero todavía sin implementar: la UI lo muestra como "en desarrollo". */
  upcoming: string[];
}

export const CREDIT_COST = { analysis: 10, optimization: 2, comparison: 1 } as const;
export type UsageKind = keyof typeof CREDIT_COST;

export const PLANS: Record<PlanId, Plan> = {
  free: {
    id: "free",
    name: "Free",
    tagline: "Para probar el laboratorio con tus primeros videos.",
    monthlyCredits: 50,
    features: ["trend_matching"],
    includes: ["5 análisis por mes", "Score general y por categoría", "Diagnóstico y prioridades", "Primeros 3 intervalos del timeline"],
    upcoming: [],
  },
  pro: {
    id: "pro",
    name: "Pro",
    tagline: "Para quien publica todas las semanas.",
    monthlyCredits: 800,
    features: ["full_timeline", "optimizer", "comparison", "trend_matching"],
    includes: ["Hasta 80 análisis por mes", "Timeline completo", "Las 8 herramientas del optimizador", "Comparador A/B", "Historial completo"],
    upcoming: [],
  },
  business: {
    id: "business",
    name: "Business",
    tagline: "Para agencias y equipos con más de una marca.",
    monthlyCredits: 4000,
    features: ["full_timeline", "optimizer", "comparison", "trend_matching", "reports"],
    includes: ["Hasta 400 análisis por mes", "Todo lo de Pro", "Informe imprimible por análisis"],
    upcoming: ["Equipos", "Múltiples marcas", "Gestión de clientes"],
  },
};

export const FREE_TIMELINE_SEGMENTS = 3;

export function planHas(plan: PlanId, feature: Feature): boolean {
  return PLANS[plan].features.includes(feature);
}
