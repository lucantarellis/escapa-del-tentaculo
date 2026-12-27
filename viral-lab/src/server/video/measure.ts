import type { TechnicalReport, TimeRange, VideoProbe } from "@/lib/types";
import { ffmpeg } from "./ffmpeg";

const SAMPLE_SEC = 0.5;
const SILENCE_DB = -38;

interface VideoPass {
  cuts: number[];
  motion: number[];
  brightness: number[];
  contrast: number;
  saturation: number;
  frozen: TimeRange[];
  black: TimeRange[];
}

/**
 * Mediciones objetivas del archivo. Todo lo que devuelve sale de FFmpeg:
 * son hechos del video, no interpretaciones.
 */
export async function measureVideo(file: string, probe: VideoProbe, signal?: AbortSignal): Promise<TechnicalReport> {
  const [video, audio, blurAvg] = await Promise.all([
    videoPass(file, probe, signal),
    probe.audioCodec ? audioPass(file, probe.durationSec, signal) : Promise.resolve(null),
    blurPass(file, signal),
  ]);
  const duration = probe.durationSec;
  const bounds = [0, ...video.cuts, duration];
  const shots = bounds.slice(1).map((end, i) => ({ start: bounds[i], end }));
  const longest = shots.reduce((a, b) => (b.end - b.start > a.end - a.start ? b : a));
  const samples = Math.max(1, Math.ceil(duration / SAMPLE_SEC));
  const t = Array.from({ length: samples }, (_, i) => round(i * SAMPLE_SEC, 1));

  return {
    probe,
    cuts: video.cuts,
    avgShotSec: round(duration / shots.length, 2),
    longestShot: { start: round(longest.start, 2), end: round(longest.end, 2) },
    cutsPerMinute: round((video.cuts.length / duration) * 60, 1),
    curves: {
      t,
      motion: fit(video.motion, samples, 0),
      brightness: fit(video.brightness, samples, 0),
      loudness: t.map((_, i) => audio?.curve[i] ?? null),
    },
    motionAvg: round(mean(video.motion), 2),
    brightnessAvg: round(mean(video.brightness), 1),
    contrastAvg: video.contrast,
    saturationAvg: video.saturation,
    blurAvg,
    frozen: video.frozen,
    black: video.black,
    audio: {
      present: Boolean(audio),
      integratedLufs: audio?.integrated ?? null,
      loudnessRange: audio?.range ?? null,
      truePeakDb: audio?.peak ?? null,
      silences: audio?.silences ?? [],
      silenceRatio: round(Math.min(1, (audio?.silences ?? []).reduce((s, r) => s + r.end - r.start, 0) / duration), 3),
    },
  };
}

async function videoPass(file: string, probe: VideoProbe, signal?: AbortSignal): Promise<VideoPass> {
  const cuts: number[] = [];
  const chroma: { t: number; diff: number }[] = [];
  const buckets: { motion: number[]; luma: number[] }[] = [];
  let contrastSum = 0, saturationSum = 0, frames = 0, time = 0;

  const onStdoutLine = (line: string) => {
    if (line.startsWith("frame:")) {
      time = Number(/pts_time:([\d.]+)/.exec(line)?.[1] ?? time);
      chroma.push({ t: time, diff: 0 });
      frames++;
      return;
    }
    const eq = line.indexOf("=");
    if (eq < 0) return;
    const key = line.slice(0, eq);
    const value = Number(line.slice(eq + 1));
    if (!Number.isFinite(value)) return;
    const bucket = (buckets[Math.floor(time / SAMPLE_SEC)] ??= { motion: [], luma: [] });
    switch (key) {
      case "lavfi.scd.mafd": bucket.motion.push(value); break;
      case "lavfi.scd.time": cuts.push(value); break;
      case "lavfi.signalstats.YAVG": bucket.luma.push(value); break;
      case "lavfi.signalstats.YHIGH": contrastSum += value; break;
      case "lavfi.signalstats.YLOW": contrastSum -= value; break;
      case "lavfi.signalstats.UDIF": case "lavfi.signalstats.VDIF": if (chroma.length) chroma[chroma.length - 1].diff += value; break;
      case "lavfi.signalstats.SATAVG": saturationSum += value; break;
    }
  };

  const fps = Math.min(30, Math.max(10, Math.round(probe.fps)));
  const { stderr } = await ffmpeg(file, [
    "-an", "-sn", "-dn",
    "-vf", `fps=${fps},scale=-2:'min(360,ih)':flags=fast_bilinear,format=yuv420p,scdet=threshold=9,freezedetect=noise=0.002:duration=1.2,blackdetect=black_min_duration=0.25:pixel_black_th=0.08,signalstats,metadata=mode=print:file=-`,
    "-f", "null", "-",
  ], { signal, timeoutMs: 420_000, onStdoutLine });

  const duration = probe.durationSec;
  return {
    // Un corte en el primer o último fotograma es ruido del contenedor.
    cuts: dedupeCuts([...cuts, ...colorCuts(chroma)].filter((c) => c > 0.15 && c < duration - 0.1)),
    motion: buckets.map((b) => (b ? mean(b.motion) : 0)),
    brightness: buckets.map((b) => (b ? mean(b.luma) : 0)),
    contrast: round(contrastSum / Math.max(1, frames), 1),
    saturation: round(saturationSum / Math.max(1, frames), 1),
    frozen: parseRanges(stderr, /freeze_start: ([\d.]+)/g, /freeze_end: ([\d.]+)/g, duration),
    black: [...stderr.matchAll(/black_start:([\d.]+) black_end:([\d.]+)/g)].map((m) => ({ start: Number(m[1]), end: Number(m[2]) })),
  };
}

