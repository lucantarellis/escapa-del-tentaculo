import { and, count, desc, eq, gte, inArray, lt, ne } from "drizzle-orm";
import { GLOBAL_MARKET, TREND_CATEGORIES, TREND_CATEGORY_KEYS, marketLabel } from "@/lib/domain";
import type { WeeklyReportContent } from "@/lib/types";
import { capabilities } from "@/server/ai";
import { db, schema } from "@/server/db";
import type { RunReport } from "./runs";
import { activeMarkets } from "./trends-sync";

const WEEK = 7 * 86_400_000;

/** El informe sale de la base, sin redacción automática: si no hubo novedades, lo dice. */
export async function buildWeeklyReport(market: string, end: Date): Promise<WeeklyReportContent> {
  const start = new Date(end.getTime() - WEEK);
  const { platformChanges, trends, jobRuns, sources } = schema;
  const places = [market, GLOBAL_MARKET];
  const [changes, fresh, active, [stale], runs, broken] = await Promise.all([
    db().query.platformChanges.findMany({ where: and(gte(platformChanges.detectedAt, start), lt(platformChanges.detectedAt, end), ne(platformChanges.status, "rejected")), orderBy: desc(platformChanges.detectedAt), limit: 30 }),
    db().query.trends.findMany({ where: and(gte(trends.detectedAt, start), lt(trends.detectedAt, end), inArray(trends.country, places)), orderBy: desc(trends.detectedAt), limit: 30 }),
    db().query.trends.findMany({ where: and(eq(trends.status, "active"), inArray(trends.country, places)) }),
    db().select({ n: count() }).from(trends).where(and(eq(trends.status, "active"), inArray(trends.country, places), lt(trends.lastVerifiedAt, start))),
    db().query.jobRuns.findMany({ where: and(gte(jobRuns.startedAt, start), lt(jobRuns.startedAt, end)), columns: { status: true } }),
    db().query.sources.findMany({ where: and(eq(sources.enabled, true), inArray(sources.availability, ["error", "blocked"])), columns: { name: true } }),
  ]);
  const movers = active.filter((t) => t.evidence.growthPerDayPct !== null && Math.abs(t.evidence.growthPerDayPct) >= 3)
    .sort((a, b) => Math.abs(b.evidence.growthPerDayPct!) - Math.abs(a.evidence.growthPerDayPct!)).slice(0, 10);
  const covered = new Set(active.map((t) => t.category));
  const empty = TREND_CATEGORY_KEYS.filter((k) => !covered.has(k));
  const caps = capabilities();
  return {
    changes: changes.map((c) => ({ title: c.title, platform: c.platform, status: c.status, url: c.sourceUrl, detectedAt: c.detectedAt.toISOString() })),
    newTrends: fresh.map((t) => ({ name: t.name, platform: t.platform, category: t.category, country: t.country, state: t.state })),
    movers: movers.map((t) => ({ name: t.name, platform: t.platform, growthPerDayPct: t.evidence.growthPerDayPct!, state: t.state })),
    staleTrends: stale.n,
    runs: { succeeded: runs.filter((r) => r.status === "succeeded" || r.status === "partial").length, failed: runs.filter((r) => r.status === "failed").length },
    gaps: [
      ...(caps.youtube ? [] : ["YouTube Data API sin conectar: no hay mediciones propias dentro de una red social."]),
      ...(caps.webResearch ? [] : ["Sin investigación web asistida: los formatos y estilos dependen de la carga manual."]),
      ...(broken.length ? [broken.length > 3 ? `${broken.length} fuentes con problemas de lectura, entre ellas ${broken.slice(0, 3).map((b) => b.name).join(", ")}.` : `Fuentes con problemas de lectura: ${broken.map((b) => b.name).join(", ")}.`] : []),
      ...(empty.length ? [`Sin tendencias cargadas para ${marketLabel(market)} en: ${empty.map((k) => TREND_CATEGORIES[k].toLowerCase()).join(", ")}.`] : []),
    ],
  };
}

export async function runWeeklyReports(now = new Date()): Promise<RunReport> {
  const end = new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), now.getUTCDate()));
  end.setUTCDate(end.getUTCDate() + 1);
  const markets = await activeMarkets();
  for (const market of markets) {
    const content = await buildWeeklyReport(market, end);
    await db().insert(schema.weeklyReports).values({ market, periodStart: new Date(end.getTime() - WEEK), periodEnd: end, content })
      .onConflictDoUpdate({ target: [schema.weeklyReports.market, schema.weeklyReports.periodEnd], set: { content, createdAt: new Date() } });
  }
  return { summary: `Informe generado para ${markets.map(marketLabel).join(", ")}.`, details: markets.map((m) => ({ item: marketLabel(m), ok: true, message: "Listo" })) };
}
