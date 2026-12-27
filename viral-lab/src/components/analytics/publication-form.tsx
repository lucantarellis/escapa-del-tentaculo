"use client";

import { useRouter } from "next/navigation";
import { useState, type FormEvent } from "react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Notice } from "@/components/ui/display";
import { Field, Input, Select } from "@/components/ui/form";
import { ApiError, api, errorMessage } from "@/lib/api";
import { PLATFORMS, SINGLE_PLATFORMS, type SinglePlatform } from "@/lib/domain";
import { shortDate } from "@/lib/utils";
import type { CompletedAnalysis } from "@/server/services/library";

const COUNTS = [["views", "Visualizaciones"], ["likes", "Likes"], ["comments", "Comentarios"], ["shares", "Compartidos"], ["saves", "Guardados"], ["newFollowers", "Nuevos seguidores"], ["clicks", "Clics"]] as const;
const RATES = [["avgWatchSec", "Reproducción promedio", "segundos"], ["completionRate", "Finalización", "%"], ["retention3s", "Retención a los 3 s", "%"]] as const;
type MetricKey = (typeof COUNTS)[number][0] | (typeof RATES)[number][0];
export type PublicationValues = { analysisId: string; platform: SinglePlatform; url: string | null; publishedAt: string } & Record<MetricKey, number | null>;

export function PublicationForm({ analyses, initial, onDone }: { analyses: Pick<CompletedAnalysis, "id" | "title" | "platform" | "createdAt">[]; initial?: PublicationValues; onDone: () => void }) {
  const [analysisId, setAnalysisId] = useState(initial?.analysisId ?? (analyses.length === 1 ? analyses[0].id : ""));
  const preset = analyses.find((a) => a.id === analysisId)?.platform;
  const [platform, setPlatform] = useState<SinglePlatform | "">(initial?.platform ?? (preset && preset !== "multi" ? preset : ""));
  const [error, setError] = useState<{ field?: string; message: string } | null>(null);
  const [busy, setBusy] = useState(false);
  const router = useRouter();

  const submit = async (e: FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    if (!analysisId) return setError({ field: "analysisId", message: "Elegí el video." });
    if (!platform) return setError({ field: "platform", message: "Elegí dónde lo publicaste." });
    const data = new FormData(e.currentTarget);
    const read = (k: string) => { const v = String(data.get(k) ?? "").trim(); return v === "" ? null : Number(v); };
    setBusy(true);
    setError(null);
    try {
      await api("/publications", { body: { analysisId, platform, url: data.get("url"), publishedAt: `${data.get("publishedAt")}T12:00:00-03:00`, ...Object.fromEntries([...COUNTS, ...RATES].map(([k]) => [k, read(k)])) } });
      toast.success("Resultados guardados.");
      router.refresh();
      onDone();
    } catch (err) {
      setError({ field: err instanceof ApiError ? err.field : undefined, message: errorMessage(err) });
      setBusy(false);
    }
  };
  const errorOf = (f: string) => (error?.field === f ? error.message : null);
  return (
    <form onSubmit={submit} className="grid gap-5">
      <Field label="Video" error={errorOf("analysisId")}>
        {(p) => initial ? <Input {...p} value={analyses.find((a) => a.id === analysisId)?.title ?? ""} disabled readOnly /> : <Select {...p} value={analysisId} placeholder="Elegí un video analizado" options={analyses.map((a) => ({ value: a.id, label: a.title, hint: `Analizado el ${shortDate(a.createdAt)}` }))}
          onChange={(v) => { setAnalysisId(v); const found = analyses.find((a) => a.id === v)?.platform; if (found && found !== "multi") setPlatform(found); }} />}
      </Field>
      <div className="grid gap-4 sm:grid-cols-2">
        <Field label="Plataforma" error={errorOf("platform")}>{(p) => initial ? <Input {...p} value={PLATFORMS[initial.platform].label} disabled readOnly /> : <Select {...p} value={platform} onChange={setPlatform} options={SINGLE_PLATFORMS.map((v) => ({ value: v, label: PLATFORMS[v].label }))} />}</Field>
        <Field label="Fecha de publicación" error={errorOf("publishedAt")}>{(p) => <Input {...p} name="publishedAt" type="date" required defaultValue={initial?.publishedAt} />}</Field>
      </div>
      <Field label="Enlace" optional error={errorOf("url")}>{(p) => <Input {...p} name="url" type="url" placeholder="https://" defaultValue={initial?.url ?? ""} />}</Field>
      <fieldset className="grid grid-cols-2 gap-4 border-t pt-5 sm:grid-cols-3">
        <legend className="sr-only">Métricas</legend>
        {COUNTS.map(([k, label]) => <Field key={k} label={label} error={errorOf(k)}>{(p) => <Input {...p} name={k} type="number" inputMode="numeric" min={0} step={1} defaultValue={initial?.[k] ?? ""} />}</Field>)}
        {RATES.map(([k, label, unit]) => <Field key={k} label={`${label} (${unit})`} error={errorOf(k)}>{(p) => <Input {...p} name={k} type="number" inputMode="decimal" min={0} max={unit === "%" ? 100 : 3600} step="any" defaultValue={initial?.[k] ?? ""} />}</Field>)}
      </fieldset>
      <p className="text-[13px] text-faint">Completá lo que tengas a mano. Lo que dejes vacío queda como sin dato, no como cero.</p>
      {error && !error.field && <Notice tone="danger"><span role="alert">{error.message}</span></Notice>}
      <Button type="submit" loading={busy} className="justify-self-end">Guardar resultados</Button>
    </form>
  );
}
