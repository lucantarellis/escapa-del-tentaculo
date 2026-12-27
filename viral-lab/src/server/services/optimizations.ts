import fs from "node:fs/promises";
import os from "node:os";
import path from "node:path";
import { and, desc, eq } from "drizzle-orm";
import { z } from "zod";
import { OPTIMIZER_TOOL_KEYS, SCORE_CATEGORIES, SEGMENT_VERDICTS, expandPlatform, type OptimizerTool } from "@/lib/domain";
import { optimizerSchemas, type OptimizerOutput, type OptimizerRaw } from "@/lib/optimizer";
import { requireAI } from "@/server/ai";
import type { AIPart } from "@/server/ai/types";
import { describeBrief, describeCreator, describeTranscript } from "@/server/analysis/prompts";
import { db, schema } from "@/server/db";
import { AppError, PermanentError, notFound, publicMessage } from "@/server/errors";
import { log } from "@/server/log";
import { optimizerContext, optimizerSystem } from "@/server/optimizer/prompts";
import { enqueue } from "@/server/queue";
import { QUEUES } from "@/server/queue/jobs";
import { storage } from "@/server/storage";
import { getOwnedAnalysis } from "./analyses";
import { consumeCredits, refundCredits, requireFeature } from "./usage";

const { optimizations } = schema;

export const optimizationSchema = z.object({
  tool: z.enum(OPTIMIZER_TOOL_KEYS as [OptimizerTool, ...OptimizerTool[]]),
  instructions: z.string().trim().max(500, "El pedido puede tener hasta 500 caracteres.").default(""),
});

export async function createOptimization(userId: string, analysisId: string, input: z.infer<typeof optimizationSchema>) {
  await requireFeature(userId, "optimizer", "El optimizador");
  const analysis = await getOwnedAnalysis(userId, analysisId);
  if (analysis.status !== "completed") throw new AppError("analysis_incomplete", "El optimizador trabaja sobre un análisis completo. Este todavía no lo está.", 409);
  requireAI();
  const id = await db().transaction(async (tx) => {
    const [row] = await tx.insert(optimizations).values({ userId, analysisId, ...input }).returning({ id: optimizations.id });
    await consumeCredits(tx, userId, "optimization", row.id);
    return row.id;
  });
  try {
    await enqueue(QUEUES.optimization, { optimizationId: id });
  } catch (error) {
    await fail(id, "No pudimos iniciar la herramienta. Probá de nuevo.");
    throw error;
  }
  return id;
}

export async function getOptimization(userId: string, id: string) {
  const row = await db().query.optimizations.findFirst({ where: and(eq(optimizations.id, id), eq(optimizations.userId, userId)) });
  if (!row) throw notFound("La optimización");
  return row;
}

export async function listOptimizations(userId: string, analysisId: string) {
  return db().query.optimizations.findMany({
    where: and(eq(optimizations.analysisId, analysisId), eq(optimizations.userId, userId)),
    orderBy: desc(optimizations.createdAt),
    limit: 60,
  });
}

async function fail(id: string, message: string) {
  await db().update(optimizations).set({ status: "failed", errorMessage: message, completedAt: new Date() }).where(eq(optimizations.id, id));
  await refundCredits(id);
}

export async function runOptimization(id: string, opts: { signal?: AbortSignal; lastAttempt?: boolean } = {}) {
  const row = await db().query.optimizations.findFirst({ where: eq(optimizations.id, id) });
  if (!row || row.status === "completed" || row.status === "failed") return;
  await db().update(optimizations).set({ status: "processing" }).where(eq(optimizations.id, id));
  try {
    const { output, model } = await generate(row, opts.signal);
    await db().update(optimizations).set({ status: "completed", output, aiModel: model, completedAt: new Date(), errorMessage: null }).where(eq(optimizations.id, id));
  } catch (error) {
    if (!(error instanceof PermanentError) && !opts.lastAttempt) throw error;
    log("error", "optimization.failed", { optimizationId: id, tool: row.tool, error });
    await fail(id, publicMessage(error).message);
  }
}

