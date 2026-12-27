import type { TechnicalReport, TranscriptSegment } from "@/lib/types";
import { mean, round } from "./measure";

export interface VideoSegment {
  idx: number;
  start: number;
  end: number;
  boundary: "cut" | "speech" | "silence" | "time" | "end";
  frameSec: number;
  speech: string;
  measured: { cuts: number; motion: number; loudness: number | null; silenceRatio: number; brightness: number; wordsPerSec: number };
}

type Boundary = { t: number; kind: Exclude<VideoSegment["boundary"], "end">; weight: number };

/**
 * Divide el video donde algo cambia de verdad: un corte, el fin de una frase o un silencio.
 * Solo parte por tiempo cuando un tramo largo no tiene ningún evento.
 */
export function buildSegments(report: TechnicalReport, speech: TranscriptSegment[]): VideoSegment[] {
  const duration = report.probe.durationSec;
  const { min, target, max } = lengths(duration);
  const candidates: Boundary[] = [
    ...report.cuts.map((t) => ({ t, kind: "cut" as const, weight: 1 })),
    ...speech.map((s) => ({ t: s.end, kind: "speech" as const, weight: 0.75 })),
    ...report.audio.silences.map((s) => ({ t: (s.start + s.end) / 2, kind: "silence" as const, weight: 0.5 })),
  ].filter((b) => b.t > 0.5 && b.t < duration - 0.5);

  const points: { t: number; kind: VideoSegment["boundary"] }[] = [];
  let start = 0;
  while (duration - start > max) {
    // El primer tramo es el hook: se busca un cierre alrededor de los 3 segundos.
    const first = start === 0;
    const goal = first ? 3 : target;
    const lo = start + (first ? 1.5 : min);
    const hi = start + (first ? Math.min(4.5, max) : max);
    const best = candidates
      .filter((b) => b.t >= lo && b.t <= hi)
      .map((b) => ({ ...b, score: b.weight - Math.abs(b.t - start - goal) / (max * 1.2) }))
      .sort((a, b) => b.score - a.score)[0];
    const next = best ? { t: best.t, kind: best.kind } : { t: start + goal, kind: "time" as const };
    if (duration - next.t < min * 0.6) break;
    points.push(next);
    start = next.t;
  }
  // Un video corto igual necesita separar el hook del resto.
  if (!points.length && duration > 4) {
    const near = candidates.filter((b) => b.t >= 1.2 && b.t <= Math.min(4.5, duration - 1)).sort((a, b) => b.weight - a.weight || Math.abs(a.t - 3) - Math.abs(b.t - 3))[0];
    points.push(near ? { t: near.t, kind: near.kind } : { t: Math.min(3, duration / 2), kind: "time" });
  }
  points.push({ t: duration, kind: "end" });

  let from = 0;
  return points.map((point, idx) => {
    const segment = describe(idx, from, point.t, point.kind, report, speech);
    from = point.t;
    return segment;
  });
}

/** Tramos más largos en videos más largos, para que el timeline siga siendo legible (hasta ~20). */
function lengths(duration: number) {
  const target = Math.min(24, Math.max(3.5, duration / 14));
  return { min: target * 0.5, target, max: target * 1.7 };
}

function describe(idx: number, start: number, end: number, boundary: VideoSegment["boundary"], report: TechnicalReport, speech: TranscriptSegment[]): VideoSegment {
  const inside = report.curves.t.map((t, i) => ({ t, i })).filter(({ t }) => t >= start - 0.25 && t < end);
  const pick = (values: (number | null)[]) => inside.map(({ i }) => values[i]).filter((v): v is number => v !== null && v !== undefined);
  const cuts = report.cuts.filter((c) => c > start + 0.05 && c < end - 0.05);
  const loud = pick(report.curves.loudness);
  const silence = report.audio.silences.reduce((s, r) => s + Math.max(0, Math.min(end, r.end) - Math.max(start, r.start)), 0);
  const said = speechBetween(speech, start, end);
  const length = end - start;
  return {
    idx,
    start: round(start, 2),
    end: round(end, 2),
    boundary,
    frameSec: round(representativeTime(start, end, cuts), 2),
    speech: said,
    measured: {
      cuts: cuts.length,
      motion: round(mean(pick(report.curves.motion)), 2),
      loudness: loud.length ? round(mean(loud), 1) : null,
      silenceRatio: round(Math.min(1, silence / length), 2),
      brightness: round(mean(pick(report.curves.brightness)), 1),
      wordsPerSec: round(said ? said.split(/\s+/).length / length : 0, 1),
    },
  };
}

/**
 * Palabras dichas en el intervalo. Una frase que cruza un límite se reparte según el momento
 * estimado de cada palabra, así no se repite ni desaparece de ningún tramo.
 */
export function speechBetween(speech: TranscriptSegment[], start: number, end: number): string {
  return speech.flatMap((s) => {
    if (s.end <= start || s.start >= end) return [];
    const words = s.text.trim().split(/\s+/);
    return words.filter((_, i) => {
      const at = s.start + ((i + 0.5) / words.length) * (s.end - s.start);
      return at >= start && at < end;
    });
  }).join(" ");
}

/** Centro del plano más largo del intervalo: evita caer justo en una transición. */
function representativeTime(start: number, end: number, cuts: number[]): number {
  const bounds = [start, ...cuts, end];
  let best = { from: start, to: end, len: 0 };
  for (let i = 1; i < bounds.length; i++) {
    const len = bounds[i] - bounds[i - 1];
    if (len > best.len) best = { from: bounds[i - 1], to: bounds[i], len };
  }
  return (best.from + best.to) / 2;
}
