import fs from "node:fs/promises";
import os from "node:os";
import path from "node:path";
import { and, eq } from "drizzle-orm";
import { ANALYSIS_STAGES, EVALUATED_CATEGORIES, expandPlatform, type AnalysisStage } from "@/lib/domain";
import type { AnalysisResult, ContentProfile, StageState, TechnicalReport, Transcript, TrendMatch } from "@/lib/types";
import { aiProvider } from "@/server/ai";
import { transcribe, transcriptionProvider } from "@/server/ai/transcription";
import type { AIProvider } from "@/server/ai/types";
import { db, schema } from "@/server/db";
import { PermanentError, publicMessage } from "@/server/errors";
import { log } from "@/server/log";
import { consultKnowledge, type Knowledge } from "@/server/intelligence/knowledge";
import { rankTrends } from "@/server/intelligence/matching";
import { runEligibility } from "@/server/scoring/eligibility";
import { computeScore, dimensionScore, performanceLabel } from "@/server/scoring/engine";
import { measuredCriteria } from "@/server/scoring/measured";
import { resolveComparisonsFor } from "@/server/services/comparisons";
import { refreshLearnings } from "@/server/services/insights";
import { notify } from "@/server/services/notifications";
import { refundCredits } from "@/server/services/usage";
import { rejectVideo } from "@/server/services/videos";
import { storage, storageKeys } from "@/server/storage";
import { extractAudio, extractFrames, type ExtractedFrame } from "@/server/video/frames";
import { measureVideo } from "@/server/video/measure";
import { buildSegments, type VideoSegment } from "@/server/video/segments";
import { probeVideo } from "@/server/video/validate";
import {
  evaluationParts, evaluationSystem, signalKindLabel, trendFitPrompt, trendFitSystem, understandParts, understandSystem,
  type AnalysisBrief, type CreatorContext, type FrameInput,
} from "./prompts";
import { sanitizeEvaluation, type CleanEvaluation } from "./sanitize";
import { evaluationSchema, trendFitSchema, understandSchema } from "./schemas";

const { analyses, analysisCategories, analysisSegments, videos } = schema;

const HOOK_TIMES = [0, 0.5, 1, 2, 3];
const MAX_FRAMES = 32;

type Row = NonNullable<Awaited<ReturnType<typeof load>>>;

function load(id: string) {
  return db().query.analyses.findFirst({ where: eq(analyses.id, id), with: { video: true } });
}

/**
 * Corre un análisis completo. Es reentrante: si un reintento encuentra la medición o la transcripción
 * ya guardadas, no las repite. Los errores permanentes cierran el análisis; el resto vuelve a la cola.
 */
export async function runAnalysis(analysisId: string, opts: { signal?: AbortSignal; lastAttempt?: boolean } = {}) {
  const row = await load(analysisId);
  // El usuario pudo borrar el video, o el trabajo pudo completarse en un intento anterior.
  if (!row || (row.status !== "queued" && row.status !== "processing")) return;

  const dir = await fs.mkdtemp(path.join(os.tmpdir(), "viral-lab-"));
  const stages = new StageTracker(row);
  try {
    await stages.start();
    await execute(row, dir, stages, opts.signal);
  } catch (error) {
    const permanent = error instanceof PermanentError || opts.lastAttempt;
    await stages.fail(error);
    if (!permanent) {
      await db().update(analyses).set({ status: "queued" }).where(eq(analyses.id, row.id));
      throw error;
    }
    await closeAsFailed(row, error);
  } finally {
    await fs.rm(dir, { recursive: true, force: true });
  }
}

