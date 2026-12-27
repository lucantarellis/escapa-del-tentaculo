import { SCORE_CATEGORIES } from "@/lib/domain";
import type { TechnicalReport, Transcript } from "@/lib/types";
import { clock, dateTime, number, plural } from "@/lib/utils";
import type { AnalysisDetail } from "@/server/services/analyses";
import { Timestamp } from "./player";

const TRANSCRIPT_EMPTY: Record<Transcript["status"], string> = {
  ok: "", no_audio: "El video no tiene pista de audio.", no_speech: "No se detectó voz.", failed: "La transcripción falló. Podés volver a analizar el video.",
  skipped: "Hay audio pero no se transcribió: falta configurar un proveedor de transcripción.",
};

export function TranscriptBlock({ transcript }: { transcript: Transcript | null }) {
  if (!transcript || transcript.status !== "ok") return <p className="text-sm text-muted">{TRANSCRIPT_EMPTY[transcript?.status ?? "no_speech"]}</p>;
  return (
    <ol className="max-h-80 space-y-2.5 overflow-y-auto pr-2 text-sm" tabIndex={0} aria-label="Transcripción">
      {transcript.segments.map((s) => <li key={s.start} className="grid grid-cols-[60px_minmax(0,1fr)] items-baseline gap-3"><Timestamp t={s.start} /><span className="text-muted">{s.text}</span></li>)}
    </ol>
  );
}

/** ffprobe devuelve la familia completa ("mov,mp4,m4a,3gp…"). */
const CONTAINER = (name: string) => (name.includes("webm") ? "WebM" : name.includes("mp4") ? "MP4 o MOV" : name.toUpperCase());

export function TechnicalFacts({ t }: { t: TechnicalReport }) {
  const rows: [string, string][] = [
    ["Archivo", `${CONTAINER(t.probe.container)} · ${t.probe.videoCodec}${t.probe.audioCodec ? ` + ${t.probe.audioCodec}` : ""}`],
    ["Imagen", `${t.probe.width}×${t.probe.height} · ${number(t.probe.fps, 2)} fps`],
    ["Duración", `${number(t.probe.durationSec, 1)} s`],
    ["Cortes", t.cuts.length ? `${t.cuts.length} (${number(t.cutsPerMinute, 1)} por minuto)` : "Ninguno"],
    ["Plano más largo", `${number(t.longestShot.end - t.longestShot.start, 1)} s, desde ${clock(t.longestShot.start)}`],
    ["Volumen integrado", t.audio.integratedLufs === null ? "Sin señal" : `${number(t.audio.integratedLufs, 1)} LUFS`],
    ["Pico real", t.audio.truePeakDb === null ? "Sin señal" : `${number(t.audio.truePeakDb, 1)} dBFS`],
    ["Silencios", t.audio.present ? `${Math.round(t.audio.silenceRatio * 100)}% del video` : "Sin audio"],
    ["Imagen congelada", t.frozen.length ? t.frozen.map((r) => `${clock(r.start)}–${clock(r.end)}`).join(", ") : "No"],
  ];
  return <dl className="grid grid-cols-[auto_minmax(0,1fr)] gap-x-6 gap-y-2 text-sm">{rows.map(([k, v]) => <div key={k} className="contents"><dt className="text-faint">{k}</dt><dd className="text-right tabular-nums sm:text-left">{v}</dd></div>)}</dl>;
}

export function HowScored({ analysis, demo }: { analysis: AnalysisDetail; demo?: boolean }) {
  const k = analysis.knowledge;
  const weights = analysis.categories.filter((c) => c.weight > 0).sort((a, b) => b.weight - a.weight);
  const version = k?.scoringVersions[0];
  return (
    <div className="space-y-4 text-sm text-muted">
      <p>{demo ? "En esta demo las notas de cada criterio son un ejemplo redactado de antemano." : "La IA pone una nota de 0 a 4 por criterio y cita la evidencia. Lo que se puede medir en el archivo, se mide."} El score lo calcula siempre el mismo código, con estos pesos:</p>
      {weights.length > 0 && (
        <ul className="grid gap-x-6 gap-y-1 sm:grid-cols-2">
          {weights.map((c) => <li key={c.key} className="flex justify-between gap-3 border-b py-1"><span>{SCORE_CATEGORIES[c.key].label}</span><span className="text-ink tabular-nums">{number(c.weight, 1)}%</span></li>)}
        </ul>
      )}
      <ul className="space-y-1">
        {version && <li>Scoring v{version.version}{version.activatedAt ? `, vigente desde el ${dateTime(version.activatedAt)}` : ""}.</li>}
        {k && <li>{plural(k.signals.length, "señal de plataforma consultada", "señales de plataforma consultadas")} y {plural(k.trendsConsidered, "tendencia", "tendencias")} el {dateTime(k.generatedAt)}.</li>}
        {analysis.aiModel && <li>Modelo: {analysis.aiModel}.</li>}
      </ul>
      {analysis.result && analysis.result.limitations.length > 0 && <div><p className="font-medium text-ink">Límites de este análisis</p><ul className="mt-1 list-disc space-y-1 pl-4 marker:text-line-strong">{analysis.result.limitations.map((l) => <li key={l}>{l}</li>)}</ul></div>}
    </div>
  );
}
