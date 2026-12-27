import { describe, expect, it } from "vitest";
import { EVALUATED_CATEGORIES, criteriaOf, scoreLevel, type Confidence, type EvaluatedCategory } from "@/lib/domain";
import type { TechnicalReport } from "@/lib/types";
import { sanitizeEvaluation } from "@/server/analysis/sanitize";
import { runEligibility } from "@/server/scoring/eligibility";
import { computeScore, type CategoryEvaluation } from "@/server/scoring/engine";
import { DEFAULT_WEIGHTS, assertValidWeights, effectiveWeights } from "@/server/scoring/weights";
import { evaluationReply } from "../helpers/anthropic-stub";

const technical = (over: Partial<TechnicalReport> = {}): TechnicalReport => ({
  probe: { container: "mp4", durationSec: 20, width: 1080, height: 1920, fps: 30, videoCodec: "h264", audioCodec: "aac", bitrateKbps: 4000 },
  cuts: [3, 8], avgShotSec: 6.7, longestShot: { start: 8, end: 20 }, cutsPerMinute: 6, curves: { t: [], motion: [], brightness: [], loudness: [] },
  motionAvg: 10, brightnessAvg: 120, contrastAvg: 50, saturationAvg: 40, blurAvg: null, frozen: [], black: [],
  audio: { present: true, integratedLufs: -14, loudnessRange: 5, truePeakDb: -2, silences: [], silenceRatio: 0.02 }, ...over,
});
const evaluate = (rating: number, over: Partial<Record<EvaluatedCategory, Partial<CategoryEvaluation>>> = {}, confidence: Confidence = "high"): CategoryEvaluation[] =>
  EVALUATED_CATEGORIES.map((key) => ({
    key, applicable: true, notApplicableReason: null, confidence, summary: "", strengths: [], weaknesses: [],
    criteria: Object.keys(criteriaOf(key)).map((k) => ({ key: k, rating, evidence: "e", timestamps: [] })), ...over[key],
  }));
const score = (evaluations: CategoryEvaluation[], t = technical(), extra = {}) => computeScore({ evaluations, technical: t, weights: DEFAULT_WEIGHTS, goal: "views", category: "other", eligibility: [], ...extra });

describe("pesos", () => {
  it("los pesos iniciales respetan el pedido y suman 100", () => {
    expect(assertValidWeights(DEFAULT_WEIGHTS)).toBeNull();
    const b = DEFAULT_WEIGHTS.base;
    expect([b.hook_visual + b.hook_script, b.retention, b.storytelling, b.visual_quality, b.audio, b.captions, b.engagement, b.authenticity, b.discovery, b.cta]).toEqual([15, 15, 10, 10, 5, 5, 10, 10, 10, 10]);
  });
  it("se adaptan al objetivo y siempre suman 100", () => {
    const sales = effectiveWeights(DEFAULT_WEIGHTS, { goal: "sales", category: "advertising" });
    const views = effectiveWeights(DEFAULT_WEIGHTS, { goal: "views", category: "humor" });
    expect(sales.cta).toBeGreaterThan(views.cta * 3);
    for (const w of [sales, views]) expect(Object.values(w).reduce((a, c) => a + c, 0)).toBeCloseTo(100, 6);
  });
  it("lo que no aplica no pesa y su parte se reparte", () => {
    const w = effectiveWeights(DEFAULT_WEIGHTS, { goal: "views", category: "vlog" }, (k) => k !== "cta" && k !== "captions");
    expect([w.cta, w.captions]).toEqual([0, 0]);
    expect(Object.values(w).reduce((a, c) => a + c, 0)).toBeCloseTo(100, 6);
  });
});