async function execute(row: Row, dir: string, stages: StageTracker, signal?: AbortSignal) {
  const { video } = row;
  const file = path.join(dir, `source${path.extname(video.storageKey)}`);

  const probe = await stages.run("validate", async () => {
    await storage().downloadTo(video.storageKey, file);
    const info = await probeVideo(file, signal);
    await db().update(videos).set({
      durationSec: info.durationSec, width: info.width, height: info.height, fps: info.fps, hasAudio: info.audioCodec !== null,
    }).where(eq(videos.id, video.id));
    return info;
  });

  const technical = await stages.run("measure", async () => {
    if (row.technical) return row.technical;
    const report = await measureVideo(file, probe, signal);
    await save(row.id, { technical: report });
    return report;
  });

  const transcript = await stages.run("transcribe", async () => {
    if (row.transcript && row.transcript.status !== "failed") return row.transcript;
    const result = await transcribeVideo(file, dir, technical, signal);
    await save(row.id, { transcript: result });
    if (result.status === "skipped" || result.status === "failed") stages.skip(result.note);
    return result;
  });

  const { segments, frames } = await stages.run("frames", () => prepareTimeline(row, file, dir, technical, transcript, signal));

  const ai = aiProvider();
  const brief: AnalysisBrief = { platform: row.platform, goal: row.goal, category: row.category, audience: row.audience, intent: row.intent, market: row.market };
  if (!ai) {
    await finishTechnicalOnly(row, stages, technical, transcript, segments);
    return;
  }

  const profile = await stages.run("understand", async (): Promise<ContentProfile> => {
    if (row.profile) return row.profile;
    const res = await ai.generateObject({
      name: "content_profile", system: understandSystem(row.market), schema: understandSchema,
      parts: understandParts(brief, technical, transcript, frames), effort: "low", maxTokens: 12_000, signal,
    });
    const data = { ...res.data, niches: res.data.niches.slice(0, 3), onScreenText: res.data.onScreenText.filter((t) => t.time >= 0 && t.time <= probe.durationSec) };
    await save(row.id, { profile: data, aiProvider: ai.id, aiModel: res.model });
    return data;
  });

  const creator = await creatorContext(row.userId);
  const { knowledge, eligibility, candidates } = await stages.run("intelligence", async () => {
    const known = await consultKnowledge(row.platform, row.market);
    const platforms = expandPlatform(row.platform);
    return {
      knowledge: known,
      eligibility: runEligibility(known.signals, platforms, technical, profile),
      candidates: rankTrends(known.trends, {
        profile, category: row.category, platforms, market: row.market, goal: row.goal, creatorCategories: creator?.categories ?? [],
      }),
    };
  });

  const { clean, trendMatches, model, trendNote } = await stages.run("evaluate", async () => {
    const refs = knowledge.signals.map((s, i) => ({ ref: `S${i + 1}`, signal: s }));
    const [evaluation, fit] = await Promise.all([
      ai.generateObject({
        name: "video_evaluation", system: evaluationSystem(row.market), schema: evaluationSchema, effort: "high", maxTokens: 48_000, signal,
        parts: evaluationParts({
          brief, profile, technical, transcript, segments, frames, creator: creator?.context ?? null,
          signals: refs.map(({ ref, signal: s }) => ({
            ref, platform: s.platform, kind: signalKindLabel(s.kind), title: s.title, description: s.description, weightNote: s.weightNote, reliability: s.verification === "search_extract" ? `${s.reliability}, sin confirmar en el documento` : s.reliability,
          })),
        }),
      }),
      fitTrends(ai, brief, profile, creator?.context ?? null, candidates, knowledge, signal),
    ]);
    return {
      clean: sanitizeEvaluation(evaluation.data, { durationSec: probe.durationSec, segments: segments.length, signalRefs: new Map(refs.map((r) => [r.ref, r.signal.id])) }),
      trendMatches: fit.matches,
      trendNote: fit.note,
      model: evaluation.model,
    };
  });

  await stages.run("score", async () => {
    const outcome = computeScore({ evaluations: clean.categories, technical, weights: knowledge.weights, goal: row.goal, category: row.category, eligibility });
    const result = buildResult({ clean, outcome, eligibility, trendMatches, knowledge, transcript, trendNote, frames: frames.length });
    await db().transaction(async (tx) => {
      await tx.delete(analysisCategories).where(eq(analysisCategories.analysisId, row.id));
      await tx.insert(analysisCategories).values(outcome.categories.map((c) => ({ analysisId: row.id, ...c })));
      for (const [idx, verdict] of clean.timeline) {
        await tx.update(analysisSegments).set(verdict).where(segmentKey(row.id, idx));
      }
      await tx.update(analyses).set({
        status: "completed", stage: null, completedAt: new Date(), errorCode: null, errorMessage: null,
        score: outcome.score, scoreLow: outcome.low, scoreHigh: outcome.high, confidence: outcome.confidence,
        result, knowledge: knowledge.snapshot, scoringVersionId: knowledge.scoringVersionId, aiProvider: ai.id, aiModel: model,
      }).where(eq(analyses.id, row.id));
    });
  });

  await afterwards(row, "analysis_done", "Tu análisis está listo", `"${video.title}" ya tiene diagnóstico y línea de tiempo.`);
}

