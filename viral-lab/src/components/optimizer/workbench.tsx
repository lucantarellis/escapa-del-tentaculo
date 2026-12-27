"use client";

import { AlignLeft, Captions as CaptionsIcon, FileText, Hash, Image as ImageIcon, LayoutList, MousePointerClick, Sparkles, WandSparkles, type LucideIcon } from "lucide-react";
import { useRouter } from "next/navigation";
import { useState } from "react";
import { Player } from "@/components/results/player";
import { Button } from "@/components/ui/button";
import { Notice, Skeleton } from "@/components/ui/display";
import { Field, Select, Textarea } from "@/components/ui/form";
import { api, errorMessage } from "@/lib/api";
import { OPTIMIZER_TOOLS, OPTIMIZER_TOOL_KEYS, type OptimizerTool } from "@/lib/domain";
import { CREDIT_COST } from "@/lib/plans";
import { usePoll } from "@/lib/use-poll";
import { cn, dateTime, number } from "@/lib/utils";
import type { AnalysisDetail } from "@/server/services/analyses";
import { ToolOutput } from "./outputs";

const ICONS: Record<OptimizerTool, LucideIcon> = { hooks: Sparkles, script: FileText, structure: LayoutList, subtitles: CaptionsIcon, cta: MousePointerClick, captions: AlignLeft, seo: Hash, cover: ImageIcon };

export interface OptimizationRow { id: string; tool: OptimizerTool; status: "queued" | "processing" | "completed" | "failed"; instructions: string; output: unknown; errorMessage: string | null; createdAt: string }

