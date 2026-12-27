import { ArrowLeft } from "lucide-react";
import type { Metadata } from "next";
import Link from "next/link";
import { redirect } from "next/navigation";
import { PrintButton } from "@/components/results/print-button";
import { Logo } from "@/components/shell/logo";
import { Badge } from "@/components/ui/display";
import { ScoreBar, ScoreScale } from "@/components/video/score";
import { VerdictBadge } from "@/components/video/verdict";
import { CONTENT_CATEGORIES, GOALS, PLATFORMS, PRIORITIES, SCORE_CATEGORIES, SCORE_CATEGORY_KEYS, marketLabel } from "@/lib/domain";
import { planHas } from "@/lib/plans";
import { clock, dateTime, longDate } from "@/lib/utils";
import { requireUser } from "@/server/auth";
import { orNotFound } from "@/server/pages";
import { videoDetail } from "@/server/services/analyses";

export const metadata: Metadata = { title: "Informe" };

/** Informe para clientes: una columna, sin controles, pensado para papel. */
export default async function PrintReport({ params, searchParams }: { params: Promise<{ id: string }>; searchParams: Promise<{ a?: string }> }) {
  const user = await requireUser();
  if (!planHas(user.plan, "reports")) redirect("/settings#plan");
  const [{ id }, { a }] = await Promise.all([params, searchParams]);
  const { video, analysis } = await orNotFound(videoDetail(user, id, a));
  if (!analysis?.result || analysis.status !== "completed" || analysis.score === null) redirect(`/videos/${id}`);
  const { result, knowledge } = analysis;
  const categories = SCORE_CATEGORY_KEYS.flatMap((k) => analysis.categories.find((c) => c.key === k) ?? []);
  const sources = [...new Map((knowledge?.signals ?? []).filter((s) => result.eligibility.some((e) => e.signalId === s.id) || result.priorities.some((p) => p.signalIds.includes(s.id))).map((s) => [s.sourceUrl, s])).values()];
  return (
    <div className="mx-auto max-w-[820px] px-6 py-8 print:max-w-none print:p-0">
      <div className="no-print mb-10 flex items-center justify-between"><Link href={`/videos/${id}?a=${analysis.id}`} className="inline-flex items-center gap-1.5 text-sm text-muted hover:text-ink"><ArrowLeft className="size-4" />Volver al análisis</Link><PrintButton /></div>
      <article className="space-y-10 [&_h2]:mb-4 [&_h2]:text-xl [&_h2]:font-semibold">
        <header className="flex items-start gap-6 border-b pb-8">
          {video.thumbnailUrl && <img src={video.thumbnailUrl} alt="" className="aspect-9/16 w-24 rounded-lg object-cover" />}
          <div className="min-w-0 flex-1"><Logo /><h1 className="mt-5 text-3xl font-bold tracking-tight">{video.title}</h1><p className="mt-2 text-sm text-muted">{PLATFORMS[analysis.platform].label} · {GOALS[analysis.goal]} · {CONTENT_CATEGORIES[analysis.category]} · {marketLabel(analysis.market)}</p><p className="text-sm text-faint">{analysis.completedAt && longDate(analysis.completedAt)}</p></div>
        </header>
        <section className="grid gap-8 sm:grid-cols-[200px_minmax(0,1fr)] print:grid-cols-[200px_minmax(0,1fr)]">
          <div><p className="font-display text-6xl leading-none font-semibold tracking-[-0.05em]">{analysis.score}</p><p className="mt-2 text-sm"><span className="font-medium">{result.level}</span>, entre {analysis.scoreLow} y {analysis.scoreHigh}</p></div>
          <div><p>{result.summary}</p><div className="mt-5"><ScoreScale score={analysis.score} low={analysis.scoreLow!} high={analysis.scoreHigh!} /></div></div>
        </section>
        <section><h2>Qué cambiar primero</h2><ol className="divide-y border-y">{result.priorities.map((p, i) => <li key={p.title} className="flex break-inside-avoid gap-4 py-4 text-sm"><span className="font-display text-lg font-semibold text-faint">{i + 1}</span><div><p className="font-medium">{p.title} <Badge className="ml-1">Prioridad {PRIORITIES[p.priority].toLowerCase()}</Badge></p><p className="mt-1 text-muted">{p.detail}</p></div></li>)}</ol></section>
        <section><h2>Timeline</h2><ul className="divide-y border-y">{analysis.segments.map((s) => (
          <li key={s.idx} className="grid break-inside-avoid grid-cols-[64px_104px_minmax(0,1fr)] gap-4 py-4 text-sm">
            {s.frameUrl ? <img src={s.frameUrl} alt="" className="aspect-9/16 w-16 rounded-md object-cover" /> : <span />}
            <div><p className="timecode font-medium">{clock(s.startSec)}–{clock(s.endSec)}</p><div className="mt-1.5"><VerdictBadge verdict={s.verdict} /></div></div>
            <div className="space-y-1.5"><p>{s.observation}</p>{s.problem && <p className="text-muted"><span className="font-medium text-ink">Problema. </span>{s.problem}</p>}{s.recommendation && <p className="text-muted"><span className="font-medium text-ink">Recomendación. </span>{s.recommendation}</p>}</div>
          </li>))}</ul></section>
        <section><h2>Categorías</h2><ul className="divide-y border-y">{categories.map((c) => <li key={c.key} className="grid break-inside-avoid grid-cols-[170px_120px_minmax(0,1fr)] items-baseline gap-4 py-3 text-sm max-sm:grid-cols-1 max-sm:gap-1.5"><span className="font-medium">{SCORE_CATEGORIES[c.key].label}</span><span className="flex items-center gap-2"><span className="w-7 tabular-nums">{c.score ?? "–"}</span><ScoreBar score={c.score} /></span><span className="text-muted">{c.applicable ? c.summary : c.notApplicableReason}</span></li>)}</ul></section>
        <section className="text-[13px] text-muted"><h2 className="text-ink">Alcance</h2><ul className="list-disc space-y-1 pl-4 marker:text-line-strong"><li>El score mide cómo está construido el video. No es la probabilidad de que se haga viral.</li>{result.limitations.map((l) => <li key={l}>{l}</li>)}{knowledge && <li>Scoring v{knowledge.scoringVersions[0]?.version}, con información consultada el {dateTime(knowledge.generatedAt)}.</li>}</ul>
          {sources.length > 0 && <><h3 className="mt-5 mb-2 font-medium text-ink">Fuentes</h3><ul className="space-y-1">{sources.map((s) => <li key={s.id} className="break-all">{s.sourceName}: {s.sourceUrl}</li>)}</ul></>}</section>
      </article>
    </div>
  );
}