/* ---------------------------------- Etapas --------------------------------- */

async function transcribeVideo(file: string, dir: string, technical: TechnicalReport, signal?: AbortSignal): Promise<Transcript> {
  const empty = { provider: null, language: null, text: "", segments: [] };
  if (!technical.audio.present || technical.audio.integratedLufs === null) return { status: "no_audio", ...empty };
  if (!transcriptionProvider()) return { status: "skipped", ...empty, note: "Falta configurar un proveedor de transcripción." };
  const audio = path.join(dir, "voice.mp3");
  await extractAudio(file, audio, signal);
  return transcribe(audio, "es", signal);
}

async function prepareTimeline(row: Row, file: string, dir: string, technical: TechnicalReport, transcript: Transcript, signal?: AbortSignal) {
  const { video } = row;
  const duration = technical.probe.durationSec;
  const segments = buildSegments(technical, transcript.segments);
  const cover = await extractFrames(file, segments.map((s) => s.frameSec), dir, "seg", signal);
  const byTime = new Map(cover.map((f) => [f.time, f]));

  const keys = new Map<number, string>();
  await Promise.all(segments.map(async (s) => {
    const frame = byTime.get(s.frameSec);
    if (!frame) return;
    const key = storageKeys.frame(video.userId, video.id, row.id, s.idx);
    await storage().putFile(key, frame.file, "image/jpeg");
    keys.set(s.idx, key);
  }));
  if (!video.thumbnailKey && cover[0]) {
    const key = storageKeys.thumbnail(video.userId, video.id);
    await storage().putFile(key, cover[0].file, "image/jpeg");
    await db().update(videos).set({ thumbnailKey: key }).where(eq(videos.id, video.id));
  }

  await db().transaction(async (tx) => {
    await tx.delete(analysisSegments).where(eq(analysisSegments.analysisId, row.id));
    await tx.insert(analysisSegments).values(segments.map((s) => ({
      analysisId: row.id, idx: s.idx, startSec: s.start, endSec: s.end, boundary: s.boundary, frameSec: s.frameSec,
      frameKey: keys.get(s.idx) ?? null, speech: s.speech, measured: s.measured,
    })));
  });

  const extraTimes = pickExtraTimes(segments, duration, cover.length);
  const extra = await extractFrames(file, extraTimes, dir, "extra", signal);
  return { segments, frames: await toInputs([...cover, ...extra], segments) };
}

