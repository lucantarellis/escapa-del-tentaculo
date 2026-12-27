import { and, desc, eq } from "drizzle-orm";
import { EVALUATED_CATEGORIES, SCORE_CATEGORIES, type EvaluatedCategory } from "@/lib/domain";
import type { ContentProfile, CreatorLearnings, Insight } from "@/lib/types";
import { db, schema } from "@/server/db";

export interface InsightRow {
  score: number;
  createdAt: Date;
  hookType: ContentProfile["hookType"] | null;
  durationSec: number | null;
  cutsPerMinute: number | null;
  hasCta: boolean | null;
  categories: Partial<Record<EvaluatedCategory, number>>;
  /** Interacciones por cada 100 visualizaciones, si se cargaron resultados reales. */
  interactionRate: number | null;
}

const MIN_GROUP = 3;
const MIN_GAP = 6;

const HOOK_TEXT: Record<ContentProfile["hookType"], string> = {
  talking_head: "abren hablando a cámara", dynamic_visual: "abren con una imagen en movimiento", static_visual: "abren con un plano quieto",
  text_led: "abren con un texto en pantalla", question: "abren con una pregunta", product: "abren mostrando un producto", other: "abren de otra forma",
};

const avg = (v: number[]) => v.reduce((a, b) => a + b, 0) / v.length;
const fmt = (v: number) => v.toLocaleString("es-AR", { maximumFractionDigits: 1 });

/**
 * Observaciones calculadas comparando grupos de videos propios. Exigen un mínimo de casos
 * de cada lado; si no se llega, no aparece nada. No interviene ningún modelo de lenguaje.
 */
export function buildInsights(rows: InsightRow[]): Insight[] {
  const out: Insight[] = [];
  const compare = (id: string, a: InsightRow[], b: InsightRow[], describe: (better: "a" | "b") => { better: string; worse: string }) => {
    const real = [a, b].map((g) => g.flatMap((r) => (r.interactionRate === null ? [] : [r.interactionRate])));
    if (real.every((g) => g.length >= MIN_GROUP)) {
      const [ra, rb] = real.map(avg);
      const ratio = Math.max(ra, rb) / Math.max(0.01, Math.min(ra, rb));
      if (ratio >= 1.2) {
        const d = describe(ra > rb ? "a" : "b");
        out.push({
          id: `${id}-real`, kind: "real_results", sampleSize: real[0].length + real[1].length,
          text: `Tus videos que ${d.better} lograron más interacción que los que ${d.worse}.`,
          basis: `${fmt(Math.max(ra, rb))} contra ${fmt(Math.min(ra, rb))} interacciones cada 100 visualizaciones, en ${real[0].length + real[1].length} publicaciones con resultados cargados.`,
        });
        return;
      }
    }
    if (a.length < MIN_GROUP || b.length < MIN_GROUP) return;
    const [sa, sb] = [avg(a.map((r) => r.score)), avg(b.map((r) => r.score))];
    if (Math.abs(sa - sb) < MIN_GAP) return;
    const d = describe(sa > sb ? "a" : "b");
    out.push({
      id, kind: "score", sampleSize: a.length + b.length,
      text: `Tus videos que ${d.better} puntúan más alto que los que ${d.worse}.`,
      basis: `${Math.round(Math.max(sa, sb))} contra ${Math.round(Math.min(sa, sb))} puntos de promedio, en ${a.length + b.length} análisis.`,
    });
  };

  const hookGroups = Map.groupBy(rows.filter((r) => r.hookType), (r) => r.hookType!);
  const ranked = [...hookGroups].filter(([, g]) => g.length >= MIN_GROUP).sort((a, b) => avg(b[1].map((r) => r.score)) - avg(a[1].map((r) => r.score)));
  if (ranked.length >= 2) {
    const [best, worst] = [ranked[0], ranked[ranked.length - 1]];
    compare("hook", best[1], worst[1], (w) => (w === "a" ? { better: HOOK_TEXT[best[0]], worse: HOOK_TEXT[worst[0]] } : { better: HOOK_TEXT[worst[0]], worse: HOOK_TEXT[best[0]] }));
  }

  const timed = rows.filter((r) => r.durationSec !== null);
  compare("duration", timed.filter((r) => r.durationSec! < 30), timed.filter((r) => r.durationSec! >= 30), (w) =>
    w === "a" ? { better: "duran menos de 30 segundos", worse: "duran más" } : { better: "duran 30 segundos o más", worse: "son más cortos" });

  const paced = rows.filter((r) => r.cutsPerMinute !== null);
  if (paced.length >= MIN_GROUP * 2) {
    const sorted = [...paced].sort((a, b) => a.cutsPerMinute! - b.cutsPerMinute!);
    const pivot = sorted[Math.floor(sorted.length / 2)].cutsPerMinute!;
    compare("pace", paced.filter((r) => r.cutsPerMinute! >= pivot), paced.filter((r) => r.cutsPerMinute! < pivot), (w) =>
      w === "a" ? { better: `tienen ${fmt(pivot)} cortes por minuto o más`, worse: "tienen un ritmo más lento" } : { better: `tienen menos de ${fmt(pivot)} cortes por minuto`, worse: "tienen más cortes" });
  }

  const cta = rows.filter((r) => r.hasCta !== null);
  compare("cta", cta.filter((r) => r.hasCta), cta.filter((r) => !r.hasCta), (w) =>
    w === "a" ? { better: "incluyen un llamado a la acción", worse: "no lo incluyen" } : { better: "no incluyen un llamado a la acción", worse: "sí lo incluyen" });

  const chrono = [...rows].sort((a, b) => a.createdAt.getTime() - b.createdAt.getTime());
  if (chrono.length >= MIN_GROUP * 2) {
    const last = avg(chrono.slice(-MIN_GROUP).map((r) => r.score));
    const before = avg(chrono.slice(-MIN_GROUP * 2, -MIN_GROUP).map((r) => r.score));
    if (Math.abs(last - before) >= MIN_GAP - 1) {
      out.push({
        id: "progress", kind: "score", sampleSize: MIN_GROUP * 2,
        text: last > before ? "Tus últimos tres videos mejoraron respecto de los tres anteriores." : "Tus últimos tres videos puntuaron por debajo de los tres anteriores.",
        basis: `${Math.round(last)} contra ${Math.round(before)} puntos de promedio.`,
      });
    }
  }
  return out;
}

