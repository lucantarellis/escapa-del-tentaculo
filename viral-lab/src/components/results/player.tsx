"use client";

import { Play, VideoOff } from "lucide-react";
import { createContext, useCallback, useContext, useMemo, useRef, useState, type ReactNode, type RefObject } from "react";
import { clock, cn } from "@/lib/utils";

interface PlayerContext {
  video: RefObject<HTMLVideoElement | null>;
  /** Reproduce un tramo y se detiene al final. Sin `end`, salta a ese segundo. */
  play: (start: number, end?: number) => void;
}
const Context = createContext<PlayerContext | null>(null);
export function usePlayer() {
  const ctx = useContext(Context);
  if (!ctx) throw new Error("usePlayer necesita PlayerProvider");
  return ctx;
}

export function PlayerProvider({ children }: { children: ReactNode }) {
  const video = useRef<HTMLVideoElement>(null);
  const stopAt = useRef<(() => void) | null>(null);

  const play = useCallback((start: number, end?: number) => {
    const el = video.current;
    if (!el) return;
    stopAt.current?.();
    el.currentTime = start;
    // El navegador puede negarse a reproducir si no hubo interacción: queda parado en el segundo pedido.
    void el.play().catch(() => {});
    if (end === undefined) return;
    const watch = () => {
      if (el.currentTime >= end - 0.04) {
        el.pause();
        clear();
      } else if (el.currentTime < start - 0.5) clear();
    };
    const clear = () => {
      el.removeEventListener("timeupdate", watch);
      stopAt.current = null;
    };
    el.addEventListener("timeupdate", watch);
    stopAt.current = clear;
  }, []);

  return <Context value={useMemo(() => ({ video, play }), [play])}>{children}</Context>;
}

export function Player({ src, poster, title, className }: { src: string | null; poster: string | null; title: string; className?: string }) {
  const { video } = usePlayer();
  const [failed, setFailed] = useState(false);
  return (
    <div className={cn("relative overflow-hidden rounded-xl bg-[#0c0c12]", className)}>
      {src && <video ref={video} src={src} poster={poster ?? undefined} controls playsInline preload="metadata" aria-label={title} onError={() => setFailed(true)} className="size-full object-contain" />}
      {(!src || failed) && (
        <div className="absolute inset-0 grid place-items-center bg-[#0c0c12]/85 p-6 text-center text-sm text-white/80">
          <div><VideoOff className="mx-auto mb-2 size-5" aria-hidden />{src ? "Tu navegador no puede reproducir este códec. El análisis funciona igual." : "El archivo no está disponible."}</div>
        </div>
      )}
    </div>
  );
}

/** Un segundo citado como evidencia: al tocarlo, el video va ahí. */
export function Timestamp({ t }: { t: number }) {
  const { play, video } = usePlayer();
  return (
    <button type="button" onClick={() => { play(t); video.current?.scrollIntoView({ block: "nearest", behavior: "smooth" }); }}
      className="timecode inline-flex items-center gap-1 rounded-md bg-accent-soft px-1.5 py-0.5 align-baseline text-accent-ink hover:bg-lilac/40" aria-label={`Ver el segundo ${clock(t)}`}>
      <Play className="size-2.5 fill-current" aria-hidden />{clock(t)}
    </button>
  );
}
export const Timestamps = ({ times }: { times: number[] }) => (times.length ? <span className="inline-flex flex-wrap gap-1">{times.slice(0, 6).map((t) => <Timestamp key={t} t={t} />)}</span> : null);