/** Los primeros tres segundos se miran con lupa; el resto del cupo va a los intervalos más largos. */
export function pickExtraTimes(segments: VideoSegment[], duration: number, used: number): number[] {
  const taken = segments.map((s) => s.frameSec);
  const free = (t: number) => t < duration - 0.05 && taken.every((x) => Math.abs(x - t) > 0.3);
  const out: number[] = [];
  const push = (t: number) => {
    const time = Math.round(t * 100) / 100;
    if (used + out.length < MAX_FRAMES && free(time)) {
      out.push(time);
      taken.push(time);
    }
  };
  HOOK_TIMES.forEach(push);
  push(duration - 0.4);
  for (const s of [...segments].sort((a, b) => b.end - b.start - (a.end - a.start))) {
    if (s.end - s.start < 2.5) break;
    push(s.start + (s.end - s.start) * 0.15);
    push(s.end - (s.end - s.start) * 0.15);
  }
  return out;
}

async function toInputs(frames: ExtractedFrame[], segments: VideoSegment[]): Promise<FrameInput[]> {
  const sorted = [...frames].sort((a, b) => a.time - b.time);
  return Promise.all(sorted.map(async (f, i) => ({
    ref: `F${i + 1}`,
    time: f.time,
    segment: segments.find((s) => f.time >= s.start && f.time < s.end)?.idx ?? null,
    data: await fs.readFile(f.file),
  })));
}

/** La IA solo puede bajar la compatibilidad calculada o explicar cómo aplicarla. Si falla, quedan las razones medidas. */
async function fitTrends(
  ai: AIProvider, brief: AnalysisBrief, profile: ContentProfile, creator: CreatorContext | null,
  candidates: TrendMatch[], knowledge: Knowledge, signal?: AbortSignal,
): Promise<{ matches: TrendMatch[]; note: string | null }> {
  if (!candidates.length) return { matches: [], note: null };
  const refs = candidates.map((match, i) => ({ ref: `T${i + 1}`, match: stripPoints(match), description: knowledge.trends.find((t) => t.id === match.trendId)?.description ?? "" }));
  try {
    const { data } = await ai.generateObject({
      name: "trend_fit", system: trendFitSystem(brief.market), schema: trendFitSchema, effort: "low", maxTokens: 8_000, signal,
      parts: [{ type: "text", text: trendFitPrompt(brief, profile, creator, refs) }],
    });
    const order = { low: 0, medium: 1, high: 2 };
    const byRef = new Map(data.matches.map((m) => [m.ref.trim().toUpperCase(), m]));
    return {
      note: null,
      matches: refs.flatMap(({ ref, match }) => {
        const verdict = byRef.get(ref);
        const fading = match.state === "saturated" || match.state === "declining";
        if (!verdict) return [match];
        // Las saturadas se conservan aunque no encajen: sirve saber qué evitar.
        if (!verdict.fits) return fading ? [{ ...match, compatibility: "low" as const }] : [];
        const compatibility = order[verdict.compatibility] < order[match.compatibility] ? verdict.compatibility : match.compatibility;
        return [{ ...match, compatibility, reasons: [verdict.reason.trim(), ...match.reasons].filter(Boolean), howToApply: verdict.howToApply.trim() || null }];
      }).sort((a, b) => order[b.compatibility] - order[a.compatibility]),
    };
  } catch (error) {
    if (signal?.aborted) throw error;
    log("warn", "analysis.trend_fit_failed", { error });
    return { matches: refs.map((r) => r.match), note: "La adaptación de tendencias al video no se pudo redactar. Quedan las razones de compatibilidad calculadas." };
  }
}

function stripPoints(match: TrendMatch & { points?: number }): TrendMatch {
  const { points: _points, ...rest } = match;
  return rest;
}

async function creatorContext(userId: string) {
  const p = await db().query.creatorProfiles.findFirst({ where: eq(schema.creatorProfiles.userId, userId) });
  if (!p) return null;
  const context: CreatorContext = {
    niche: p.niche, audience: p.audience, visualStyle: p.visualStyle, tone: p.tone, personality: p.personality,
    preferences: p.preferences, writingRules: p.writingRules, learnings: p.learnings,
  };
  return { context, categories: p.contentCategories };
}

/* --------------------------------- Resultado -------------------------------- */

