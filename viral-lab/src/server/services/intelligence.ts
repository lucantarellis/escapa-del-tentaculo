import { and, count, desc, eq, gte, ilike, inArray, isNull, max, ne, notInArray, or, sql } from "drizzle-orm";
import { z } from "zod";
import {
  CONTENT_CATEGORY_KEYS, GLOBAL_MARKET, MARKET_KEYS, SINGLE_PLATFORMS, TREND_CATEGORY_KEYS, TREND_PLATFORM_KEYS, TREND_STATES,
  type ContentCategory, type Market, type SinglePlatform, type TrendCategory, type TrendPlatform, type TrendState,
} from "@/lib/domain";
import { capabilities } from "@/server/ai";
import { db, schema } from "@/server/db";
import { notFound } from "@/server/errors";
import { matchTrend } from "@/server/intelligence/matching";
import { QUEUES } from "@/server/queue/jobs";
import { getProfile } from "./profile";

const { jobRuns, platformChanges, platformSignals, sources, trends, weeklyReports } = schema;

const pick = <T extends string>(keys: T[]) => z.enum(keys as [T, ...T[]]).optional().catch(undefined);
export const trendFilterSchema = z.object({
  market: z.enum(MARKET_KEYS as [Market, ...Market[]]).optional().catch(undefined),
  scope: z.enum(["local", "global", "all"]).optional().catch(undefined),
  platform: pick<TrendPlatform>(TREND_PLATFORM_KEYS),
  niche: pick<ContentCategory>(CONTENT_CATEGORY_KEYS),
  category: pick<TrendCategory>(TREND_CATEGORY_KEYS),
  state: pick<TrendState | "unknown">([...(Object.keys(TREND_STATES) as TrendState[]), "unknown"]),
  language: z.string().regex(/^[a-z]{2}$/).optional().catch(undefined),
  city: z.string().trim().max(80).optional().catch(undefined),
  days: z.coerce.number().int().min(1).max(365).optional().catch(undefined),
  q: z.string().trim().max(80).optional().catch(undefined),
});
export type TrendFilter = z.infer<typeof trendFilterSchema>;

const like = (value: string) => `%${value.replace(/[\\%_]/g, "\\$&")}%`;

export async function listTrends(filter: Omit<TrendFilter, "market"> & { market: string; categories?: TrendCategory[]; states?: TrendState[] }, limit = 60) {
  const country = filter.scope === "global" ? eq(trends.country, GLOBAL_MARKET)
    : filter.scope === "all" ? undefined
    : filter.scope === "local" ? eq(trends.country, filter.market)
    : inArray(trends.country, [filter.market, GLOBAL_MARKET]);
  const rows = await db().query.trends.findMany({
    where: and(
      eq(trends.status, "active"), country,
      filter.platform ? eq(trends.platform, filter.platform) : undefined,
      filter.category ? eq(trends.category, filter.category) : filter.categories ? inArray(trends.category, filter.categories) : undefined,
      filter.niche ? sql`${trends.niches} ? ${filter.niche}` : undefined,
      filter.state === "unknown" ? isNull(trends.state) : filter.state ? eq(trends.state, filter.state) : filter.states ? inArray(trends.state, filter.states) : undefined,
      filter.language ? eq(trends.language, filter.language) : undefined,
      filter.city ? ilike(trends.city, like(filter.city)) : undefined,
      filter.days ? gte(trends.detectedAt, new Date(Date.now() - filter.days * 86_400_000)) : undefined,
      filter.q ? or(ilike(trends.name, like(filter.q)), ilike(trends.description, like(filter.q))) : undefined,
    ),
    orderBy: desc(trends.lastVerifiedAt),
    limit: 300,
  });
  const order: Record<TrendState | "none", number> = { emerging: 0, growing: 1, popular: 2, none: 3, saturated: 4, declining: 5 };
  return rows
    .sort((a, b) => Number(a.country === GLOBAL_MARKET) - Number(b.country === GLOBAL_MARKET) || order[a.state ?? "none"] - order[b.state ?? "none"])
    .slice(0, limit);
}
export type TrendRow = Awaited<ReturnType<typeof listTrends>>[number];

export async function trendDetail(id: string) {
  const trend = await db().query.trends.findFirst({ where: eq(trends.id, id), with: { observations: { orderBy: (o, { asc }) => asc(o.observedAt) } } });
  if (!trend) throw notFound("La tendencia");
  return trend;
}

export async function citiesOf(market: string): Promise<string[]> {
  const rows = await db().selectDistinct({ city: trends.city }).from(trends).where(and(eq(trends.country, market), eq(trends.status, "active")));
  return rows.flatMap((r) => r.city ?? []).sort();
}

