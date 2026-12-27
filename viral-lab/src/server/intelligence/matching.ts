import { GLOBAL_MARKET, TREND_CATEGORIES, TREND_STATES, marketLabel, MARKETS, type ContentCategory, type Goal, type Market, type SinglePlatform, type TrendCategory, type TrendPlatform, type TrendState } from "@/lib/domain";
import { freshness } from "@/lib/freshness";
import type { ContentProfile, TrendEvidence, TrendMatch, TrendSaturation } from "@/lib/types";

export interface TrendCandidate {
  id: string; name: string; description: string; platform: TrendPlatform; category: TrendCategory; country: string; language: string;
  niches: ContentCategory[]; state: TrendState | null; evidence: TrendEvidence; saturation: TrendSaturation;
  sourceName: string; sourceUrl: string; reliability: TrendMatch["reliability"]; lastVerifiedAt: Date;
}

export interface MatchContext {
  profile: Pick<ContentProfile, "niches" | "detectedCategory" | "language" | "hasSpeech" | "hasMusic" | "topic">;
  category: ContentCategory;
  platforms: SinglePlatform[];
  market: string;
  goal: Goal;
  /** Preferencias del creador, para no recomendar algo ajeno a su identidad. */
  creatorCategories: ContentCategory[];
}

/** Formatos que casi siempre van con un tipo de contenido, más allá del nicho declarado. */
const AFFINITY: Partial<Record<TrendCategory, ContentCategory[]>> = {
  lifestyle_format: ["lifestyle", "vlog", "motherhood", "travel", "beauty", "fashion"],
  educational_format: ["educational", "tutorial", "entrepreneurship", "fitness", "food"],
  commercial: ["advertising", "entrepreneurship"],
  storytelling_format: ["storytime", "vlog", "personal_brand", "entertainment"],
  meme: ["humor", "entertainment"],
  challenge: ["entertainment", "fitness", "humor"],
};

/**
 * Compatibilidad entre una tendencia y un video. Que algo sea popular no suma puntos por sí solo:
 * pesan el nicho, la plataforma, el mercado y qué tan reciente es el dato.
 */
export function matchTrend(trend: TrendCandidate, ctx: MatchContext, now = new Date()): (TrendMatch & { points: number }) | null {
  const reasons: string[] = [];
  const warnings: string[] = [];
  let points = 0;
  let foreign = false;

  const videoNiches = new Set<ContentCategory>([ctx.category, ctx.profile.detectedCategory, ...ctx.profile.niches]);
  const shared = trend.niches.filter((n) => videoNiches.has(n));
  const affine = AFFINITY[trend.category]?.some((n) => videoNiches.has(n)) ?? false;
  if (shared.length) {
    points += 35;
    reasons.push("Se observó en el mismo nicho que tu video.");
  } else if (affine) {
    points += 22;
    reasons.push(`Es una tendencia de tipo "${TREND_CATEGORIES[trend.category].toLowerCase()}", cercana a tu contenido.`);
  } else if (trend.niches.length) {
    return null;
  } else {
    points += 8;
    warnings.push("La fuente no indica en qué nicho funciona.");
  }
  if (ctx.creatorCategories.some((c) => trend.niches.includes(c))) {
    points += 8;
    reasons.push("Coincide con las categorías de tu perfil creativo.");
  }

  if ((ctx.platforms as string[]).includes(trend.platform)) {
    points += 25;
    reasons.push("Se detectó en la plataforma donde vas a publicar.");
  } else if (trend.platform === "web") {
    points += 8;
    warnings.push("Viene de búsquedas web: muestra interés por el tema, no uso dentro de la red social.");
  } else {
    points += 5;
    warnings.push("Se detectó en otra plataforma y su desempeño puede no trasladarse.");
  }

  const market = marketLabel(ctx.market);
  if (trend.country === ctx.market) {
    points += 20;
    reasons.push(`Tiene datos propios de ${market}.`);
  } else if (trend.country === GLOBAL_MARKET) {
    points += 10;
    warnings.push(`Es un dato global: no hay una medición específica de ${market}.`);
  } else {
    points -= 5;
    // Sin datos del mercado propio nunca llega a compatibilidad alta, por bien que encaje lo demás.
    foreign = true;
    warnings.push(`Se observó en ${marketLabel(trend.country)} y no hay datos de ${market}. Es otro mercado: tomala como referencia.`);
  }
  const marketLanguage = MARKETS[ctx.market as Market]?.language;
  if (trend.category === "verbal_hook" && marketLanguage && trend.language !== marketLanguage) {
    points -= 8;
    warnings.push("Es una fórmula verbal en otro idioma: necesita adaptación, no traducción literal.");
  }

  switch (trend.state) {
    case "emerging": case "growing": points += 12; reasons.push(`Está ${TREND_STATES[trend.state].toLowerCase()}.`); break;
    case "popular": points += 6; break;
    case "saturated": points -= 12; warnings.push("Está saturada: cuesta diferenciarse sin un giro propio."); break;
    case "declining": points -= 15; warnings.push("Está en descenso."); break;
    default: warnings.push("Todavía no hay mediciones suficientes para saber si crece o baja.");
  }

  const age = freshness(trend.lastVerifiedAt, trend.category, now);
  if (age.level === "stale") {
    points -= 20;
    warnings.push(`Última verificación hace ${age.days} días.`);
  } else if (age.level === "fresh") points += 5;

  if (trend.category === "viral_audio" && ctx.profile.hasSpeech) {
    warnings.push("Tu video tiene voz: el audio tendría que ir de fondo y a bajo volumen.");
  }

  if (points < 30) return null;
  return {
    points,
    trendId: trend.id,
    name: trend.name,
    platform: trend.platform,
    country: trend.country,
    category: trend.category,
    state: trend.state,
    compatibility: points >= 70 && !foreign ? "high" : points >= 48 ? "medium" : "low",
    reasons,
    warnings,
    howToApply: null,
    sourceName: trend.sourceName,
    sourceUrl: trend.sourceUrl,
    reliability: trend.reliability,
    lastVerifiedAt: trend.lastVerifiedAt.toISOString(),
    stateExplanation: trend.evidence.explanation,
  };
}

export function rankTrends(trends: TrendCandidate[], ctx: MatchContext, limit = 8, now = new Date()) {
  return trends.flatMap((t) => matchTrend(t, ctx, now) ?? []).sort((a, b) => b.points - a.points).slice(0, limit);
}