export function buildResult(input: {
  clean: CleanEvaluation; outcome: ReturnType<typeof computeScore>; eligibility: AnalysisResult["eligibility"]; trendMatches: TrendMatch[];
  knowledge: Knowledge; transcript: Transcript; trendNote: string | null; frames: number;
}): AnalysisResult {
  const { clean, outcome, eligibility, trendMatches, knowledge, transcript } = input;
  const performance = outcome.categories.find((c) => c.key === "performance");
  const usable = trendMatches.filter((t) => t.state !== "saturated" && t.state !== "declining");
  return {
    summary: clean.summary,
    level: outcome.level,
    hookSynergy: clean.hookSynergy,
    priorities: clean.priorities,
    performance: { label: performanceLabel(performance?.score ?? null), ...clean.performance },
    dimensions: {
      technical: dimensionScore(outcome.categories, "technical"),
      creative: dimensionScore(outcome.categories, "creative"),
      platform: countChecks(eligibility),
      trends: !knowledge.trends.length ? "no_data" : usable[0]?.compatibility ?? "none",
    },
    eligibility,
    trendMatches,
    limitations: [
      `La imagen se evaluó con ${input.frames} fotogramas, no cuadro por cuadro.`,
      ...transcriptLimitation(transcript),
      ...(knowledge.signals.length ? [] : ["No hay señales de plataforma cargadas: el análisis no cita reglas oficiales."]),
      ...(knowledge.trends.length ? [] : ["No hay tendencias vigentes cargadas para comparar con tu video."]),
      ...(input.trendNote ? [input.trendNote] : []),
    ],
  };
}

const countChecks = (checks: AnalysisResult["eligibility"]) => ({
  pass: checks.filter((c) => c.status === "pass").length,
  warn: checks.filter((c) => c.status === "warn").length,
  fail: checks.filter((c) => c.status === "fail").length,
  unknown: checks.filter((c) => c.status === "unknown").length,
});

function transcriptLimitation(t: Transcript): string[] {
  if (t.status === "skipped") return ["Hay audio, pero no se transcribió: falta configurar un proveedor de transcripción. Lo que se dice no fue evaluado."];
  if (t.status === "failed") return ["La transcripción falló. Lo que se dice no fue evaluado."];
  return [];
}

/** Sin proveedor de IA se entrega lo que sí se puede medir, sin puntaje general ni opiniones. */
async function finishTechnicalOnly(row: Row, stages: StageTracker, technical: TechnicalReport, transcript: Transcript, segments: VideoSegment[]) {
  const reason = "Requiere configurar el proveedor de IA.";
  for (const key of ["understand", "evaluate", "score"] as const) stages.mark(key, "skipped", reason);
  const knowledge = await consultKnowledge(row.platform, row.market);
  stages.mark("intelligence", "done");
  const eligibility = runEligibility(knowledge.signals, expandPlatform(row.platform), technical, null);
  const measured = measuredCriteria(technical);
  const result: AnalysisResult = {
    summary: `Medimos el archivo y armamos ${segments.length} intervalos con sus cortes y silencios reales. El diagnóstico creativo y el score necesitan un proveedor de IA conectado.`,
    level: "Solo medición técnica",
    hookSynergy: { rating: null, explanation: "" },
    priorities: [],
    performance: { label: performanceLabel(null), drivers: [], risks: [], statement: "" },
    dimensions: { technical: null, creative: null, platform: countChecks(eligibility), trends: "no_data" },
    eligibility,
    trendMatches: [],
    limitations: ["No hay un proveedor de IA configurado, así que no se evaluó el contenido ni se calculó un score.", ...transcriptLimitation(transcript)],
  };
  await db().transaction(async (tx) => {
    await tx.delete(analysisCategories).where(eq(analysisCategories.analysisId, row.id));
    await tx.insert(analysisCategories).values(EVALUATED_CATEGORIES.map((key) => ({
      analysisId: row.id, key, applicable: false, score: null, weight: 0, confidence: "low" as const, summary: "", notApplicableReason: reason, criteria: measured[key] ?? [],
    })));
    await tx.update(analyses).set({ status: "technical_only", stage: null, completedAt: new Date(), result, knowledge: knowledge.snapshot, stages: stages.list }).where(eq(analyses.id, row.id));
  });
  // Un diagnóstico incompleto no se cobra.
  await refundCredits(row.id);
  await afterwards(row, "analysis_done", "Medición técnica lista", `"${row.video.title}" quedó medido. Falta conectar la IA para el diagnóstico completo.`);
}