export function categoryAverages(rows: InsightRow[]) {
  return EVALUATED_CATEGORIES.flatMap((key) => {
    const values = rows.flatMap((r) => r.categories[key] ?? []);
    return values.length ? [{ key, label: SCORE_CATEGORIES[key].label, average: Math.round(avg(values)), count: values.length }] : [];
  }).sort((a, b) => b.average - a.average);
}

export async function insightRows(userId: string): Promise<InsightRow[]> {
  const rows = await db().query.analyses.findMany({
    where: and(eq(schema.analyses.userId, userId), eq(schema.analyses.status, "completed")),
    orderBy: desc(schema.analyses.createdAt),
    limit: 200,
    columns: { videoId: true, score: true, createdAt: true, profile: true, technical: true },
    with: { categories: { columns: { key: true, score: true } }, publications: true },
  });
  // Volver a analizar el mismo video no lo cuenta dos veces: vale el análisis más nuevo.
  const seen = new Set<string>();
  return rows.flatMap((r) => {
    if (r.score === null || seen.has(r.videoId)) return [];
    seen.add(r.videoId);
    const rates = r.publications.flatMap((p) => interactionRate(p) ?? []);
    return [{
      score: r.score,
      createdAt: r.createdAt,
      hookType: r.profile?.hookType ?? null,
      durationSec: r.technical?.probe.durationSec ?? null,
      cutsPerMinute: r.technical?.cutsPerMinute ?? null,
      hasCta: r.profile?.hasCta ?? null,
      categories: Object.fromEntries(r.categories.flatMap((c) => (c.score === null || c.key === "performance" ? [] : [[c.key, c.score]]))),
      interactionRate: rates.length ? avg(rates) : null,
    }];
  });
}

export function interactionRate(p: { views: number | null; likes: number | null; comments: number | null; shares: number | null; saves: number | null }): number | null {
  if (!p.views || p.views < 100) return null;
  const parts = [p.likes, p.comments, p.shares, p.saves].filter((v): v is number => v !== null);
  return parts.length ? (parts.reduce((a, b) => a + b, 0) / p.views) * 100 : null;
}

export async function refreshLearnings(userId: string): Promise<CreatorLearnings> {
  const rows = await insightRows(userId);
  const averages = categoryAverages(rows).filter((c) => c.count >= 2);
  const learnings: CreatorLearnings = {
    analyses: rows.length,
    strongest: averages.slice(0, 3),
    weakest: averages.slice(-3).reverse().filter((w) => !averages.slice(0, 3).some((s) => s.key === w.key)),
    patterns: buildInsights(rows),
  };
  await db().insert(schema.creatorProfiles).values({ userId, learnings, learningsUpdatedAt: new Date() })
    .onConflictDoUpdate({ target: schema.creatorProfiles.userId, set: { learnings, learningsUpdatedAt: new Date() } });
  return learnings;
}