/** Estado del motor: de dónde viene la información y cuándo se actualizó por última vez. */
export async function engineStatus(market: string) {
  const [lastRuns, [trendInfo], [changeInfo], [sourceInfo]] = await Promise.all([
    db().selectDistinctOn([jobRuns.job], { job: jobRuns.job, status: jobRuns.status, startedAt: jobRuns.startedAt, summary: jobRuns.summary }).from(jobRuns).orderBy(jobRuns.job, desc(jobRuns.startedAt)),
    db().select({ total: count(), last: max(trends.lastVerifiedAt) }).from(trends).where(and(eq(trends.status, "active"), inArray(trends.country, [market, GLOBAL_MARKET]))),
    db().select({ pending: count() }).from(platformChanges).where(eq(platformChanges.status, "pending")),
    db().select({ total: count(), ok: sql<number>`count(*) filter (where ${sources.availability} = 'ok')`.mapWith(Number), last: max(sources.lastCheckedAt) }).from(sources).where(eq(sources.enabled, true)),
  ]);
  const run = (job: string) => lastRuns.find((r) => r.job === job) ?? null;
  const caps = capabilities();
  return {
    trends: { total: trendInfo.total, lastVerifiedAt: trendInfo.last, run: run(QUEUES.trendsSync), formatsRun: run(QUEUES.formatsSync) },
    sources: { total: sourceInfo.total, ok: sourceInfo.ok, lastCheckedAt: sourceInfo.last, run: run(QUEUES.sourcesSync) },
    pendingChanges: changeInfo.pending,
    connections: { youtube: caps.youtube, webResearch: caps.webResearch },
  };
}
export type EngineStatus = Awaited<ReturnType<typeof engineStatus>>;

export async function algorithmData(platform: SinglePlatform) {
  const [signals, changes] = await Promise.all([
    db().query.platformSignals.findMany({ where: eq(platformSignals.platform, platform), orderBy: [platformSignals.kind, platformSignals.slug] }),
    db().query.platformChanges.findMany({ where: and(inArray(platformChanges.platform, [platform, "all"]), ne(platformChanges.status, "rejected")), orderBy: desc(platformChanges.detectedAt), limit: 40 }),
  ]);
  const obsolete = new Map(signals.map((s) => [s.id, s.title]));
  return {
    signals: signals.filter((s) => s.status !== "obsolete"),
    retired: signals.filter((s) => s.status === "obsolete"),
    changes: changes.map((c) => ({ ...c, obsoleteTitles: (c.proposal?.obsoleteSignalIds ?? []).flatMap((id) => obsolete.get(id) ?? []) })),
  };
}
export type AlgorithmData = Awaited<ReturnType<typeof algorithmData>>;

export async function recentChanges(limit: number) {
  return db().query.platformChanges.findMany({ where: ne(platformChanges.status, "rejected"), orderBy: desc(platformChanges.detectedAt), limit });
}
export type ChangeRow = Awaited<ReturnType<typeof recentChanges>>[number];

export async function nicheIntelligence(market: string) {
  const rows = await listTrends({ market }, 300);
  return CONTENT_CATEGORY_KEYS.flatMap((niche) => {
    const list = rows.filter((t) => t.niches.includes(niche));
    if (!list.length) return [];
    return [{ niche, total: list.length, rising: list.filter((t) => t.state === "emerging" || t.state === "growing").length, saturated: list.filter((t) => t.state === "saturated" || t.state === "declining").length, top: list.slice(0, 3) }];
  }).sort((a, b) => b.rising - a.rising || b.total - a.total);
}

/**
 * Oportunidades: crecen, tienen baja saturación, encajan con el perfil y la persona todavía no trabajó el tema.
 * Es la misma compatibilidad que usa el analizador, sin video de por medio.
 */
export async function opportunities(userId: string) {
  const profile = await getProfile(userId);
  const niches = profile.contentCategories;
  if (!niches.length) return { reason: "no_profile" as const, items: [] };
  const [candidates, mine] = await Promise.all([
    listTrends({ market: profile.market, states: ["emerging", "growing"] }, 200),
    db().query.analyses.findMany({ where: eq(schema.analyses.userId, userId), columns: { profile: true }, limit: 100, orderBy: desc(schema.analyses.createdAt) }),
  ]);
  const covered = mine.flatMap((a) => (a.profile ? [`${a.profile.topic} ${a.profile.format}`.toLowerCase()] : []));
  const items = candidates.flatMap((trend) => {
    if (trend.saturation.level !== "low") return [];
    if (covered.some((c) => c.includes(trend.name.replace(/^#/, "").toLowerCase()))) return [];
    const match = matchTrend(trend, {
      profile: { niches, detectedCategory: niches[0], language: "es", hasSpeech: false, hasMusic: "unknown", topic: profile.niche },
      category: niches[0], platforms: profile.platforms.length ? profile.platforms : SINGLE_PLATFORMS, market: profile.market, goal: profile.goals[0] ?? "views", creatorCategories: niches,
    });
    if (!match || match.compatibility === "low" || !trend.niches.some((n) => niches.includes(n))) return [];
    return [{ trend, match }];
  }).sort((a, b) => b.match.points - a.match.points).slice(0, 12);
  return { reason: items.length ? null : "no_data" as const, items };
}

export async function reportsFor(market: string) {
  return db().query.weeklyReports.findMany({ where: eq(weeklyReports.market, market), orderBy: desc(weeklyReports.periodEnd), limit: 12 });
}

export async function relatedTrends(id: string, market: string, niches: ContentCategory[]) {
  if (!niches.length) return [];
  return db().query.trends.findMany({
    where: and(eq(trends.status, "active"), notInArray(trends.id, [id]), inArray(trends.country, [market, GLOBAL_MARKET]), or(...niches.map((n) => sql`${trends.niches} ? ${n}`))),
    orderBy: desc(trends.lastVerifiedAt), limit: 4,
  });
}
