import { and, desc, eq, inArray, or } from "drizzle-orm";
import { EVALUATED_CATEGORIES, GOALS, SCORE_CATEGORIES, type Goal } from "@/lib/domain";
import type { ComparisonResult, TechnicalReport } from "@/lib/types";
import { number } from "@/lib/utils";
import { db, schema } from "@/server/db";
import { AppError, notFound } from "@/server/errors";
import { consumeCredits, refundCredits, requireFeature } from "./usage";
import { notify } from "./notifications";

const { analyses, comparisons } = schema;

export interface ComparableAnalysis {
  title: string;
  score: number;
  low: number;
  high: number;
  technical: TechnicalReport;
  categories: { key: string; score: number | null; weight: number; summary: string }[];
}

const DONE = ["completed", "failed", "technical_only"];

/** Compara dos versiones ya analizadas. Es determinístico: usa sus puntajes, pesos y mediciones. */
export function compareAnalyses(a: ComparableAnalysis, b: ComparableAnalysis, goal: Goal): ComparisonResult {
  const rows: ComparisonResult["rows"] = [];
  const catA = new Map(a.categories.map((c) => [c.key, c]));
  const catB = new Map(b.categories.map((c) => [c.key, c]));
  const contributions: { label: string; delta: number; gap: number; winner: "a" | "b"; summary: string }[] = [];

  rows.push({ key: "score", label: "Score general", a: String(a.score), b: String(b.score), better: a.score === b.score ? "tie" : a.score > b.score ? "a" : "b", note: `Rangos: ${a.low}–${a.high} y ${b.low}–${b.high}.` });
  for (const key of EVALUATED_CATEGORIES) {
    const [ca, cb] = [catA.get(key), catB.get(key)];
    const [sa, sb] = [ca?.score ?? null, cb?.score ?? null];
    const comparable = sa !== null && sb !== null;
    const gap = comparable ? sa - sb : 0;
    const better = !comparable ? "na" : Math.abs(gap) < 5 ? "tie" : gap > 0 ? "a" : "b";
    const leader = gap >= 0 ? ca : cb;
    rows.push({ key, label: SCORE_CATEGORIES[key].label, a: sa === null ? "No aplica" : String(sa), b: sb === null ? "No aplica" : String(sb), better, note: sa === null && sb === null ? "No corresponde a este contenido y no suma ni resta." : comparable && better !== "tie" ? leader?.summary ?? "" : "" });
    if (comparable && better !== "tie") {
      const weight = ((ca?.weight ?? 0) + (cb?.weight ?? 0)) / 2;
      contributions.push({ label: SCORE_CATEGORIES[key].label, gap: Math.abs(gap), delta: (Math.abs(gap) * weight) / 100, winner: gap > 0 ? "a" : "b", summary: leader?.summary ?? "" });
    }
  }

  const facts: [string, string, (t: TechnicalReport) => string][] = [
    ["duration", "Duración", (t) => `${Math.round(t.probe.durationSec)} s`],
    ["first_cut", "Primer corte", (t) => (t.cuts.length ? `${number(t.cuts[0], 1)} s` : "Sin cortes")],
    ["pace", "Ritmo", (t) => `${number(t.cutsPerMinute, 1)} cortes/min`],
    ["loudness", "Volumen", (t) => (t.audio.integratedLufs === null ? "Sin audio" : `${number(t.audio.integratedLufs, 1)} LUFS`)],
    ["silence", "Silencios", (t) => `${Math.round(t.audio.silenceRatio * 100)}%`],
  ];
  for (const [key, label, read] of facts) {
    rows.push({ key, label, a: read(a.technical), b: read(b.technical), better: "na", note: "Medición del archivo. No define por sí sola cuál es mejor." });
  }

  const scoreGap = Math.abs(a.score - b.score);
  // Si los rangos se pisan demasiado, la diferencia entra dentro del margen de error.
  const overlap = Math.min(a.high, b.high) - Math.max(a.low, b.low);
  const withinMargin = scoreGap < 3 || (overlap > 0 && scoreGap < overlap / 2);
  const winner: ComparisonResult["winner"] = withinMargin ? "tie" : a.score > b.score ? "a" : "b";
  const sorted = contributions.sort((x, y) => y.delta - x.delta);
  const name = (v: "a" | "b") => (v === "a" ? "A" : "B");
  const relevant = winner === "tie" ? sorted.slice(0, 4) : sorted.filter((c) => c.winner === winner).slice(0, 4);
  const against = winner === "tie" ? undefined : sorted.find((c) => c.winner !== winner);
  return {
    winner,
    scoreGap,
    withinMargin,
    rows,
    headline: winner === "tie"
      ? `Las dos versiones están parejas para ${GOALS[goal].toLowerCase()}.`
      : `La versión ${name(winner)} parece mejor construida para ${GOALS[goal].toLowerCase()}.`,
    reasons: [
      ...relevant.map((c) => `${c.label}: la versión ${name(c.winner)} saca ${c.gap} puntos de ventaja. ${c.summary}`.trim()),
      ...(against ? [`A favor de la versión ${name(against.winner)}: ${against.label.toLowerCase()}, con ${against.gap} puntos más. Vale la pena rescatarlo.`] : []),
      ...(winner === "tie" && !relevant.length ? ["No hay diferencias de más de cinco puntos en ninguna categoría."] : []),
    ],
  };
}