async function generate(row: typeof optimizations.$inferSelect, signal?: AbortSignal) {
  const analysis = await db().query.analyses.findFirst({
    where: eq(schema.analyses.id, row.analysisId),
    with: { categories: true, segments: { orderBy: (s, { asc }) => asc(s.idx) } },
  });
  if (!analysis?.result || !analysis.transcript) throw new PermanentError("analysis_incomplete", "El análisis de base ya no está disponible.");
  const creator = await db().query.creatorProfiles.findFirst({ where: eq(schema.creatorProfiles.userId, row.userId) });

  const diagnosis = [
    analysis.result.summary,
    ...analysis.categories.filter((c) => c.score !== null).map((c) => `${SCORE_CATEGORIES[c.key].label}: ${c.score}/100. ${c.summary}`),
    ...analysis.result.priorities.map((p) => `Prioridad: ${p.title}. ${p.detail}`),
    analysis.profile?.onScreenText.length ? `Textos en pantalla: ${analysis.profile.onScreenText.map((t) => `[${t.time}s] ${t.text}`).join(" | ")}` : "",
  ].filter(Boolean).join("\n");
  const timeline = analysis.segments.map((s) => `${s.idx}: ${s.startSec}–${s.endSec} s · ${s.verdict ? SEGMENT_VERDICTS[s.verdict].label : "sin evaluar"} · ${s.observation}${s.speech ? ` · Se dice: "${s.speech}"` : ""}`).join("\n");

  const parts: AIPart[] = [{
    type: "text",
    text: [
      describeBrief(analysis),
      describeTranscript(analysis.transcript),
      creator ? describeCreator(creator) : "",
      optimizerContext({ platform: analysis.platform, goal: analysis.goal, diagnosis, timeline, instructions: row.instructions }),
    ].filter(Boolean).join("\n\n"),
  }];
  const withFrames = row.tool === "cover" || row.tool === "hooks" || row.tool === "subtitles";
  const frames = withFrames ? analysis.segments.filter((s) => s.frameKey).slice(0, 16) : [];
  if (frames.length) parts.push(...await frameParts(frames.map((s, i) => ({ ref: `F${i + 1}`, time: s.frameSec, key: s.frameKey! }))));
  parts.push({ type: "text", text: "Resolvé la tarea." });

  const res = await requireAI().generateObject({
    name: `optimizer_${row.tool}`, system: optimizerSystem(row.tool, analysis.market), parts, schema: optimizerSchemas[row.tool], effort: "medium", maxTokens: 16_000, signal,
  });
  const output = anchor(row.tool, res.data as OptimizerRaw[OptimizerTool], {
    segments: analysis.segments.length,
    durationSec: analysis.technical?.probe.durationSec ?? 0,
    frames: frames.map((s, i) => ({ ref: `F${i + 1}`, segment: s.idx, time: s.frameSec })),
    platforms: expandPlatform(analysis.platform),
  });
  return { output, model: res.model };
}

async function frameParts(frames: { ref: string; time: number; key: string }[]): Promise<AIPart[]> {
  const dir = await fs.mkdtemp(path.join(os.tmpdir(), "viral-opt-"));
  try {
    const loaded = await Promise.all(frames.map(async (f) => {
      const file = path.join(dir, `${f.ref}.jpg`);
      await storage().downloadTo(f.key, file);
      return { ...f, data: await fs.readFile(file) };
    }));
    return loaded.flatMap((f): AIPart[] => [{ type: "text", text: `${f.ref} · segundo ${f.time.toFixed(1)}` }, { type: "image", mime: "image/jpeg", data: f.data }]);
  } finally {
    await fs.rm(dir, { recursive: true, force: true });
  }
}

export interface AnchorContext {
  segments: number;
  durationSec: number;
  frames: { ref: string; segment: number; time: number }[];
  platforms: string[];
}

/** Descarta lo que no existe en el video: intervalos, segundos o fotogramas inventados. */
export function anchor(tool: OptimizerTool, raw: OptimizerRaw[OptimizerTool], ctx: AnchorContext): OptimizerOutput[OptimizerTool] {
  const valid = (n: number) => n >= 0 && n < ctx.segments;
  switch (tool) {
    case "structure": {
      const o = raw as OptimizerRaw["structure"];
      const remove = o.remove.filter((x) => valid(x.segment));
      const removed = new Set(remove.map((x) => x.segment));
      return {
        ...o,
        remove,
        order: o.order.filter((x) => valid(x.segment) && !removed.has(x.segment)),
        shorten: o.shorten.filter((x) => valid(x.segment) && !removed.has(x.segment) && x.toSeconds > 0),
        highlight: o.highlight.filter((x) => valid(x.segment)),
      };
    }
    case "subtitles": {
      const o = raw as OptimizerRaw["subtitles"];
      return {
        ...o,
        colors: o.colors.filter((c) => /^#[0-9a-f]{6}$/i.test(c.hex)),
        fixes: o.fixes.map((f) => ({ ...f, time: f.time !== null && f.time >= 0 && f.time <= ctx.durationSec ? f.time : null })),
      };
    }
    case "captions": {
      const o = raw as OptimizerRaw["captions"];
      return { captions: o.captions.filter((c) => ctx.platforms.includes(c.platform)) };
    }
    case "seo": {
      const o = raw as OptimizerRaw["seo"];
      const tags = o.hashtags.map((h) => ({ ...h, tag: `#${h.tag.replace(/^#+/, "").replace(/\s+/g, "")}` })).filter((h) => h.tag.length > 1);
      return { ...o, hashtags: tags };
    }
    case "cover": {
      const { bestFrame, alternatives, ...rest } = raw as OptimizerRaw["cover"];
      const find = (ref: string) => ctx.frames.find((f) => f.ref === ref.trim().toUpperCase());
      const best = find(bestFrame);
      if (!best) throw new AppError("ai_schema", "La IA eligió un fotograma que no existe. Reintentamos.", 502);
      return {
        ...rest,
        best: { segment: best.segment, time: best.time },
        alternatives: alternatives.flatMap((a) => {
          const f = find(a.frame);
          return f ? [{ segment: f.segment, time: f.time, idea: a.idea }] : [];
        }),
      };
    }
    default:
      return raw as OptimizerOutput[OptimizerTool];
  }
}