export async function audioPass(file: string, duration: number, signal?: AbortSignal) {
  const { stderr } = await ffmpeg(file, [
    "-vn", "-sn", "-dn",
    "-af", `silencedetect=noise=${SILENCE_DB}dB:duration=0.45,ebur128=peak=true`,
    "-f", "null", "-",
  ], { signal, timeoutMs: 240_000 });
  return parseAudioLog(stderr, duration);
}

export function parseAudioLog(stderr: string, duration: number) {
  const buckets: number[][] = [];
  for (const m of stderr.matchAll(/\bt:\s*([\d.]+)\s+TARGET:.*?\bM:\s*(-?[\d.]+|-inf|nan)/g)) {
    const level = Number(m[2]);
    // -120.7 es el piso del medidor antes de llenar su ventana.
    if (Number.isFinite(level) && level > -90) (buckets[Math.floor(Number(m[1]) / SAMPLE_SEC)] ??= []).push(level);
  }
  const summary = stderr.slice(stderr.lastIndexOf("Summary:"));
  const pick = (re: RegExp) => {
    const v = Number(re.exec(summary)?.[1]);
    return Number.isFinite(v) ? v : null;
  };
  const integrated = pick(/\bI:\s*(-?[\d.]+) LUFS/);
  return {
    curve: Array.from({ length: Math.ceil(duration / SAMPLE_SEC) }, (_, i) => (buckets[i]?.length ? round(mean(buckets[i]), 1) : null)),
    // Una pista de audio muda marca -70: es "sin señal", no un volumen.
    integrated: integrated !== null && integrated > -69 ? integrated : null,
    range: pick(/\bLRA:\s*([\d.]+) LU/),
    peak: pick(/\bPeak:\s*(-?[\d.]+) dBFS/),
    silences: parseRanges(stderr, /silence_start: (-?[\d.]+)/g, /silence_end: (-?[\d.]+)/g, duration),
  };
}

/** Nitidez en una muestra de cuadros: el filtro es caro y no hace falta en todos. */
async function blurPass(file: string, signal?: AbortSignal): Promise<number | null> {
  const values: number[] = [];
  await ffmpeg(file, ["-an", "-vf", "fps=1,scale=-2:'min(720,ih)',blurdetect,metadata=mode=print:key=lavfi.blur:file=-", "-f", "null", "-"], {
    signal,
    timeoutMs: 180_000,
    onStdoutLine: (line) => {
      const v = Number(line.split("lavfi.blur=")[1]);
      if (Number.isFinite(v)) values.push(v);
    },
  });
  return values.length ? round(mean(values), 2) : null;
}

export function parseRanges(text: string, startRe: RegExp, endRe: RegExp, duration: number): TimeRange[] {
  const starts = [...text.matchAll(startRe)].map((m) => Math.max(0, Number(m[1])));
  const ends = [...text.matchAll(endRe)].map((m) => Number(m[1]));
  return starts.map((start, i) => ({ start: round(start, 2), end: round(Math.min(ends[i] ?? duration, duration), 2) })).filter((r) => r.end > r.start);
}

/**
 * scdet solo mira la luminancia y se pierde los cortes entre planos con la misma luz y distinto color.
 * Un corte es un salto de un solo cuadro: si los vecinos también saltan, es movimiento o un destello.
 */
export function colorCuts(frames: { t: number; diff: number }[]): number[] {
  return frames.flatMap(({ t, diff }, i) => {
    const around = Math.max(frames[i - 1]?.diff ?? 0, frames[i + 1]?.diff ?? 0, 0.5);
    return diff > 12 && diff > around * 4 ? [t] : [];
  });
}

function dedupeCuts(cuts: number[]): number[] {
  const out: number[] = [];
  for (const cut of [...cuts].sort((a, b) => a - b)) {
    if (!out.length || cut - out[out.length - 1] >= 0.2) out.push(round(cut, 2));
  }
  return out;
}

function fit(values: number[], length: number, fallback: number): number[] {
  return Array.from({ length }, (_, i) => round(values[i] ?? values[values.length - 1] ?? fallback, 2));
}
export const mean = (v: number[]) => (v.length ? v.reduce((a, b) => a + b, 0) / v.length : 0);
export const round = (v: number, digits = 0) => Math.round(v * 10 ** digits) / 10 ** digits;