async function afterwards(row: Row, kind: "analysis_done", title: string, body: string) {
  // El resultado ya está guardado: nada de esto puede hacer fallar el análisis.
  const steps = await Promise.allSettled([
    notify(row.userId, { kind, title, body, href: `/videos/${row.videoId}`, dedupeKey: `analysis:${row.id}` }),
    refreshLearnings(row.userId),
    resolveComparisonsFor(row.id),
  ]);
  for (const s of steps) if (s.status === "rejected") log("error", "analysis.afterwards", { analysisId: row.id, error: s.reason });
}

async function closeAsFailed(row: Row, error: unknown) {
  const { code, message } = publicMessage(error);
  log("error", "analysis.failed", { analysisId: row.id, code, error });
  await save(row.id, { status: "failed", stage: null, errorCode: code, errorMessage: message, completedAt: new Date() });
  await refundCredits(row.id);
  if (["unreadable", "bad_container", "no_video", "too_long", "too_short", "too_big_frame"].includes(code)) await rejectVideo(row.video, message);
  await notify(row.userId, { kind: "analysis_failed", title: "No pudimos completar un análisis", body: `"${row.video.title}": ${message}`, href: `/videos/${row.videoId}`, dedupeKey: `analysis:${row.id}:failed:${row.attempts}` });
  await resolveComparisonsFor(row.id);
}

function save(id: string, values: Partial<typeof analyses.$inferInsert>) {
  return db().update(analyses).set(values).where(eq(analyses.id, id));
}

function segmentKey(analysisId: string, idx: number) {
  return and(eq(analysisSegments.analysisId, analysisId), eq(analysisSegments.idx, idx));
}

/** Avance persistente: si el navegador se cierra o el worker se reinicia, la pantalla retoma desde acá. */
class StageTracker {
  list: StageState[];
  private current: AnalysisStage | null = null;
  private skipped: string | null = null;

  constructor(private readonly row: Row) {
    this.list = ANALYSIS_STAGES.map(({ key }) => ({ key, status: "pending" }));
  }

  async start() {
    this.row.attempts += 1;
    await save(this.row.id, { status: "processing", stages: this.list, attempts: this.row.attempts, startedAt: this.row.startedAt ?? new Date(), errorCode: null, errorMessage: null });
  }

  async run<T>(key: AnalysisStage, work: () => Promise<T>): Promise<T> {
    this.current = key;
    this.skipped = null;
    this.mark(key, "running");
    await save(this.row.id, { stage: key, stages: this.list });
    const value = await work();
    this.mark(key, this.skipped === null ? "done" : "skipped", this.skipped ?? undefined);
    await save(this.row.id, { stages: this.list });
    return value;
  }

  skip(note = "") {
    this.skipped = note;
  }

  mark(key: AnalysisStage, status: StageState["status"], note?: string) {
    const now = new Date().toISOString();
    this.list = this.list.map((s) => s.key !== key ? s : {
      ...s, status, note, startedAt: status === "running" ? now : s.startedAt, finishedAt: status === "running" ? undefined : now,
    });
  }

  async fail(error: unknown) {
    if (this.current) this.mark(this.current, "failed", publicMessage(error).message);
    await save(this.row.id, { stages: this.list });
  }
}
