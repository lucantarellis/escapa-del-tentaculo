import { FlaskConical, Lock } from "lucide-react";
import type { Metadata } from "next";
import Link from "next/link";
import { Workbench } from "@/components/optimizer/workbench";
import { PlayerProvider } from "@/components/results/player";
import { Button } from "@/components/ui/button";
import { EmptyState, PageHeader } from "@/components/ui/display";
import { GOALS, OPTIMIZER_TOOLS, OPTIMIZER_TOOL_KEYS, PLATFORMS, type OptimizerTool } from "@/lib/domain";
import { planHas } from "@/lib/plans";
import { capabilities } from "@/server/ai";
import { requireUser } from "@/server/auth";
import { orNotFound } from "@/server/pages";
import { videoDetail } from "@/server/services/analyses";
import { listOptimizations } from "@/server/services/optimizations";
import { usageSummary } from "@/server/services/usage";

export const metadata: Metadata = { title: "Optimizar video" };

export default async function OptimizePage({ params, searchParams }: { params: Promise<{ id: string }>; searchParams: Promise<{ a?: string; tool?: string }> }) {
  const user = await requireUser();
  const [{ id }, { a, tool }] = await Promise.all([params, searchParams]);
  const { video, analysis } = await orNotFound(videoDetail(user, id, a));
  const header = (
    <PageHeader eyebrow={<Link href={`/videos/${video.id}${analysis ? `?a=${analysis.id}` : ""}`} className="underline-offset-4 hover:text-ink hover:underline">{video.title}</Link>}
      title="AI Video Optimizer" lead={analysis ? `Ocho herramientas que parten del diagnóstico de tu video, para ${PLATFORMS[analysis.platform].label} y con el objetivo de ${GOALS[analysis.goal].toLowerCase()}.` : undefined} />
  );
  if (!planHas(user.plan, "optimizer")) {
    return (
      <>
        {header}
        <EmptyState icon={Lock} title="El optimizador es parte de Pro" action={<Button asChild><Link href="/settings#plan">Ver planes</Link></Button>}>
          <ul className="mt-2 grid gap-1 sm:grid-cols-2">{OPTIMIZER_TOOL_KEYS.map((k) => <li key={k}><span className="font-medium text-ink">{OPTIMIZER_TOOLS[k].label}.</span> {OPTIMIZER_TOOLS[k].description}</li>)}</ul>
        </EmptyState>
      </>
    );
  }
  if (analysis?.status !== "completed") {
    return <>{header}<EmptyState icon={FlaskConical} title="Primero hace falta un análisis completo" action={<Button asChild><Link href={`/videos/${video.id}`}>Ver el estado del análisis</Link></Button>}>Las herramientas trabajan sobre el diagnóstico, la transcripción y los fotogramas de tu video.</EmptyState></>;
  }
  const [rows, usage] = await Promise.all([listOptimizations(user.id, analysis.id), usageSummary(user.id)]);
  return (
    <>
      {header}
      <PlayerProvider>
        <Workbench analysisId={analysis.id} video={video} segments={analysis.segments} remaining={usage.remaining}
          disabled={capabilities().ai.ready ? null : "La IA no está conectada en este servidor. Podés ver lo ya generado, pero no crear versiones nuevas."}
          initialTool={OPTIMIZER_TOOL_KEYS.includes(tool as OptimizerTool) ? (tool as OptimizerTool) : "hooks"}
          initial={rows.map((r) => ({ id: r.id, tool: r.tool, status: r.status, instructions: r.instructions, output: r.output, errorMessage: r.errorMessage, createdAt: r.createdAt.toISOString() }))} />
      </PlayerProvider>
    </>
  );
}