export async function createComparison(userId: string, input: { analysisAId: string; analysisBId: string }) {
  await requireFeature(userId, "comparison", "El comparador A/B");
  if (input.analysisAId === input.analysisBId) throw new AppError("same_analysis", "Elegí dos versiones distintas.");
  const found = await db().query.analyses.findMany({ where: and(eq(analyses.userId, userId), inArray(analyses.id, [input.analysisAId, input.analysisBId])) });
  const a = found.find((x) => x.id === input.analysisAId);
  const b = found.find((x) => x.id === input.analysisBId);
  if (!a || !b) throw notFound("Alguno de los análisis");
  if (a.goal !== b.goal || a.platform !== b.platform) {
    throw new AppError("different_setup", "Para que la comparación sea justa, las dos versiones tienen que analizarse con la misma plataforma y el mismo objetivo.");
  }
  const id = await db().transaction(async (tx) => {
    const [row] = await tx.insert(comparisons).values({ userId, analysisAId: a.id, analysisBId: b.id, goal: a.goal }).returning({ id: comparisons.id });
    await consumeCredits(tx, userId, "comparison", row.id);
    return row.id;
  });
  await resolveComparisonsFor(a.id);
  return id;
}

/** Se llama al terminar cada análisis: completa las comparaciones que lo estaban esperando. */
export async function resolveComparisonsFor(analysisId: string) {
  const waiting = await db().query.comparisons.findMany({
    where: and(eq(comparisons.status, "waiting"), or(eq(comparisons.analysisAId, analysisId), eq(comparisons.analysisBId, analysisId))),
  });
  for (const row of waiting) {
    const pair = await db().query.analyses.findMany({ where: inArray(analyses.id, [row.analysisAId, row.analysisBId]), with: { categories: true, video: true } });
    if (pair.length < 2 || pair.some((p) => !DONE.includes(p.status))) continue;
    if (pair.some((p) => p.status !== "completed" || p.score === null || !p.technical)) {
      await db().update(comparisons).set({ status: "failed", errorMessage: "Uno de los dos análisis no llegó a un resultado con puntaje." }).where(eq(comparisons.id, row.id));
      await refundCredits(row.id);
      continue;
    }
    const side = (id: string): ComparableAnalysis => {
      const p = pair.find((x) => x.id === id)!;
      return { title: p.video.title, score: p.score!, low: p.scoreLow!, high: p.scoreHigh!, technical: p.technical!, categories: p.categories };
    };
    const result = compareAnalyses(side(row.analysisAId), side(row.analysisBId), row.goal);
    await db().update(comparisons).set({ status: "completed", result }).where(eq(comparisons.id, row.id));
    await notify(row.userId, { kind: "comparison_done", title: "Tu comparación está lista", body: result.headline, href: `/compare/${row.id}`, dedupeKey: `comparison:${row.id}` });
  }
}

export async function getComparison(userId: string, id: string) {
  const row = await db().query.comparisons.findFirst({ where: and(eq(comparisons.id, id), eq(comparisons.userId, userId)) });
  if (!row) throw notFound("La comparación");
  return row;
}

export async function listComparisons(userId: string) {
  const side = { columns: { score: true }, with: { video: { columns: { title: true } } } } as const;
  return db().query.comparisons.findMany({ where: eq(comparisons.userId, userId), orderBy: desc(comparisons.createdAt), limit: 30, with: { analysisA: side, analysisB: side } });
}
