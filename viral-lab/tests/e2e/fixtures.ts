/**
 * Historial y tendencias inventados, todos con la marca "[prueba]". Solo se cargan en la base de pruebas
 * para poder revisar las pantallas que necesitan semanas de datos.
 */
import fs from "node:fs/promises";
import os from "node:os";
import path from "node:path";
import { eq } from "drizzle-orm";
import { db, schema } from "@/server/db";
import { ingestTrends } from "@/server/intelligence/trends-sync";
import { runWeeklyReports } from "@/server/intelligence/weekly";
import { refreshLearnings } from "@/server/services/insights";
import { storage } from "@/server/storage";

const DAY = 86_400_000;
const ago = (days: number) => new Date(Date.now() - days * DAY);

export async function seedHistory(email: string) {
  const user = await db().query.user.findFirst({ where: eq(schema.user.email, email) });
  if (!user) throw new Error(`Falta la cuenta ${email}`);
  const base = await db().query.analyses.findFirst({ where: eq(schema.analyses.userId, user.id), with: { video: true, categories: true, segments: true }, orderBy: (a, { asc }) => asc(a.createdAt) });
  if (!base || base.status !== "completed") throw new Error("Hace falta un análisis completo como base.");
  const { video, categories, segments, ...analysis } = base;
  const plan: [string, number, "talking_head" | "dynamic_visual"][] = [["Rutina de mañana", 52, "talking_head"], ["Probé tres filtros", 58, "talking_head"], ["Lo que nadie te cuenta", 61, "talking_head"], ["Antes y después del living", 74, "dynamic_visual"], ["Receta en 20 segundos", 79, "dynamic_visual"], ["Cómo ordeno mi semana", 71, "dynamic_visual"], ["Un error que pagué caro", 83, "dynamic_visual"]];
  const local = path.join(os.tmpdir(), `viral-e2e-${video.id}`);
  await storage().downloadTo(video.storageKey, local);
  for (const [i, [title, score, hookType]] of plan.entries()) {
    const date = ago(48 - i * 7);
    const shift = score - (base.score ?? 60);
    const storageKey = video.storageKey.replace(/(\.\w+)$/, `-${i}$1`);
    await storage().putFile(storageKey, local, video.mime);
    const [v] = await db().insert(schema.videos).values({ ...video, id: undefined, title: `[prueba] ${title}`, storageKey, createdAt: date }).returning();
    const [a] = await db().insert(schema.analyses).values({ ...analysis, id: undefined, videoId: v.id, score, scoreLow: score - 6, scoreHigh: score + 6, createdAt: date, completedAt: date, profile: { ...analysis.profile!, hookType } }).returning();
    await db().insert(schema.analysisCategories).values(categories.map((c, n) => ({ ...c, id: undefined, analysisId: a.id, score: c.score === null ? null : Math.max(20, Math.min(95, Math.round((c.score + shift + ((n * 7 + i * 3) % 4) * 5 - 8) / 5) * 5)) })));
    await db().insert(schema.analysisSegments).values(segments.map((s) => ({ ...s, id: undefined, analysisId: a.id })));
    if (i > 0) await db().insert(schema.publications).values({ userId: user.id, analysisId: a.id, platform: "instagram_reels", publishedAt: new Date(date.getTime() + DAY), measuredAt: new Date(date.getTime() + 6 * DAY), views: 900 + score * score * 3, likes: score * 14, comments: score, shares: Math.round(score * 1.6), saves: score * 3, avgWatchSec: score / 6, completionRate: score * 0.55, retention3s: Math.min(95, score * 0.9) });
  }
  await fs.rm(local, { force: true });
  await refreshLearnings(user.id);
}

export async function seedTrends() {
  const common = { platform: "instagram_reels", language: "es", origin: "manual", sourceName: "[prueba] Planilla interna", sourceUrl: "https://example.com/planilla", reliability: "observation" } as const;
  const series: { name: string; description: string; category: "viral_audio" | "visual_hook" | "editing_style" | "storytelling_format"; niches: ("educational" | "lifestyle" | "vlog")[]; country: string; values: number[]; recommendation?: string }[] = [
    { name: "[prueba] Antes y después en un corte", description: "El resultado aparece en el primer segundo y después se explica el proceso.", category: "visual_hook", niches: ["educational", "lifestyle"], country: "AR", values: [40, 55, 78, 110, 160], recommendation: "Mostrá el resultado y volvé al principio con un corte seco." },
    { name: "[prueba] Audio de piano lento", description: "Base de piano que se usa en videos de rutina.", category: "viral_audio", niches: ["vlog", "lifestyle"], country: "AR", values: [5200, 5260, 5290, 5300, 5310] },
    { name: "[prueba] Texto escrito a mano", description: "Anotaciones con trazo irregular sobre la imagen.", category: "editing_style", niches: ["educational"], country: "US", values: [300, 420, 600, 850, 1200] },
    { name: "[prueba] Diario en tres escenas", description: "Mañana, conflicto y cierre en menos de 30 segundos.", category: "storytelling_format", niches: ["lifestyle", "vlog"], country: "GLOBAL", values: [90] },
  ];
  for (const s of series) {
    for (const [i, value] of s.values.entries()) {
      const { values: _values, ...fields } = s;
      await ingestTrends([{ ...common, ...fields, examples: [{ title: "[prueba] Ejemplo público", url: "https://example.com/ejemplo" }], observation: { metric: "mentions", value } }], new Date(ago(s.values.length - 1 - i).getTime() - 3_600_000));
    }
  }
  const source = await db().query.sources.findFirst({ where: eq(schema.sources.platform, "instagram_reels") });
  const signal = await db().query.platformSignals.findFirst({ where: eq(schema.platformSignals.platform, "instagram_reels") });
  await db().insert(schema.platformChanges).values({
    sourceId: source!.id, sourceName: source!.name, sourceUrl: source!.url, platform: "instagram_reels", dedupeKey: "e2e-change", title: "[prueba] Cambió la guía de duración", summary: "El documento ahora menciona un límite distinto para los reels recomendados.",
    excerpt: "[prueba] Texto anterior y texto nuevo del documento.", importance: "high", reliability: "official", detectedAt: ago(1), publishedAt: ago(2),
    proposal: { generatedBy: "stub", adaptation: "Revisar el chequeo de duración máxima.", obsoleteSignalIds: [signal!.id], newSignals: [{ platform: "instagram_reels", kind: "eligibility", title: "[prueba] Nuevo límite", description: "Los reels recomendados pueden durar más.", weightNote: "La plataforma no publica su peso." }] },
  });
  await runWeeklyReports();
}