describe("cálculo", () => {
  it("es determinístico y va de 0 a 100", () => {
    expect(score(evaluate(4)).score).toBe(100);
    expect(score(evaluate(3)).score).toBe(score(evaluate(3)).score);
    expect(score(evaluate(0)).score).toBeLessThan(10);
  });
  it("una categoría que no corresponde no baja la nota", () => {
    const off = { cta: { applicable: false, notApplicableReason: "No corresponde", criteria: [] } };
    expect(score(evaluate(3, off)).score).toBeGreaterThanOrEqual(score(evaluate(3)).score);
    expect(score(evaluate(3, off)).categories.find((c) => c.key === "cta")).toMatchObject({ score: null, weight: 0, notApplicableReason: "No corresponde" });
  });
  it("sin evidencia suficiente no puntúa la categoría", () => {
    const result = score(evaluate(3, { hook_script: { criteria: [{ key: "clarity", rating: 4, evidence: "x", timestamps: [] }] } }));
    expect(result.categories.find((c) => c.key === "hook_script")).toMatchObject({ applicable: false, score: null });
  });
  it("menos confianza significa un rango más ancho", () => {
    const [high, low] = [score(evaluate(3)), score(evaluate(3, {}, "low"))];
    expect(low.high - low.low).toBeGreaterThan(high.high - high.low);
    expect(low.confidence).toBe("low");
  });
  it("las mediciones reemplazan la opinión de la IA", () => {
    const quiet = score(evaluate(4), technical({ audio: { present: true, integratedLufs: -40, loudnessRange: 1, truePeakDb: -20, silences: [], silenceRatio: 0.7 } }));
    const audio = quiet.categories.find((c) => c.key === "audio")!;
    expect(audio.criteria.filter((c) => c.source === "measured").map((c) => [c.key, c.rating])).toEqual([["volume", 0], ["silences", 0]]);
    expect(audio.score!).toBeLessThan(100);
  });
  it("muestra las categorías de cinco en cinco", () => {
    for (const c of score(evaluationReplyClean()).categories) if (c.score !== null) expect(c.score % 5).toBe(0);
  });
  it("el potencial baja con incumplimientos y no suma al score", () => {
    const fail = [{ key: "no_watermark", label: "Marca de agua", platform: "tiktok" as const, status: "fail" as const, detail: "", signalId: null }];
    const [clean, penal] = [score(evaluate(3)), score(evaluate(3), technical(), { eligibility: fail })];
    const potential = (r: typeof clean) => r.categories.find((c) => c.key === "performance")!;
    expect(potential(penal).score!).toBeLessThan(potential(clean).score!);
    expect(potential(clean).weight).toBe(0);
    expect(penal.score).toBe(clean.score);
  });
  it("los niveles cubren toda la escala", () => {
    expect([0, 39, 40, 60, 75, 88, 100].map(scoreLevel)).toEqual(["Para rearmar", "Para rearmar", "En desarrollo", "Sólido", "Muy bueno", "Excepcional", "Excepcional"]);
  });
});

function evaluationReplyClean() {
  return sanitizeEvaluation(evaluationReply(3) as never, { durationSec: 20, segments: 3, signalRefs: new Map() }).categories;
}

describe("saneamiento de la respuesta de IA", () => {
  const raw = evaluationReply(3) as unknown as Parameters<typeof sanitizeEvaluation>[0];
  const ctx = { durationSec: 10, segments: 3, signalRefs: new Map([["S1", "id-1"]]) };
  it("descarta segundos, intervalos, criterios y fuentes inexistentes", () => {
    const extra = structuredClone(raw);
    extra.timeline.push({ segment: 42, verdict: "good", observation: "x", problem: null, recommendation: null, priority: "none" });
    extra.categories[0].criteria.push({ key: "inventado", rating: "4", evidence: "x", timestamps: [] });
    const clean = sanitizeEvaluation(extra, ctx);
    expect([...clean.timeline.keys()]).toEqual([0, 1, 2]);
    expect(clean.categories[0].criteria.some((c) => c.key === "inventado")).toBe(false);
    expect(clean.categories.flatMap((c) => c.criteria.flatMap((k) => k.timestamps)).every((t) => t <= 10)).toBe(true);
    expect(clean.priorities[0].signalIds).toEqual(["id-1"]);
  });
  it("una nota sin evidencia no vale", () => {
    const extra = structuredClone(raw);
    extra.categories[0].criteria[0] = { ...extra.categories[0].criteria[0], rating: "4", evidence: "  " };
    expect(sanitizeEvaluation(extra, ctx).categories[0].criteria[0].rating).toBeNull();
  });
  it("completa las categorías que faltan como no evaluadas", () => {
    const clean = sanitizeEvaluation({ ...raw, categories: raw.categories.slice(0, 2) }, ctx);
    expect(clean.categories).toHaveLength(11);
    expect(clean.categories.filter((c) => c.notApplicableReason === "La evaluación no la cubrió.")).toHaveLength(9);
  });
});

describe("elegibilidad", () => {
  const signals = [
    { id: "a", platform: "instagram_reels" as const, checkKey: "max_180s", title: "" }, { id: "b", platform: "instagram_reels" as const, checkKey: "no_watermark", title: "" },
    { id: "c", platform: "tiktok" as const, checkKey: "no_qr", title: "" }, { id: "d", platform: "instagram_reels" as const, checkKey: null, title: "" },
  ];
  it("solo corre los chequeos respaldados por una señal vigente de esa plataforma", () => {
    const long = technical({ probe: { ...technical().probe, durationSec: 200 } });
    const checks = runEligibility(signals, ["instagram_reels"], long, null);
    expect(checks.map((c) => [c.key, c.status, c.signalId])).toEqual([["max_180s", "fail", "a"], ["no_watermark", "unknown", "b"]]);
    expect(runEligibility([], ["instagram_reels"], long, null)).toEqual([]);
  });
});
