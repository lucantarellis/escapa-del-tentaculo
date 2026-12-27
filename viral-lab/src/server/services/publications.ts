import { and, desc, eq } from "drizzle-orm";
import { z } from "zod";
import { SCORE_CATEGORIES, SINGLE_PLATFORMS, type ScoreCategory, type SinglePlatform } from "@/lib/domain";
import { parseCsv, parseLooseNumber } from "@/lib/csv";
import { db, schema } from "@/server/db";
import { AppError, notFound } from "@/server/errors";
import { getOwnedAnalysis } from "./analyses";
import { interactionRate, refreshLearnings } from "./insights";

const { publications } = schema;

const metric = z.number().int("Usá números enteros.").min(0).max(2_000_000_000).nullable().default(null);
const percent = z.number().min(0, "El porcentaje va de 0 a 100.").max(100, "El porcentaje va de 0 a 100.").nullable().default(null);
export const publicationSchema = z.object({
  analysisId: z.uuid(),
  platform: z.enum(SINGLE_PLATFORMS as [SinglePlatform, ...SinglePlatform[]]),
  url: z.union([z.literal(""), z.url({ protocol: /^https?$/, error: "El enlace no es válido." })]).default("").transform((v) => v || null),
  publishedAt: z.coerce.date({ error: "La fecha de publicación no es válida." }).refine((d) => d.getTime() <= Date.now() + 86_400_000, "La fecha de publicación no puede ser futura."),
  views: metric, likes: metric, comments: metric, shares: metric, saves: metric, newFollowers: metric, clicks: metric,
  avgWatchSec: z.number().min(0).max(3600).nullable().default(null), completionRate: percent, retention3s: percent,
}).refine((v) => [v.views, v.likes, v.comments, v.shares, v.saves, v.avgWatchSec, v.completionRate, v.retention3s, v.newFollowers, v.clicks].some((x) => x !== null), { message: "Cargá al menos una métrica.", path: ["views"] });

export async function savePublication(userId: string, input: z.infer<typeof publicationSchema>, source: "manual" | "csv" = "manual") {
  const analysis = await getOwnedAnalysis(userId, input.analysisId);
  if (analysis.status !== "completed") throw new AppError("analysis_incomplete", "Los resultados se comparan contra un análisis completo.", 409);
  const { analysisId, platform, ...values } = input;
  const [row] = await db().insert(publications).values({ userId, analysisId, platform, source, ...values, measuredAt: new Date() })
    .onConflictDoUpdate({ target: [publications.analysisId, publications.platform], set: { ...values, source, measuredAt: new Date() } }).returning();
  await refreshLearnings(userId);
  return row;
}

export async function deletePublication(userId: string, id: string) {
  const [row] = await db().delete(publications).where(and(eq(publications.id, id), eq(publications.userId, userId))).returning({ id: publications.id });
  if (!row) throw notFound("El registro");
  await refreshLearnings(userId);
}

export const CSV_COLUMNS = ["titulo", "plataforma", "fecha", "visualizaciones", "likes", "comentarios", "compartidos", "guardados", "segundos_promedio", "finalizacion", "retencion_3s", "seguidores", "clics", "url"] as const;
const ALIASES: Record<string, SinglePlatform> = { tiktok: "tiktok", instagram: "instagram_reels", "instagram reels": "instagram_reels", reels: "instagram_reels", youtube: "youtube_shorts", "youtube shorts": "youtube_shorts", shorts: "youtube_shorts" };

