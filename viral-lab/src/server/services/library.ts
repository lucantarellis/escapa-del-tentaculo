import { and, asc, count, desc, eq, exists, gte, ilike, isNotNull, or, sql, type SQL } from "drizzle-orm";
import { z } from "zod";
import { CONTENT_CATEGORY_KEYS, GOAL_KEYS, PLATFORM_KEYS, type AnalysisStatus, type ContentCategory, type Goal, type Platform, type SegmentVerdict } from "@/lib/domain";
import { db, schema } from "@/server/db";
import { storage } from "@/server/storage";

const { analyses, analysisSegments, videos } = schema;
export const PAGE_SIZE = 24;

const orUndefined = <T extends z.ZodType>(s: T) => s.optional().catch(undefined);
export const librarySchema = z.object({
  q: z.string().trim().max(120).catch("").default(""),
  platform: orUndefined(z.enum(PLATFORM_KEYS as [Platform, ...Platform[]])),
  category: orUndefined(z.enum(CONTENT_CATEGORY_KEYS as [ContentCategory, ...ContentCategory[]])),
  goal: orUndefined(z.enum(GOAL_KEYS as [Goal, ...Goal[]])),
  minScore: orUndefined(z.coerce.number().int().min(0).max(100)),
  sort: z.enum(["recent", "oldest", "score_desc", "score_asc", "title"]).catch("recent").default("recent"),
  page: z.coerce.number().int().min(1).max(1000).catch(1).default(1),
});
export type LibraryQuery = z.infer<typeof librarySchema>;

/** El análisis más nuevo de cada video representa al video en listados y promedios. */
const latest = () => db().selectDistinctOn([analyses.videoId], {
  videoId: analyses.videoId, id: analyses.id, status: analyses.status, score: analyses.score, platform: analyses.platform,
  goal: analyses.goal, category: analyses.category, createdAt: analyses.createdAt,
}).from(analyses).orderBy(analyses.videoId, desc(analyses.createdAt)).as("latest");

export interface LibraryItem {
  id: string; title: string; durationSec: number | null; createdAt: Date; videoStatus: "uploading" | "ready" | "rejected"; thumbnailUrl: string | null;
  analysis: { id: string; status: AnalysisStatus; score: number | null; platform: Platform; goal: Goal; category: ContentCategory } | null;
  strip: { start: number; end: number; verdict: SegmentVerdict | null }[];
}

export async function listLibrary(userId: string, query: LibraryQuery): Promise<{ items: LibraryItem[]; total: number; pages: number }> {
  const l = latest();
  const where: (SQL | undefined)[] = [
    eq(videos.userId, userId),
    // Una subida rechazada antes de analizarse ya mostró su error: no ensucia la biblioteca.
    or(eq(videos.status, "ready"), isNotNull(l.id)),
    query.q ? ilike(videos.title, `%${query.q.replace(/[\\%_]/g, "\\$&")}%`) : undefined,
    query.platform ? eq(l.platform, query.platform) : undefined,
    query.category ? eq(l.category, query.category) : undefined,
    query.goal ? eq(l.goal, query.goal) : undefined,
    query.minScore !== undefined ? gte(l.score, query.minScore) : undefined,
  ];
  const order = {
    recent: [desc(videos.createdAt)], oldest: [asc(videos.createdAt)], title: [asc(videos.title)],
    score_desc: [sql`${l.score} desc nulls last`, desc(videos.createdAt)], score_asc: [sql`${l.score} asc nulls last`, desc(videos.createdAt)],
  }[query.sort];
  const [rows, [{ total }]] = await Promise.all([
    db().select({ video: videos, analysis: { id: l.id, status: l.status, score: l.score, platform: l.platform, goal: l.goal, category: l.category } })
      .from(videos).leftJoin(l, eq(l.videoId, videos.id)).where(and(...where)).orderBy(...order).limit(PAGE_SIZE).offset((query.page - 1) * PAGE_SIZE),
    db().select({ total: count() }).from(videos).leftJoin(l, eq(l.videoId, videos.id)).where(and(...where)),
  ]);
  const strips = await stripsOf(rows.flatMap((r) => r.analysis?.id ?? []));
  const items = await Promise.all(rows.map(async ({ video, analysis }): Promise<LibraryItem> => ({
    id: video.id, title: video.title, durationSec: video.durationSec, createdAt: video.createdAt, videoStatus: video.status,
    thumbnailUrl: video.thumbnailKey ? await storage().signedUrl(video.thumbnailKey) : null,
    analysis: analysis as LibraryItem["analysis"],
    strip: strips.get(analysis?.id ?? "") ?? [],
  })));
  return { items, total, pages: Math.max(1, Math.ceil(total / PAGE_SIZE)) };
}

async function stripsOf(ids: string[]) {
  const map = new Map<string, LibraryItem["strip"]>();
  if (!ids.length) return map;
  const rows = await db().query.analysisSegments.findMany({
    where: (s, { inArray }) => inArray(s.analysisId, ids), columns: { analysisId: true, startSec: true, endSec: true, verdict: true }, orderBy: asc(analysisSegments.idx),
  });
  for (const r of rows) map.set(r.analysisId, [...(map.get(r.analysisId) ?? []), { start: r.startSec, end: r.endSec, verdict: r.verdict }]);
  return map;
}

/** Análisis terminados que se pueden comparar, o a los que se les pueden cargar resultados. */
export async function completedAnalyses(userId: string) {
  return db().select({ id: analyses.id, title: videos.title, score: analyses.score, platform: analyses.platform, goal: analyses.goal, category: analyses.category,
    audience: analyses.audience, intent: analyses.intent, market: analyses.market, createdAt: analyses.createdAt, videoId: videos.id })
    .from(analyses).innerJoin(videos, eq(videos.id, analyses.videoId))
    .where(and(eq(analyses.userId, userId), eq(analyses.status, "completed"), isNotNull(analyses.score)))
    .orderBy(desc(analyses.createdAt)).limit(200);
}
export type CompletedAnalysis = Awaited<ReturnType<typeof completedAnalyses>>[number];

export async function hasVideos(userId: string): Promise<boolean> {
  const [row] = await db().select({ yes: exists(db().select().from(videos).where(eq(videos.userId, userId))) }).from(sql`(select 1) as one`);
  return Boolean(row.yes);
}
