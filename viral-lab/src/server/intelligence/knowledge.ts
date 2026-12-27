import { and, desc, eq, gte, inArray, ne, or } from "drizzle-orm";
import { GLOBAL_MARKET, type Platform, type SinglePlatform, expandPlatform } from "@/lib/domain";
import type { KnowledgeSnapshot, ScoringWeights } from "@/lib/types";
import { db, schema } from "@/server/db";
import { DEFAULT_WEIGHTS } from "@/server/scoring/weights";

const TREND_WINDOW_DAYS = 60;

/** Señales vigentes de las plataformas elegidas. Las obsoletas quedan afuera del análisis. */
export async function activeSignals(platforms: SinglePlatform[]) {
  return db().query.platformSignals.findMany({
    where: and(inArray(schema.platformSignals.platform, platforms), ne(schema.platformSignals.status, "obsolete")),
    orderBy: [schema.platformSignals.platform, schema.platformSignals.kind, schema.platformSignals.slug],
  });
}

export async function currentTrends(market: string) {
  const since = new Date(Date.now() - TREND_WINDOW_DAYS * 86_400_000);
  const rows = await db().query.trends.findMany({
    where: and(eq(schema.trends.status, "active"), gte(schema.trends.lastVerifiedAt, since)),
    orderBy: desc(schema.trends.lastVerifiedAt),
    limit: 400,
  });
  // Primero el mercado propio y lo global; el resto entra al final y con advertencia.
  const rank = (country: string) => (country === market ? 0 : country === GLOBAL_MARKET ? 1 : 2);
  return rows.sort((a, b) => rank(a.country) - rank(b.country));
}

export async function activeScoringVersion(platform: Platform) {
  return db().query.scoringVersions.findFirst({
    where: and(eq(schema.scoringVersions.platform, platform), eq(schema.scoringVersions.status, "active")),
  });
}

export interface Knowledge {
  snapshot: KnowledgeSnapshot;
  signals: Awaited<ReturnType<typeof activeSignals>>;
  trends: Awaited<ReturnType<typeof currentTrends>>;
  weights: ScoringWeights;
  scoringVersionId: string | null;
}

/**
 * Foto de lo que se sabía al momento del análisis. Se guarda completa junto al resultado:
 * permite responder "por qué me recomendaste esto" aunque la base haya cambiado después.
 */
export async function consultKnowledge(platform: Platform, market: string): Promise<Knowledge> {
  const platforms = expandPlatform(platform);
  const [signals, trends, version, lastRun] = await Promise.all([
    activeSignals(platforms),
    currentTrends(market),
    activeScoringVersion(platform),
    db().query.trends.findFirst({ where: or(eq(schema.trends.country, market), eq(schema.trends.country, GLOBAL_MARKET)), orderBy: desc(schema.trends.lastVerifiedAt) }),
  ]);
  return {
    signals,
    trends,
    weights: version?.weights ?? DEFAULT_WEIGHTS,
    scoringVersionId: version?.id ?? null,
    snapshot: {
      generatedAt: new Date().toISOString(),
      market,
      scoringVersions: [{ platform, version: version?.version ?? "inicial", activatedAt: version?.activatedAt?.toISOString() ?? null }],
      signals: signals.map((s) => ({
        id: s.id, platform: s.platform, kind: s.kind, title: s.title, description: s.description, weightNote: s.weightNote,
        sourceName: s.sourceName, sourceUrl: s.sourceUrl, reliability: s.reliability, verifiedAt: s.verifiedAt.toISOString(), verification: s.verification,
      })),
      trendsConsidered: trends.length,
      trendsLastUpdate: lastRun?.lastVerifiedAt.toISOString() ?? null,
    },
  };
}
