"use client";

import { FlaskConical, PlugZap, X } from "lucide-react";
import { useRouter } from "next/navigation";
import { useEffect, useRef, useState } from "react";
import { Button } from "@/components/ui/button";
import { Notice } from "@/components/ui/display";
import { Field, Input } from "@/components/ui/form";
import { ApiError, api, errorMessage } from "@/lib/api";
import { CREDIT_COST } from "@/lib/plans";
import { clock, number } from "@/lib/utils";
import { Dropzone } from "./dropzone";
import { SettingsFields, type Settings } from "./settings-fields";
import { uploadVideo, type LocalVideo, type UploadLimits } from "./upload";

export interface ExistingVideo { id: string; title: string; url: string | null; thumbnailUrl: string | null; durationSec: number | null }

export function AnalyzeForm({ limits, defaults, existing, aiReady, remaining }: { limits: UploadLimits; defaults: Settings; existing: ExistingVideo | null; aiReady: boolean; remaining: number }) {
  const [video, setVideo] = useState<LocalVideo | null>(null);
  const [title, setTitle] = useState("");
  const [settings, setSettings] = useState(defaults);
  const [progress, setProgress] = useState<number | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [categoryError, setCategoryError] = useState<string>();
  const uploaded = useRef<string | null>(existing?.id ?? null);
  const abort = useRef<AbortController | null>(null);
  const router = useRouter();
  const busy = progress !== null;

  useEffect(() => () => { abort.current?.abort(); }, []);
  useEffect(() => () => { if (video) URL.revokeObjectURL(video.url); }, [video]);
  // Salir en medio de una subida la cancela; después de eso el análisis sigue solo.
  useEffect(() => {
    if (!busy) return;
    const warn = (e: BeforeUnloadEvent) => e.preventDefault();
    window.addEventListener("beforeunload", warn);
    return () => window.removeEventListener("beforeunload", warn);
  }, [busy]);

  const start = async () => {
    if (!settings.category) return setCategoryError("Elegí la categoría para ajustar los pesos del análisis.");
    setCategoryError(undefined);
    setError(null);
    setProgress(0);
    abort.current = new AbortController();
    try {
      // Si el análisis no arrancó por falta de créditos, el reintento no vuelve a subir el archivo.
      uploaded.current ??= await uploadVideo(video!.file, title, setProgress, abort.current.signal);
      setProgress(1);
      await api(`/videos/${uploaded.current}/analyses`, { body: settings });
      router.push(`/videos/${uploaded.current}`);
      router.refresh();
    } catch (e) {
      setProgress(null);
      if (!(e instanceof ApiError && e.code === "aborted") && !abort.current.signal.aborted) setError(errorMessage(e));
    }
  };

  const reset = () => { setVideo(null); setTitle(""); setError(null); uploaded.current = null; };

  if (!video && !existing) {
    return <Dropzone limits={limits} onPick={(v) => { setVideo(v); setTitle(v.file.name.replace(/\.[^.]+$/, "").slice(0, 140)); }} />;
  }
  const src = existing?.url ?? video?.url;
  return (
    <div className="grid items-start gap-8 lg:grid-cols-[300px_minmax(0,1fr)] lg:gap-12">
      <div className="lg:sticky lg:top-10">
        <div className="relative overflow-hidden rounded-xl bg-[#0c0c12]">
          {src && <video src={src} poster={existing?.thumbnailUrl ?? undefined} controls playsInline preload="metadata" aria-label="Vista previa" className="mx-auto h-[46dvh] max-h-[520px] w-full object-contain lg:h-[520px]" />}
          {!existing && !busy && <Button variant="secondary" size="sm" className="absolute top-3 right-3" onClick={reset}><X />Cambiar</Button>}
        </div>
        <p className="mt-2.5 text-[13px] text-faint">
          {existing ? existing.title : video!.file.name}
          {(existing?.durationSec ?? video?.durationSec) ? ` · ${clock((existing?.durationSec ?? video?.durationSec)!)}` : ""}
          {video && ` · ${number(video.file.size / 1024 / 1024, 1)} MB`}{video?.width ? ` · ${video.width}×${video.height}` : ""}
        </p>
        {video && video.width > video.height && <p className="mt-1.5 text-[13px] text-warning-ink">Es horizontal. Las tres plataformas priorizan el formato vertical 9:16.</p>}
      </div>

      <div className="max-w-2xl">
        <fieldset disabled={busy} className="grid min-w-0 gap-7">
          {!existing && <Field label="Título" hint="Solo para encontrarlo en tu biblioteca.">{(p) => <Input {...p} value={title} onChange={(e) => setTitle(e.target.value)} maxLength={140} />}</Field>}
          <SettingsFields value={settings} onChange={setSettings} errors={{ category: settings.category ? undefined : categoryError }} />
        </fieldset>
        <div className="mt-8 grid gap-4 border-t pt-6">
          {!aiReady && <Notice tone="warning" icon={PlugZap} title="La IA no está conectada en este servidor">Vas a recibir la medición técnica y el timeline, sin score ni diagnóstico. No se descuentan créditos.</Notice>}
          {error && <Notice tone="danger"><span role="alert">{error}</span></Notice>}
          {busy ? (
            <div role="status">
              <div className="flex justify-between text-sm"><span className="font-medium">{progress >= 1 ? "Preparando el análisis…" : "Subiendo el video…"}</span><span className="text-faint tabular-nums">{Math.round(progress * 100)}%</span></div>
              <div className="mt-2 h-1.5 overflow-hidden rounded-full bg-line"><div className="h-full rounded-full bg-accent transition-[width] duration-300" style={{ width: `${progress * 100}%` }} /></div>
              <div className="mt-3 flex items-center justify-between gap-4 text-[13px] text-faint"><span>Cuando termine de subir podés cerrar la página: el análisis sigue solo.</span>{progress < 1 && <Button variant="link" size="inline" onClick={() => abort.current?.abort()}>Cancelar</Button>}</div>
            </div>
          ) : (
            <div className="flex flex-wrap items-center gap-x-5 gap-y-3">
              <Button size="lg" onClick={start}><FlaskConical />Analizar video</Button>
              <p className="text-[13px] text-faint">Usa {CREDIT_COST.analysis} créditos. Te quedan {number(remaining)}.</p>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