export function Workbench({ analysisId, video, segments, initial, remaining, disabled, initialTool }: {
  analysisId: string; video: { url: string | null; thumbnailUrl: string | null; title: string }; segments: AnalysisDetail["segments"];
  initial: OptimizationRow[]; remaining: number; disabled: string | null; initialTool: OptimizerTool;
}) {
  const [rows, setRows] = useState(initial);
  const [tool, setTool] = useState(initialTool);
  const [version, setVersion] = useState("");
  const [notes, setNotes] = useState<Partial<Record<OptimizerTool, string>>>({});
  const [error, setError] = useState<string | null>(null);
  const [starting, setStarting] = useState(false);
  const router = useRouter();

  const mine = rows.filter((r) => r.tool === tool);
  const done = mine.filter((r) => r.status === "completed");
  const pending = rows.filter((r) => r.status === "queued" || r.status === "processing");
  const running = mine.some((r) => r.status === "queued" || r.status === "processing");
  const shown = done.find((r) => r.id === version) ?? done[0];
  const failed = mine[0]?.status === "failed" ? mine[0] : null;

  usePoll(async () => {
    const fresh = await Promise.all(pending.map((r) => api<OptimizationRow>(`/optimizations/${r.id}`)));
    setRows((all) => all.map((r) => fresh.find((f) => f.id === r.id) ?? r));
    const live = fresh.some((f) => f.status === "queued" || f.status === "processing");
    if (!live) router.refresh();
    return live;
  }, 2000, pending.length > 0);

  const choose = (next: OptimizerTool) => {
    setTool(next);
    setVersion("");
    setError(null);
    window.history.replaceState(null, "", `?${new URLSearchParams({ a: analysisId, tool: next })}`);
  };
  const generate = async () => {
    setStarting(true);
    setError(null);
    try {
      const instructions = notes[tool] ?? "";
      const { id } = await api<{ id: string }>(`/analyses/${analysisId}/optimizations`, { body: { tool, instructions } });
      setRows((all) => [{ id, tool, status: "queued", instructions, output: null, errorMessage: null, createdAt: new Date().toISOString() }, ...all]);
      setVersion("");
    } catch (e) {
      setError(errorMessage(e));
    }
    setStarting(false);
  };

  return (
    <div className="grid items-start gap-x-10 gap-y-6 lg:grid-cols-[250px_minmax(0,1fr)]">
      <div className="min-w-0 lg:sticky lg:top-8">
        <Player src={video.url} poster={video.thumbnailUrl} title={video.title} className="mb-5 hidden h-[300px] lg:block" />
        <div role="tablist" aria-label="Herramientas" aria-orientation="vertical" className="no-scrollbar -mx-4 flex gap-1 overflow-x-auto px-4 lg:mx-0 lg:flex-col lg:px-0">
          {OPTIMIZER_TOOL_KEYS.map((key) => {
            const Icon = ICONS[key], on = key === tool;
            const state = rows.find((r) => r.tool === key);
            return (
              <button key={key} type="button" role="tab" id={`tool-${key}`} aria-selected={on} aria-controls="tool-panel" onClick={() => choose(key)}
                className={cn("flex shrink-0 items-center gap-2.5 rounded-[10px] px-3 py-2 text-left text-sm transition-colors", on ? "bg-accent-soft font-medium text-accent-ink" : "text-muted hover:bg-sunken hover:text-ink dark:hover:bg-line")}>
                <Icon className="size-4 shrink-0" aria-hidden /><span className="flex-1 whitespace-nowrap">{OPTIMIZER_TOOLS[key].label}</span>
                {state?.status === "completed" && <span className="size-1.5 rounded-full bg-positive" title="Ya tiene resultados" />}
                {(state?.status === "queued" || state?.status === "processing") && <span className="size-1.5 animate-pulse rounded-full bg-accent" title="En curso" />}
              </button>
            );
          })}
        </div>
      </div>

      <div role="tabpanel" id="tool-panel" aria-labelledby={`tool-${tool}`} className="min-w-0">
        <div className="card p-5 sm:p-7">
          <h2 className="text-xl font-semibold">{OPTIMIZER_TOOLS[tool].label}</h2>
          <p className="mt-1 text-sm text-muted">{OPTIMIZER_TOOLS[tool].description}</p>
          <div className="mt-5 grid gap-4">
            <Field label="Algo que tenga que respetar" optional>
              {(p) => <Textarea {...p} className="min-h-16" maxLength={500} value={notes[tool] ?? ""} onChange={(e) => setNotes({ ...notes, [tool]: e.target.value })} placeholder="Por ejemplo: sin humor, no puedo volver a grabar, tiene que nombrar la marca." />}
            </Field>
            {(error || disabled) && <Notice tone={disabled ? "warning" : "danger"}><span role="alert">{error ?? disabled}</span></Notice>}
            {failed && !running && !error && <Notice tone="danger" title="El último intento falló">{failed.errorMessage} Te devolvimos los créditos.</Notice>}
            <div className="flex flex-wrap items-center gap-x-4 gap-y-2">
              <Button onClick={generate} loading={starting || running} disabled={Boolean(disabled)}><WandSparkles />{running ? "Generando…" : done.length ? "Generar otra versión" : "Generar"}</Button>
              <span className="text-[13px] text-faint">Usa {CREDIT_COST.optimization} créditos. Te quedan {number(remaining)}.</span>
            </div>
          </div>
        </div>

        {running && <div role="status" aria-label="Generando" className="mt-8 space-y-4"><Skeleton className="h-6 w-3/4" /><Skeleton className="h-4 w-full" /><Skeleton className="h-4 w-5/6" /><Skeleton className="mt-6 h-6 w-2/3" /><Skeleton className="h-4 w-full" /></div>}
        {!running && shown && (
          <div key={shown.id} className="mt-8 animate-rise">
            {done.length > 1 && (
              <div className="mb-6 flex items-center justify-end gap-2 text-[13px] text-faint">Versión
                <Select size="sm" aria-label="Versión" className="w-52" value={shown.id} onChange={setVersion} options={done.map((r) => ({ value: r.id, label: dateTime(r.createdAt), hint: r.instructions.slice(0, 60) }))} />
              </div>
            )}
            {shown.instructions && <p className="mb-6 border-l-2 pl-3 text-[13px] text-faint">Pediste: {shown.instructions}</p>}
            <ToolOutput tool={tool} output={shown.output} segments={segments} />
          </div>
        )}
      </div>
    </div>
  );
}
