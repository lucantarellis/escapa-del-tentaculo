"use client";

import { Lock } from "lucide-react";
import { useEffect, useRef, type RefObject } from "react";
import { SEGMENT_VERDICTS, type SegmentVerdict } from "@/lib/domain";
import { clock, cn } from "@/lib/utils";
import { VERDICT_UI, bandOf } from "./verdict";

export interface StripSegment { idx: number; startSec: number; endSec: number; frameUrl: string | null; verdict: SegmentVerdict | null; locked?: boolean }

/**
 * La tira de contacto: cada fotograma ocupa el ancho de lo que dura, así el cabezal avanza en escala real.
 * Las flechas del teclado recorren los intervalos.
 */
export function Filmstrip({ segments, selected, onSelect, playhead, video }: {
  segments: StripSegment[]; selected: number; onSelect: (idx: number) => void; playhead?: boolean; video?: RefObject<HTMLVideoElement | null>;
}) {
  const scroller = useRef<HTMLDivElement>(null);
  const head = useRef<HTMLSpanElement>(null);
  const buttons = useRef<(HTMLButtonElement | null)[]>([]);
  const duration = segments.at(-1)?.endSec ?? 1;

  // El cabezal se mueve fuera de React: un render por cuadro trabaría la reproducción.
  useEffect(() => {
    if (!playhead || !video) return;
    let frame = 0;
    const loop = () => {
      if (video.current && head.current) head.current.style.left = `${Math.min(100, (video.current.currentTime / duration) * 100)}%`;
      frame = requestAnimationFrame(loop);
    };
    frame = requestAnimationFrame(loop);
    return () => cancelAnimationFrame(frame);
  }, [playhead, video, duration]);

  useEffect(() => {
    const box = scroller.current, el = buttons.current[selected];
    if (!box || !el || box.scrollWidth <= box.clientWidth) return;
    box.scrollTo({ left: el.offsetLeft - box.clientWidth / 2 + el.offsetWidth / 2, behavior: "smooth" });
  }, [selected]);

  const move = (to: number) => {
    const next = Math.max(0, Math.min(segments.length - 1, to));
    onSelect(next);
    buttons.current[next]?.focus();
  };

  return (
    <div ref={scroller} className="no-scrollbar relative overflow-x-auto pt-1 pb-1">
      <div role="tablist" aria-label="Intervalos del video" className="relative flex" style={{ minWidth: segments.length * 58 }}
        onKeyDown={(e) => {
          const step = { ArrowRight: selected + 1, ArrowLeft: selected - 1, Home: 0, End: segments.length - 1 }[e.key];
          if (step === undefined) return;
          e.preventDefault();
          move(step);
        }}>
        {segments.map((s, i) => {
          const on = i === selected;
          const Icon = s.verdict && VERDICT_UI[s.verdict].icon;
          return (
            <button key={s.idx} ref={(el) => { buttons.current[i] = el; }} type="button" role="tab" id={`tramo-${i}`} aria-selected={on} aria-controls="tramo-detalle" tabIndex={on ? 0 : -1} onClick={() => onSelect(i)}
              aria-label={`${clock(s.startSec)} a ${clock(s.endSec)}. ${s.locked ? "Disponible en Pro" : s.verdict ? SEGMENT_VERDICTS[s.verdict].label : "Sin evaluar"}`}
              className="group relative min-w-0 px-px text-left first:pl-0 last:pr-0" style={{ flex: `${Math.max(0.1, s.endSec - s.startSec)} 0 0` }}>
              <span className={cn("relative block h-28 overflow-hidden bg-line transition-[opacity,filter] sm:h-36", i === 0 && "rounded-l-lg", i === segments.length - 1 && "rounded-r-lg", !on && "opacity-70 group-hover:opacity-100", s.locked && "grayscale")}>
                {s.frameUrl && <img src={s.frameUrl} alt="" className="size-full object-cover object-[50%_28%]" loading="lazy" draggable={false} />}
                {on && <span className="absolute inset-0 ring-[3px] ring-accent ring-inset" style={{ borderRadius: i === 0 ? "8px 0 0 8px" : i === segments.length - 1 ? "0 8px 8px 0" : 0 }} />}
                {s.locked && <Lock className="absolute top-1.5 right-1.5 size-3.5 text-white drop-shadow" aria-hidden />}
              </span>
              <span className={cn("mt-1 block h-1.5 rounded-full", s.locked ? "bg-line-strong" : bandOf(s.verdict))} />
              <span className={cn("timecode mt-1.5 flex items-center gap-1", on ? "text-ink" : "text-faint")}>
                {clock(s.startSec)}
                {Icon && !s.locked && (s.verdict === "weak" || s.verdict === "critical" || s.verdict === "strong") && <Icon className={cn("size-3", s.verdict === "strong" ? "text-positive-ink" : s.verdict === "weak" ? "text-warning-ink" : "text-danger-ink")} aria-hidden />}
              </span>
            </button>
          );
        })}
        {playhead && <span ref={head} aria-hidden className="pointer-events-none absolute top-0 left-0 h-28 w-0.5 -translate-x-1/2 bg-white shadow-[0_0_0_1px_rgb(25_25_35/0.5)] sm:h-36" />}
      </div>
    </div>
  );
}
