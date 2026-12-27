import { CircleX, FlaskConical, History, WandSparkles } from "lucide-react";
import type { Metadata } from "next";
import Link from "next/link";
import { Button } from "@/components/ui/button";
import { Badge, EmptyState, PageHeader } from "@/components/ui/display";
import { RetryButton, VideoMenu } from "@/components/results/actions";
import { Processing } from "@/components/results/processing";
import { Results } from "@/components/results/results";
import { AUDIENCES, CONTENT_CATEGORIES, GOALS, PLATFORMS, marketLabel } from "@/lib/domain";
import { planHas } from "@/lib/plans";
import { cn, dateTime } from "@/lib/utils";
import { capabilities } from "@/server/ai";
import { requireUser } from "@/server/auth";
import { orNotFound } from "@/server/pages";
import { videoDetail, type VideoDetail } from "@/server/services/analyses";

export const metadata: Metadata = { title: "Resultados" };

export default async function VideoPage({ params, searchParams }: { params: Promise<{ id: string }>; searchParams: Promise<{ a?: string }> }) {
  const user = await requireUser();
  const [{ id }, { a }] = await Promise.all([params, searchParams]);
  const { video, analysis, history } = await orNotFound(videoDetail(user, id, a));
  const finished = analysis?.status === "completed" || analysis?.status === "technical_only";
  return (
    <>
      <PageHeader
        eyebrow={<Link href="/videos" className="underline-offset-4 hover:text-ink hover:underline">Biblioteca</Link>}
        title={video.title}
        lead={analysis && <span className="text-sm">{PLATFORMS[analysis.platform].label} · {GOALS[analysis.goal]} · {CONTENT_CATEGORIES[analysis.category]} · {AUDIENCES[analysis.audience]} · {marketLabel(analysis.market)}</span>}
        actions={<>
          {analysis?.status === "completed" && <Button asChild><Link href={`/videos/${video.id}/optimize?a=${analysis.id}`}><WandSparkles />OPTIMIZE MY VIDEO</Link></Button>}
          {analysis?.status === "technical_only" && capabilities().ai.ready && <RetryButton analysisId={analysis.id} label="Analizar con IA" />}
          <VideoMenu videoId={video.id} title={video.title} analysisId={analysis?.status === "completed" ? analysis.id : null} canReport={planHas(user.plan, "reports")} />
        </>}
      />
      {history.length > 1 && <HistoryBar videoId={video.id} history={history} current={analysis?.id} />}
      {!analysis && (
        <EmptyState icon={FlaskConical} title={video.status === "rejected" ? "Este archivo no se pudo usar" : "Todavía no analizaste este video"}
          action={video.status === "ready" ? <Button asChild><Link href={`/analyze?video=${video.id}`}>Elegir parámetros y analizar</Link></Button> : <Button asChild><Link href="/analyze">Subir otro video</Link></Button>}>
          {video.rejectionReason ?? "El archivo ya está guardado. Falta contarnos dónde lo vas a publicar y qué querés lograr."}
        </EmptyState>
      )}
      {analysis && (analysis.status === "queued" || analysis.status === "processing") && (
        <Processing key={analysis.id} analysisId={analysis.id} initial={{ status: analysis.status, stages: analysis.stages, attempts: analysis.attempts }}
          frames={analysis.segments.flatMap((s) => (s.frameUrl ? [{ url: s.frameUrl, seconds: s.endSec - s.startSec }] : []))} />
      )}
      {analysis?.status === "failed" && (
        <EmptyState icon={CircleX} title="El análisis no se pudo completar" className="border-solid border-danger/40 bg-surface"
          action={<>{video.status === "ready" && <RetryButton analysisId={analysis.id} />}<Button asChild variant="secondary"><Link href="/analyze">Subir otro video</Link></Button></>}>
          {analysis.errorMessage} Te devolvimos los créditos.
        </EmptyState>
      )}
      {finished && <Results video={video} analysis={analysis} isAdmin={user.role === "admin"} />}
    </>
  );
}

const STATUS = { queued: "En la fila", processing: "Analizando", failed: "Falló", technical_only: "Solo medición", completed: "" } as const;

function HistoryBar({ videoId, history, current }: { videoId: string; history: VideoDetail["history"]; current?: string }) {
  return (
    <nav aria-label="Historial de análisis" className="no-scrollbar mb-6 flex items-center gap-2 overflow-x-auto pb-1">
      <History className="mr-1 size-4 shrink-0 text-faint" aria-hidden />
      {history.map((h) => (
        <Link key={h.id} href={`/videos/${videoId}?a=${h.id}`} aria-current={h.id === current ? "true" : undefined}
          className={cn("flex shrink-0 items-center gap-2 rounded-lg border px-3 py-1.5 text-[13px]", h.id === current ? "border-accent bg-accent-soft" : "border-line-strong bg-surface text-muted hover:text-ink")}>
          {dateTime(h.createdAt)}{h.score !== null ? <span className="font-medium tabular-nums">{h.score}</span> : <Badge>{STATUS[h.status]}</Badge>}
          {h.scoringVersion && <span className="text-faint">v{h.scoringVersion.version}</span>}
        </Link>
      ))}
    </nav>
  );
}
