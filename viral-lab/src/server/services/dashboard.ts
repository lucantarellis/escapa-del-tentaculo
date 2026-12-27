import { and, count, desc, eq, inArray } from "drizzle-orm";
import { SCORE_CATEGORIES } from "@/lib/domain";
import { db, schema } from "@/server/db";
import { buildInsights, categoryAverages, insightRows } from "./insights";
import { librarySchema, listLibrary } from "./library";

const { analyses, notifications } = schema;

/** Todo sale de análisis propios. Si no hay datos, cada bloque queda vacío y la interfaz lo explica. */
export async function dashboardData(userId: string) {
  const [rows, recent, best, activity, [running], history] = await Promise.all([
    insightRows(userId),
    listLibrary(userId, librarySchema.parse({})),
    listLibrary(userId, librarySchema.parse({ sort: "score_desc", minScore: 0 })),
    db().query.notifications.findMany({ where: eq(notifications.userId, userId), orderBy: desc(notifications.createdAt), limit: 6 }),
    db().select({ n: count() }).from(analyses).where(and(eq(analyses.userId, userId), inArray(analyses.status, ["queued", "processing"]))),
    db().query.analyses.findMany({
      where: and(eq(analyses.userId, userId), eq(analyses.status, "completed")), orderBy: desc(analyses.createdAt), limit: 30,
      columns: { id: true, videoId: true, score: true, scoreLow: true, scoreHigh: true, createdAt: true }, with: { video: { columns: { title: true } } },
    }),
  ]);
  const averages = categoryAverages(rows);
  const scores = rows.map((r) => r.score);
  const month = new Date();
  month.setDate(month.getDate() - 30);
  return {
    analyzed: rows.length,
    analyzedLast30: rows.filter((r) => r.createdAt >= month).length,
    average: scores.length ? Math.round(scores.reduce((a, b) => a + b, 0) / scores.length) : null,
    running: running.n,
    evolution: history.reverse().map((h) => ({ id: h.id, videoId: h.videoId, title: h.video.title, score: h.score!, low: h.scoreLow!, high: h.scoreHigh!, date: h.createdAt.toISOString() })),
    recent: recent.items.slice(0, 4),
    best: best.items.slice(0, 3),
    strengths: averages.slice(0, 3),
    // Con pocas categorías evaluadas, la misma no puede ser fortaleza y oportunidad a la vez.
    opportunities: averages.slice(3).slice(-3).reverse().map((c) => ({ ...c, question: SCORE_CATEGORIES[c.key].question })),
    insights: buildInsights(rows),
    activity,
  };
}
export type DashboardData = Awaited<ReturnType<typeof dashboardData>>;
