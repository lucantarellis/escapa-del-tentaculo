"use client";

import { useState } from "react";
import { Filmstrip, type StripSegment } from "@/components/video/filmstrip";
import { VerdictBadge } from "@/components/video/verdict";
import { clock } from "@/lib/utils";

export interface LandingSegment extends StripSegment { observation: string; recommendation: string | null }

/** El producto en miniatura: la misma tira del Timeline Analyzer, con un análisis de verdad. */
export function LandingStrip({ segments, initial }: { segments: LandingSegment[]; initial: number }) {
  const [selected, setSelected] = useState(initial);
  const s = segments[selected];
  return (
    <div className="card p-4 shadow-card sm:p-6">
      <Filmstrip segments={segments} selected={selected} onSelect={setSelected} />
      <div role="tabpanel" id="tramo-detalle" aria-labelledby={`tramo-${selected}`} key={selected} className="mt-5 grid min-h-24 max-sm:min-h-56 animate-rise gap-x-10 gap-y-3 sm:grid-cols-[auto_minmax(0,1fr)_minmax(0,1fr)]">
        <div className="flex items-center gap-2 sm:w-28 sm:flex-col sm:items-start"><span className="timecode text-[15px] font-medium">{clock(s.startSec)}–{clock(s.endSec)}</span><VerdictBadge verdict={s.verdict} /></div>
        <p className="text-[15px]">{s.observation}</p>
        <p className="text-[15px] text-muted">{s.recommendation ? <><span className="font-medium text-accent-ink">Recomendación. </span>{s.recommendation}</> : "No hace falta tocar nada en este tramo."}</p>
      </div>
    </div>
  );
}
