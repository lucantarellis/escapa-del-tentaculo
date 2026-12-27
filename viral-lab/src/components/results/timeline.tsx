"use client";

import { ArrowLeft, ArrowRight, Lock, Play, Scissors } from "lucide-react";
import Link from "next/link";
import { useState } from "react";
import { Curve } from "@/components/charts/curve";
import { Button } from "@/components/ui/button";
import { Hint } from "@/components/ui/overlay";
import { Filmstrip } from "@/components/video/filmstrip";
import { PriorityBadge, VerdictBadge } from "@/components/video/verdict";
import type { SegmentVerdict } from "@/lib/domain";
import type { TechnicalReport } from "@/lib/types";
import { clock, number } from "@/lib/utils";
import type { AnalysisDetail } from "@/server/services/analyses";
import { Player, usePlayer } from "./player";

const BOUNDARY = { cut: "Termina en un corte de plano", speech: "Termina con el final de una frase", silence: "Termina en un silencio", time: "Tramo largo sin cortes ni pausas: se partió por tiempo", end: "Final del video" } as const;

export function TimelineAnalyzer({ segments, technical, video }: {
  segments: AnalysisDetail["segments"]; technical: TechnicalReport; video: { url: string | null; thumbnailUrl: string | null; title: string };
}) {
  const [selected, setSelected] = useState(() => initialSegment(segments));
  const { video: ref, play } = usePlayer();
  const s = segments[selected];
  if (!s) return null;
  const go = (i: number) => {
    const next = segments[i];
    if (!next) return;
    setSelected(i);
    play(next.startSec, next.endSec);
  };
  const { curves, cuts, probe } = technical;
  return (
    <div className="card overflow-hidden lg:grid lg:grid-cols-[272px_minmax(0,1fr)]">
      <div className="bg-[#0c0c12] lg:flex lg:flex-col lg:justify-center lg:border-r"><Player src={video.url} poster={video.thumbnailUrl} title={video.title} className="mx-auto h-[52dvh] max-h-[484px] rounded-none lg:sticky lg:top-4 lg:h-[484px]" /></div>
      <div className="min-w-0 p-4 sm:p-6">
        <Filmstrip segments={segments} selected={selected} onSelect={go} playhead video={ref} />

        <div key={s.idx} role="tabpanel" id="tramo-detalle" aria-labelledby={`tramo-${selected}`} className="mt-5 min-h-44 animate-rise">
          <div className="flex flex-wrap items-center gap-2">
            <span className="timecode mr-1 text-[15px] font-medium">{clock(s.startSec)}–{clock(s.endSec)}</span>
            {s.locked ? null : <><VerdictBadge verdict={s.verdict} /><PriorityBadge priority={s.priority} /></>}
            <span className="ml-auto flex items-center gap-1">
              <Button variant="secondary" size="sm" onClick={() => play(s.startSec, s.endSec)}><Play className="fill-current" />Ver tramo</Button>
              <Button variant="ghost" size="icon" aria-label="Intervalo anterior" disabled={selected === 0} onClick={() => go(selected - 1)}><ArrowLeft /></Button>
              <Button variant="ghost" size="icon" aria-label="Intervalo siguiente" disabled={selected === segments.length - 1} onClick={() => go(selected + 1)}><ArrowRight /></Button>
            </span>
          </div>
          {s.locked ? (
            <p className="mt-4 flex items-start gap-2 text-sm text-muted"><Lock className="mt-0.5 size-4 shrink-0" aria-hidden /><span>El plan Free incluye el diagnóstico de los primeros tres intervalos. El timeline completo está en Pro. <Link href="/settings#plan" className="text-accent-ink underline-offset-4 hover:underline">Ver planes</Link></span></p>
          ) : (
            <div className="mt-3 max-w-prose space-y-3">
              {s.observation && <p className="text-[15px]">{s.observation}</p>}
              {s.problem && <p className="text-sm"><span className="font-medium text-danger-ink">Problema. </span>{s.problem}</p>}
              {s.recommendation && <p className="text-sm"><span className="font-medium text-accent-ink">Recomendación. </span>{s.recommendation}</p>}
              {!s.verdict && <p className="text-sm text-muted">Este intervalo está medido pero no evaluado: falta la IA para leer su contenido.</p>}
            </div>
          )}
          {s.speech && <p className="mt-3 max-w-prose border-l-2 pl-3 text-sm text-muted">“{s.speech}”</p>}
          <p className="mt-4 flex flex-wrap items-center gap-x-4 gap-y-1 text-[13px] text-faint">
            <span>{s.measured.cuts === 0 ? "Sin cortes" : s.measured.cuts === 1 ? "1 corte" : `${s.measured.cuts} cortes`}</span>
            {s.measured.loudness !== null && <span>{number(s.measured.loudness, 1)} LUFS</span>}
            {s.measured.silenceRatio > 0.1 && <span>{Math.round(s.measured.silenceRatio * 100)}% en silencio</span>}
            {s.measured.wordsPerSec > 0 && <span>{number(s.measured.wordsPerSec, 1)} palabras por segundo</span>}
            <span className="inline-flex items-center gap-1"><Scissors className="size-3.5" aria-hidden />{BOUNDARY[s.boundary]}</span>
          </p>
        </div>

        <div className="mt-6 grid gap-4 border-t pt-5">
          <Curve label="Movimiento en la imagen" unit="" values={curves.motion} times={curves.t} duration={probe.durationSec} cuts={cuts} format={(v) => number(v, 1)} onSeek={(t) => play(t)} />
          <Curve label="Volumen" unit="LUFS" values={curves.loudness} times={curves.t} duration={probe.durationSec} cuts={cuts} onSeek={(t) => play(t)} />
          <p className="flex items-center gap-2 text-[13px] text-faint">Medido sobre el archivo. Las líneas verticales son cortes de plano.
            <Hint label="Qué no muestra el timeline">Los intervalos salen de cortes, frases y silencios reales del video. No son una curva de retención: para ver dónde se fue la audiencia hacen falta las métricas de la plataforma después de publicar.</Hint>
          </p>
        </div>
      </div>
    </div>
  );
}

/** Abre en el tramo con más para corregir. Si no hay ninguno, en el hook. */
function initialSegment(segments: { verdict: SegmentVerdict | null; locked: boolean }[]) {
  const first = (v: SegmentVerdict) => segments.findIndex((s) => s.verdict === v && !s.locked);
  return Math.max(0, first("critical") >= 0 ? first("critical") : first("weak"));
}
