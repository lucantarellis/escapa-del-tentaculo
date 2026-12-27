import { randomUUID } from "node:crypto";
import fs from "node:fs/promises";
import path from "node:path";
import type { PlanId } from "@/lib/plans";
import { db, schema } from "@/server/db";
import { env, resetEnvForTests } from "@/server/env";
import { createAnalysis, type AnalysisSettings } from "@/server/services/analyses";
import { completeUpload, createUpload } from "@/server/services/videos";
import { localPath } from "@/server/storage/local";

export async function makeUser(plan: PlanId = "pro", role: "user" | "admin" = "user") {
  const id = randomUUID();
  await db().insert(schema.user).values({ id, name: "Persona de prueba", email: `${id}@viral.test`, plan, role });
  return id;
}

/** Hace lo mismo que el navegador: pide el destino, sube los bytes y confirma. */
export async function uploadFile(userId: string, file: string, opts: { fileName?: string; mime?: string; title?: string } = {}) {
  const { size } = await fs.stat(file);
  const { videoId } = await createUpload(userId, { fileName: opts.fileName ?? "prueba.mp4", mime: opts.mime ?? "video/mp4", sizeBytes: size, title: opts.title });
  const video = await db().query.videos.findFirst({ where: (v, { eq }) => eq(v.id, videoId) });
  const target = localPath(video!.storageKey);
  await fs.mkdir(path.dirname(target), { recursive: true });
  await fs.copyFile(file, target);
  await completeUpload(userId, videoId);
  return videoId;
}

export const SETTINGS: AnalysisSettings = { platform: "instagram_reels", goal: "views", category: "educational", audience: "new", intent: "", market: "AR" };

export async function analyze(userId: string, videoId: string, settings: Partial<AnalysisSettings> = {}) {
  return createAnalysis(userId, videoId, { ...SETTINGS, ...settings });
}

export function setEnv(values: Record<string, string | undefined>) {
  for (const [k, v] of Object.entries(values)) {
    if (v === undefined) delete process.env[k];
    else process.env[k] = v;
  }
  resetEnvForTests();
  return env();
}
