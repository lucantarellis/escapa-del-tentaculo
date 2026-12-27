"use client";

import { Check, Circle, LoaderCircle, Minus, X } from "lucide-react";
import { useRouter } from "next/navigation";
import { useState } from "react";
import { api } from "@/lib/api";
import { ANALYSIS_STAGES, type AnalysisStatus } from "@/lib/domain";
import type { StageState } from "@/lib/types";
import { usePoll } from "@/lib/use-poll";
import { cn } from "@/lib/utils";

interface Status { status: AnalysisStatus; stages: StageState[]; attempts: number }

export function Processing({ analysisId, initial, frames }: { analysisId: string; initial: Status; frames: { url: string; seconds: number }[] }) {
  const [state, setState] = useState(initial);
  const [shown, setShown] = useState(frames.length);
  const router = useRouter();
  const running = state.status === "queued" || state.status === "processing";

  usePoll(async () => {
    const next = await api<Status>(`/analyses/${analysisId}`);
    setState(next);
    const live = next.status === "queued" || next.status === "processing";
    // Al terminar se trae la ficha; en el medio, los fotogramas apenas existen.
    if (!live) router.refresh();
    else if (!shown && next.stages.find((s) => s.key === "frames")?.status === "done") { setShown(1); router.refresh(); }
    return live;
  }, 2000, running);

  const current = state.stages.find((s) => s.status === "running")?.key;
  const done = state.stages.filter((s) => s.status === "done" || s.status === "skipped").length;
  return (
    <div className="card overflow-hidden">
      <div className="relative h-32 bg-sunken sm:h-40" aria-hidden>
        {frames.length > 0 ? (
          <div className="flex h-full animate-rise gap-0.5">{frames.map((f) => <img key={f.url} src={f.url} alt="" className="h-full min-w-0 object-cover" style={{ flex: `${f.seconds} 0 0` }} />)}</div>
        ) : (
          <div className="flex h-full gap-0.5">{[3, 5, 4, 6, 3, 5, 4].map((w, i) => <span key={i} className="animate-shimmer bg-line" style={{ flex: `${w} 0 0`, animationDelay: `${i * 120}ms` }} />)}</div>
        )}
        <span className="absolute inset-y-0 w-0.5 animate-scan bg-accent shadow-[0_0_18px_4px_var(--lilac)]" />
      </div>
      <div className="p-5 sm:p-8">
        <div className="flex flex-wrap items-baseline justify-between gap-2" role="status" aria-live="polite">
          <h2 className="text-xl font-semibold">{state.status === "queued" ? "En la fila para empezar" : `${ANALYSIS_STAGES.find((s) => s.key === current)?.label ?? "Procesando"}…`}</h2>
          <span className="text-[13px] text-faint">{done} de {ANALYSIS_STAGES.length} etapas{state.attempts > 1 ? ` · intento ${state.attempts}` : ""}</span>
        </div>
        <p className="mt-1.5 text-sm text-muted">Podés seguir usando la app o cerrar esta página. Te avisamos cuando esté listo.</p>
        <ol className="mt-6 grid gap-x-10 sm:grid-cols-2">
          {ANALYSIS_STAGES.map((info) => {
            const s = state.stages.find((x) => x.key === info.key);
            const status = s?.status ?? "pending";
            return (
              <li key={info.key} className={cn("flex gap-3 border-t py-3", status === "pending" && "text-faint")}>
                <StageIcon status={status} />
                <div className="text-sm"><p className={cn(status === "running" && "font-medium")}>{info.label}</p><p className="text-[13px] text-faint">{s?.note ?? info.hint}</p></div>
              </li>
            );
          })}
        </ol>
      </div>
    </div>
  );
}

function StageIcon({ status }: { status: StageState["status"] }) {
  const base = "mt-0.5 size-4 shrink-0";
  if (status === "done") return <Check className={cn(base, "text-positive-ink")} aria-label="Lista" />;
  if (status === "running") return <LoaderCircle className={cn(base, "animate-spin text-accent-ink")} aria-label="En curso" />;
  if (status === "failed") return <X className={cn(base, "text-danger-ink")} aria-label="Falló" />;
  if (status === "skipped") return <Minus className={cn(base, "text-faint")} aria-label="Omitida" />;
  return <Circle className={cn(base, "text-line-strong")} aria-label="Pendiente" />;
}
