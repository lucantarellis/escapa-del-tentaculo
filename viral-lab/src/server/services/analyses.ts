import { and, eq, inArray, lt } from "drizzle-orm";
import { z } from "zod";
import {
  ANALYSIS_STAGES, AUDIENCE_KEYS, CONTENT_CATEGORY_KEYS, GOAL_KEYS, MARKET_KEYS, PLATFORM_KEYS,
  type Audience, type ContentCategory, type Goal, type Market, type Platform,
} from "@/lib/domain";
import { FREE_TIMELINE_SEGMENTS, planHas, type PlanId } from "@/lib/plans";
import { db, schema } from "@/server/db";
import { AppError, notFound } from "@/server/errors";
import { enqueue } from "@/server/queue";
import { QUEUES } from "@/server/queue/jobs";
import { storage } from "@/server/storage";
import { consumeCredits, refundCredits } from "./usage";
import { getOwnedVideo } from "./videos";

const { analyses } = schema;

const oneOf = <T extends string>(keys: T[]) => z.enum(keys as [T, ...T[]]);
export const analysisSettingsSchema = z.object({
  platform: oneOf<Platform>(PLATFORM_KEYS),
  goal: oneOf<Goal>(GOAL_KEYS),
  category: oneOf<ContentCategory>(CONTENT_CATEGORY_KEYS),
  audience: oneOf<Audience>(AUDIENCE_KEYS),
  intent: z.string().trim().max(1000, "La descripción puede tener hasta 1000 caracteres.").default(""),
  market: oneOf<Market>(MARKET_KEYS).default("AR"),
});
export type AnalysisSettings = z.infer<typeof analysisSettingsSchema>;

export async function createAnalysis(userId: string, videoId: string, settings: AnalysisSettings) {
  const video = await getOwnedVideo(userId, videoId);
  if (video.status !== "ready") throw new AppError("video_not_ready", video.rejectionReason ?? "El video todavía no terminó de subir.", 409);
  const running = await db().query.analyses.findFirst({ where: and(eq(analyses.videoId, videoId), inArray(analyses.status, ["queued", "processing"])) });
  if (running) throw new AppError("already_running", "Este video ya se está analizando.", 409);

  const id = await db().transaction(async (tx) => {
    const [row] = await tx.insert(analyses).values({
      userId, videoId, ...settings, stages: ANALYSIS_STAGES.map(({ key }) => ({ key, status: "pending" as const })),
    }).returning({ id: analyses.id });
    await consumeCredits(tx, userId, "analysis", row.id);
    return row.id;
  });
  await submit(id);
  return id;
}

async function submit(analysisId: string) {
  try {
    await enqueue(QUEUES.analysis, { analysisId });
  } catch (error) {
    await db().update(analyses).set({ status: "failed", errorCode: "queue", errorMessage: "No pudimos iniciar el análisis. Probá de nuevo." }).where(eq(analyses.id, analysisId));
    await refundCredits(analysisId);
    throw error;
  }
}

/** Reintento manual después de un fallo. Vuelve a descontar porque el intento fallido se devolvió. */
export async function retryAnalysis(userId: string, analysisId: string) {
  const row = await getOwnedAnalysis(userId, analysisId);
  if (row.status !== "failed" && row.status !== "technical_only") throw new AppError("not_failed", "Este análisis no necesita reintentarse.", 409);
  const video = await getOwnedVideo(userId, row.videoId);
  if (video.status !== "ready") throw new AppError("video_not_ready", video.rejectionReason ?? "El archivo ya no está disponible. Subilo de nuevo.", 409);
  await db().transaction(async (tx) => {
    await consumeCredits(tx, userId, "analysis", row.id);
    await tx.update(analyses).set({ status: "queued", errorCode: null, errorMessage: null, completedAt: null, stages: ANALYSIS_STAGES.map(({ key }) => ({ key, status: "pending" as const })) }).where(eq(analyses.id, row.id));
  });
  await submit(row.id);
}

export async function getOwnedAnalysis(userId: string, id: string) {
  const row = await db().query.analyses.findFirst({ where: and(eq(analyses.id, id), eq(analyses.userId, userId)) });
  if (!row) throw notFound("El análisis");
  return row;
}

/** Estado liviano para consultar mientras se procesa. */
export async function analysisStatus(userId: string, id: string) {
  const row = await getOwnedAnalysis(userId, id);
  return { id: row.id, videoId: row.videoId, status: row.status, stage: row.stage, stages: row.stages, errorMessage: row.errorMessage, attempts: row.attempts };
}

/** Todo lo que necesita la ficha del video, con los límites del plan aplicados en el servidor. */
export async function videoDetail(user: { id: string; plan: PlanId }, videoId: string, analysisId?: string) {
  const video = await db().query.videos.findFirst({
    where: and(eq(schema.videos.id, videoId), eq(schema.videos.userId, user.id)),
    with: {
      analyses: {
        orderBy: (a, { desc }) => desc(a.createdAt),
        columns: { id: true, status: true, score: true, scoreLow: true, scoreHigh: true, createdAt: true, platform: true, goal: true },
        with: { scoringVersion: { columns: { version: true } } },
      },
    },
  });
  if (!video) throw notFound("El video");
  const chosen = analysisId ?? video.analyses[0]?.id;
  const analysis = chosen ? await db().query.analyses.findFirst({
    where: and(eq(analyses.id, chosen), eq(analyses.videoId, video.id), eq(analyses.userId, user.id)),
    with: { categories: true, segments: { orderBy: (s, { asc }) => asc(s.idx) }, scoringVersion: true, publications: true },
  }) : undefined;
  if (chosen && !analysis) throw notFound("El análisis");

  const full = planHas(user.plan, "full_timeline");
  const segments = await Promise.all((analysis?.segments ?? []).map(async (s, i) => {
    const locked = !full && i >= FREE_TIMELINE_SEGMENTS && s.verdict !== null;
    return {
      ...s,
      locked,
      frameUrl: s.frameKey ? await storage().signedUrl(s.frameKey) : null,
      frameKey: undefined,
      ...(locked && { observation: "", problem: null, recommendation: null, priority: "none" as const }),
    };
  }));
  return {
    video: {
      id: video.id, title: video.title, status: video.status, rejectionReason: video.rejectionReason, durationSec: video.durationSec, width: video.width,
      height: video.height, hasAudio: video.hasAudio, createdAt: video.createdAt, sizeBytes: video.sizeBytes,
      url: video.status === "ready" ? await storage().signedUrl(video.storageKey) : null,
      thumbnailUrl: video.thumbnailKey ? await storage().signedUrl(video.thumbnailKey) : null,
    },
    history: video.analyses,
    analysis: analysis ? { ...analysis, segments } : null,
  };
}
export type VideoDetail = Awaited<ReturnType<typeof videoDetail>>;
export type AnalysisDetail = NonNullable<VideoDetail["analysis"]>;

/** Red de seguridad: si un trabajo se perdió entre la base y la cola, se vuelve a encolar. */
export async function recoverStuckAnalyses(olderThanMinutes = 45): Promise<number> {
  const limit = new Date(Date.now() - olderThanMinutes * 60_000);
  const stuck = await db().query.analyses.findMany({
    where: and(inArray(analyses.status, ["queued", "processing"]), lt(analyses.createdAt, limit)),
    columns: { id: true, startedAt: true },
  });
  const lost = stuck.filter((s) => !s.startedAt || s.startedAt < limit);
  for (const { id } of lost) await enqueue(QUEUES.analysis, { analysisId: id });
  return lost.length;
}