/** Importa por título exacto del video. Cada fila se resuelve sola: una mala no frena a las demás. */
export async function importPublications(userId: string, csv: string): Promise<{ saved: number; errors: { line: number; message: string }[] }> {
  const rows = parseCsv(csv);
  if (!rows.length) throw new AppError("empty_csv", "El archivo no tiene filas.");
  if (rows.length > 500) throw new AppError("too_many_rows", "Importá hasta 500 filas por archivo.");
  for (const required of ["titulo", "plataforma", "fecha"]) if (!(required in rows[0].values)) throw new AppError("missing_column", `Falta la columna "${required}".`);
  const done = await db().query.analyses.findMany({
    where: and(eq(schema.analyses.userId, userId), eq(schema.analyses.status, "completed")), orderBy: desc(schema.analyses.createdAt), columns: { id: true }, with: { video: { columns: { title: true } } },
  });
  const byTitle = new Map<string, string>();
  for (const a of done) if (!byTitle.has(a.video.title.trim().toLowerCase())) byTitle.set(a.video.title.trim().toLowerCase(), a.id);

  const errors: { line: number; message: string }[] = [];
  let saved = 0;
  for (const { line, values: v } of rows) {
    try {
      const analysisId = byTitle.get((v.titulo ?? "").trim().toLowerCase());
      if (!analysisId) throw new AppError("no_match", `No hay un análisis completo con el título "${v.titulo}".`);
      const platform = ALIASES[(v.plataforma ?? "").trim().toLowerCase()];
      if (!platform) throw new AppError("bad_platform", `Plataforma desconocida: "${v.plataforma}".`);
      const num = (key: (typeof CSV_COLUMNS)[number]) => parseLooseNumber(v[key]);
      await savePublication(userId, publicationSchema.parse({
        analysisId, platform, url: v.url ?? "", publishedAt: v.fecha, views: num("visualizaciones"), likes: num("likes"), comments: num("comentarios"), shares: num("compartidos"),
        saves: num("guardados"), avgWatchSec: num("segundos_promedio"), completionRate: num("finalizacion"), retention3s: num("retencion_3s"), newFollowers: num("seguidores"), clicks: num("clics"),
      }), "csv");
      saved++;
    } catch (error) {
      errors.push({ line, message: error instanceof z.ZodError ? error.issues[0].message : error instanceof AppError ? error.message : "No se pudo guardar." });
    }
  }
  return { saved, errors };
}

/* ------------------------- Predicción contra resultado real ------------------------ */

const MIN_FOR_CATEGORIES = 4;

export async function analyticsData(userId: string) {
  const rows = await db().query.publications.findMany({
    where: eq(publications.userId, userId), orderBy: desc(publications.publishedAt),
    with: { analysis: { columns: { id: true, videoId: true, score: true, scoreLow: true, scoreHigh: true }, with: { categories: { columns: { key: true, score: true } }, video: { columns: { title: true, durationSec: true } } } } },
  });
  const items = rows.map(({ analysis, ...p }) => ({
    ...p, title: analysis.video.title, videoId: analysis.videoId, score: analysis.score, durationSec: analysis.video.durationSec,
    potential: analysis.categories.find((c) => c.key === "performance")?.score ?? null,
    rate: interactionRate(p),
    categories: analysis.categories,
  }));
  const rated = items.filter((i) => i.rate !== null);
  const typical = median(rated.map((i) => i.rate!));
  return {
    items: items.map(({ categories: _categories, ...i }) => ({ ...i, versusTypical: i.rate === null || typical === null || rated.length < 3 ? null : i.rate >= typical * 1.15 ? "above" as const : i.rate <= typical * 0.85 ? "below" as const : "similar" as const })),
    typicalRate: typical,
    categories: rated.length >= MIN_FOR_CATEGORIES ? categoryPerformance(rated) : [],
    needed: Math.max(0, MIN_FOR_CATEGORIES - rated.length),
  };
}
export type AnalyticsData = Awaited<ReturnType<typeof analyticsData>>;

export function median(values: number[]): number | null {
  if (!values.length) return null;
  const s = [...values].sort((a, b) => a - b);
  const mid = Math.floor(s.length / 2);
  return s.length % 2 ? s[mid] : (s[mid - 1] + s[mid]) / 2;
}

/**
 * Para cada categoría compara la interacción real de los videos con nota más alta contra los de nota más baja.
 * Es una asociación en datos propios, no una causa, y así se muestra.
 */
export function categoryPerformance(items: { rate: number | null; categories: { key: ScoreCategory; score: number | null }[] }[]) {
  const keys = [...new Set(items.flatMap((i) => i.categories.map((c) => c.key)))].filter((k) => k !== "performance");
  return keys.flatMap((key) => {
    const pairs = items.flatMap((i) => {
      const score = i.categories.find((c) => c.key === key)?.score;
      return score == null || i.rate === null ? [] : [{ score, rate: i.rate }];
    });
    if (pairs.length < MIN_FOR_CATEGORIES) return [];
    const pivot = median(pairs.map((p) => p.score))!;
    const high = pairs.filter((p) => p.score > pivot), low = pairs.filter((p) => p.score < pivot);
    if (high.length < 2 || low.length < 2) return [];
    const mean = (v: { rate: number }[]) => v.reduce((s, p) => s + p.rate, 0) / v.length;
    const [h, l] = [mean(high), mean(low)];
    return [{ key, label: SCORE_CATEGORIES[key].label, high: h, low: l, difference: h - l, sample: high.length + low.length }];
  }).sort((a, b) => b.difference - a.difference);
}
