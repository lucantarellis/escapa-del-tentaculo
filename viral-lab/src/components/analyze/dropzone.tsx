"use client";

import { Film, Upload } from "lucide-react";
import { useRef, useState } from "react";
import { cn } from "@/lib/utils";
import { ACCEPT, inspect, type LocalVideo, type UploadLimits } from "./upload";

export function Dropzone({ limits, onPick, label = "Arrastrá tu video hasta acá", compact }: { limits: UploadLimits; onPick: (v: LocalVideo) => void; label?: string; compact?: boolean }) {
  const [over, setOver] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const input = useRef<HTMLInputElement>(null);
  const depth = useRef(0);

  const take = async (files: FileList | null) => {
    const file = files?.[0];
    if (!file || busy) return;
    if (files.length > 1) return setError("Subí un video por vez.");
    setBusy(true);
    setError(null);
    try {
      onPick(await inspect(file, limits));
    } catch (e) {
      setError((e as Error).message);
    } finally {
      setBusy(false);
    }
  };

  return (
    <div>
      <button type="button" onClick={() => input.current?.click()} aria-busy={busy}
        onDragEnter={(e) => { e.preventDefault(); depth.current++; setOver(true); }} onDragOver={(e) => e.preventDefault()}
        onDragLeave={() => { if (--depth.current <= 0) { depth.current = 0; setOver(false); } }}
        onDrop={(e) => { e.preventDefault(); depth.current = 0; setOver(false); void take(e.dataTransfer.files); }}
        className={cn("group relative flex w-full flex-col items-center justify-center overflow-hidden rounded-[18px] border border-dashed bg-surface px-6 text-center transition-colors", compact ? "h-72" : "h-[min(56dvh,440px)]", over ? "border-accent bg-accent-soft" : "border-line-strong hover:border-accent", error && "border-danger")}>
        <Frames active={over || busy} />
        <span className={cn("mt-6 font-display font-semibold tracking-tight", compact ? "text-lg" : "text-[22px]")}>{busy ? "Leyendo el archivo…" : over ? "Soltalo acá" : label}</span>
        <span className="mt-1.5 text-sm text-muted">MP4, MOV o WebM · hasta {limits.maxMb} MB y {Math.round(limits.maxSeconds / 60)} minutos</span>
        <span className="mt-5 inline-flex h-9 items-center gap-2 rounded-[10px] border border-line-strong bg-surface px-4 text-sm font-medium group-hover:border-faint"><Upload className="size-4" aria-hidden />Elegir desde el dispositivo</span>
      </button>
      <input ref={input} type="file" accept={ACCEPT} className="sr-only" tabIndex={-1} aria-label="Elegir video" onChange={(e) => { void take(e.target.files); e.target.value = ""; }} />
      {error && <p role="alert" className="mt-3 text-sm text-danger-ink">{error}</p>}
    </div>
  );
}

function Frames({ active }: { active: boolean }) {
  return (
    <span aria-hidden className="relative flex h-16 items-center gap-1">
      {[26, 38, 20, 32, 24].map((w, i) => (
        <span key={i} className={cn("grid h-12 place-items-center rounded-md border transition-all duration-300", i === 1 ? "border-accent bg-accent text-white" : "border-line-strong bg-sunken dark:bg-line", active && "h-16")} style={{ width: w, transitionDelay: `${i * 30}ms` }}>{i === 1 && <Film className="size-4" />}</span>
      ))}
      {active && <span className="absolute inset-y-0 w-0.5 animate-scan rounded-full bg-accent" />}
    </span>
  );
}
