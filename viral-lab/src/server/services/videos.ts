import { randomUUID } from "node:crypto";
import { and, eq, lt } from "drizzle-orm";
import { z } from "zod";
import type { AcceptedMime } from "@/lib/domain";
import { db, schema } from "@/server/db";
import { AppError, notFound } from "@/server/errors";
import { log } from "@/server/log";
import { storage, storageKeys } from "@/server/storage";
import { assertAcceptableUpload, assertMagicMatches } from "@/server/video/validate";

const { videos } = schema;
const UPLOAD_TTL_SEC = 60 * 60;

export const newUploadSchema = z.object({
  fileName: z.string().trim().min(1).max(255),
  mime: z.string().max(100),
  sizeBytes: z.number().int().positive(),
  title: z.string().trim().max(120).optional(),
});

export async function createUpload(userId: string, input: z.infer<typeof newUploadSchema>) {
  const { mime, ext } = assertAcceptableUpload(input);
  const id = randomUUID();
  const storageKey = storageKeys.source(userId, id, ext);
  const title = input.title || input.fileName.replace(/\.[^.]+$/, "").slice(0, 120);
  await db().insert(videos).values({ id, userId, title, originalName: input.fileName, storageKey, mime, sizeBytes: input.sizeBytes });
  const target = await storage().createUploadTarget(storageKey, { contentType: mime, sizeBytes: input.sizeBytes, expiresInSec: UPLOAD_TTL_SEC });
  return { videoId: id, upload: target };
}

export async function getOwnedVideo(userId: string, videoId: string) {
  const video = await db().query.videos.findFirst({ where: and(eq(videos.id, videoId), eq(videos.userId, userId)) });
  if (!video) throw notFound("El video");
  return video;
}

/** Confirma que el archivo llegó entero y que por dentro es realmente un video. */
export async function completeUpload(userId: string, videoId: string) {
  const video = await getOwnedVideo(userId, videoId);
  if (video.status === "ready") return video;
  const size = await storage().size(video.storageKey);
  if (size === null) throw new AppError("upload_missing", "El archivo todavía no terminó de subir.", 409);
  try {
    if (size !== video.sizeBytes) throw new AppError("upload_incomplete", "La subida quedó incompleta. Probá de nuevo.", 409);
    assertMagicMatches(await storage().readHead(video.storageKey, 64), video.mime as AcceptedMime);
  } catch (error) {
    await rejectVideo(video, error instanceof AppError ? error.message : "Archivo inválido");
    throw error;
  }
  const [ready] = await db().update(videos).set({ status: "ready" }).where(eq(videos.id, video.id)).returning();
  return ready;
}

export async function rejectVideo(video: { id: string; userId: string }, reason: string) {
  await db().update(videos).set({ status: "rejected", rejectionReason: reason }).where(eq(videos.id, video.id));
  await storage().deletePrefix(storageKeys.videoPrefix(video.userId, video.id));
}

/** Borra archivos, fotogramas y todos los análisis asociados. No queda copia. */
export async function deleteVideo(userId: string, videoId: string) {
  const video = await getOwnedVideo(userId, videoId);
  await storage().deletePrefix(storageKeys.videoPrefix(userId, video.id));
  await db().delete(videos).where(eq(videos.id, video.id));
}

export async function renameVideo(userId: string, videoId: string, title: string) {
  const video = await getOwnedVideo(userId, videoId);
  await db().update(videos).set({ title }).where(eq(videos.id, video.id));
}

export async function purgeAbandonedUploads(olderThanHours = 24): Promise<number> {
  const stale = await db().query.videos.findMany({
    where: and(eq(videos.status, "uploading"), lt(videos.createdAt, new Date(Date.now() - olderThanHours * 3_600_000))),
  });
  for (const video of stale) {
    await storage().deletePrefix(storageKeys.videoPrefix(video.userId, video.id));
    await db().delete(videos).where(eq(videos.id, video.id));
  }
  if (stale.length) log("info", "uploads.purged", { count: stale.length });
  return stale.length;
}
