/**
 * Pasa el video de la demo por el mismo circuito que un video real: medición, intervalos, chequeos y score.
 * Lo único redactado de antemano es la evaluación (evaluation.ts). Uso: npm run demo:build, con la base ya sembrada.
 */
import "../env";
import fs from "node:fs/promises";
import os from "node:os";
import path from "node:path";
import { buildResult } from "@/server/analysis/pipeline";
import { sanitizeEvaluation } from "@/server/analysis/sanitize";
import { evaluationSchema } from "@/server/analysis/schemas";
import { closeDb } from "@/server/db";
import { consultKnowledge } from "@/server/intelligence/knowledge";
import { runEligibility } from "@/server/scoring/eligibility";
import { computeScore } from "@/server/scoring/engine";
import { extractFrames } from "@/server/video/frames";
import { measureVideo } from "@/server/video/measure";
import { buildSegments } from "@/server/video/segments";
import { probeVideo } from "@/server/video/validate";
import { evaluation, profile } from "./evaluation";

const FILE = "public/demo/video.mp4";
const settings = { platform: "instagram_reels", goal: "saves", category: "educational", audience: "new", market: "AR" } as const;

const technical = await measureVideo(FILE, await probeVideo(FILE));
const segments = buildSegments(technical, []);
const tmp = await fs.mkdtemp(path.join(os.tmpdir(), "viral-demo-"));
for (const f of await extractFrames(FILE, segments.map((s) => s.frameSec), tmp, "f")) {
  await fs.copyFile(f.file, `public/demo/frame-${segments.find((s) => s.frameSec === f.time)!.idx}.jpg`);
}
await fs.rm(tmp, { recursive: true, force: true });

const known = await consultKnowledge(settings.platform, settings.market);
// La demo es una foto fija: no puede mostrar tendencias que mañana van a ser viejas.
const knowledge = { ...known, trends: [], snapshot: { ...known.snapshot, trendsConsidered: 0, trendsLastUpdate: null } };
const eligibility = runEligibility(knowledge.signals, [settings.platform], technical, profile);
const clean = sanitizeEvaluation(evaluationSchema.parse(evaluation), { durationSec: technical.probe.durationSec, segments: segments.length, signalRefs: new Map() });
const missing = evaluation.categories.flatMap((c) => c.criteria.filter((k) => !clean.categories.find((x) => x.key === c.key)!.criteria.some((y) => y.key === k.key)).map((k) => `${c.key}.${k.key}`));
if (missing.length || clean.timeline.size !== segments.length) throw new Error(`La evaluación no coincide con el video: ${missing.join(", ")} (${clean.timeline.size}/${segments.length} intervalos)`);

const transcript = { status: "no_speech" as const, provider: null, language: null, text: "", segments: [], note: "El video no tiene voz: el mensaje va en los textos de pantalla." };
const outcome = computeScore({ evaluations: clean.categories, technical, weights: knowledge.weights, goal: settings.goal, category: settings.category, eligibility });
const result = buildResult({ clean, outcome, eligibility, trendMatches: [], knowledge, transcript, trendNote: null, frames: segments.length });
result.limitations = ["La evaluación de esta demo es un ejemplo redactado de antemano para mostrar el formato. En un análisis real se genera para tu video.", "La demo no compara con tendencias porque es una foto fija y quedarían desactualizadas."];

const now = new Date().toISOString();
await fs.writeFile("src/demo/data.json", JSON.stringify({
  video: { id: "demo", title: "3 errores al regar tus plantas", status: "ready", rejectionReason: null, durationSec: technical.probe.durationSec, width: technical.probe.width, height: technical.probe.height, hasAudio: true, createdAt: now, sizeBytes: (await fs.stat(FILE)).size, url: "/demo/video.mp4", thumbnailUrl: "/demo/frame-0.jpg" },
  analysis: {
    ...settings, id: "demo", status: "completed", createdAt: now, completedAt: now, intent: "Que la gente guarde el video para consultarlo.",
    technical, transcript, profile, result, knowledge: knowledge.snapshot, score: outcome.score, scoreLow: outcome.low, scoreHigh: outcome.high, confidence: outcome.confidence, aiProvider: null, aiModel: null, publications: [],
    categories: outcome.categories.map((c) => ({ analysisId: "demo", ...c })),
    segments: segments.map((s) => ({
      id: s.idx, analysisId: "demo", idx: s.idx, startSec: s.start, endSec: s.end, boundary: s.boundary, frameSec: s.frameSec, speech: "", measured: s.measured,
      frameUrl: `/demo/frame-${s.idx}.jpg`, locked: false, ...clean.timeline.get(s.idx)!,
    })),
  },
}, null, 1));
console.log(`Score ${outcome.score} (${outcome.low} a ${outcome.high}), ${outcome.level}.`, outcome.categories.map((c) => `${c.key} ${c.score}`).join(", "));
await closeDb();
