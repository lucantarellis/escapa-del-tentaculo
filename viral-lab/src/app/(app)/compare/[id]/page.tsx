import { Check, CircleX, LoaderCircle } from "lucide-react";
import type { Metadata } from "next";
import Link from "next/link";
import { WaitForComparison } from "@/components/compare/waiting";
import { Button } from "@/components/ui/button";
import { Badge, EmptyState, PageHeader, Section } from "@/components/ui/display";
import { VerdictStrip } from "@/components/video/verdict";
import { GOALS, PLATFORMS } from "@/lib/domain";
import { clock, cn } from "@/lib/utils";
import { requireUser } from "@/server/auth";
import { orNotFound } from "@/server/pages";
import { getOwnedAnalysis, videoDetail } from "@/server/services/analyses";
import { getComparison } from "@/server/services/comparisons";

export const metadata: Metadata = { title: "Comparación" };

export default async function ComparisonPage({ params }: { params: Promise<{ id: string }> }) {
  const user = await requireUser();
  const { id } = await params;
  const row = await orNotFound(getComparison(user.id, id));
  const [a, b] = await Promise.all([row.analysisAId, row.analysisBId].map(async (analysisId) => videoDetail(user, (await getOwnedAnalysis(user.id, analysisId)).videoId, analysisId)));
  const r = row.result;
  const sides = [{ key: "a" as const, ...a }, { key: "b" as const, ...b }];
  return (
    <>
      <PageHeader eyebrow={<Link href="/compare" className="underline-offset-4 hover:text-ink hover:underline">Comparador A/B</Link>}
        title={r?.headline ?? (row.status === "failed" ? "No se pudo comparar" : "Analizando las dos versiones")}
        lead={r ? (r.withinMargin ? "La diferencia entra dentro del margen de estimación. Elegí por criterio propio o por lo que quieras probar." : `Objetivo: ${GOALS[row.goal].toLowerCase()}. Plataforma: ${PLATFORMS[a.analysis!.platform].label}.`) : row.status === "waiting" ? "La comparación aparece sola cuando terminen los dos análisis. Podés cerrar esta página." : undefined}
        actions={<Button asChild variant="secondary"><Link href="/compare">Nueva comparación</Link></Button>} />
      {row.status === "waiting" && <WaitForComparison id={row.id} />}
      {row.status === "failed" && <EmptyState icon={CircleX} title="Falta uno de los dos resultados" className="mb-10" action={<Button asChild><Link href="/compare">Volver a intentar</Link></Button>}>{row.errorMessage} Te devolvimos el crédito de la comparación.</EmptyState>}

      <div className="grid grid-cols-2 gap-4 sm:gap-8">
        {sides.map(({ key, video, analysis }) => {
          const best = r?.winner === key;
          return (
            <article key={key} className="min-w-0">
              <div className={cn("overflow-hidden rounded-xl bg-[#0c0c12] outline-2 outline-offset-4", best ? "outline-accent" : "outline-transparent")}>
                {video.url && <video src={video.url} poster={video.thumbnailUrl ?? undefined} controls playsInline preload="metadata" aria-label={`Versión ${key.toUpperCase()}: ${video.title}`} className="h-[44dvh] max-h-[440px] w-full object-contain" />}
              </div>
              <VerdictStrip className="mt-4 h-2" segments={(analysis?.segments ?? []).map((s) => ({ start: s.startSec, end: s.endSec, verdict: s.verdict }))} />
              <div className="mt-3 flex flex-wrap items-baseline justify-between gap-x-4 gap-y-1">
                <h2 className="text-lg font-semibold">Versión {key.toUpperCase()}{best && <Badge tone="accent" icon={Check} className="ml-2 align-middle">Mejor construida</Badge>}</h2>
                {analysis?.score != null ? <span className="font-display text-3xl font-semibold tabular-nums">{analysis.score}<span className="ml-2 text-sm font-normal text-faint">{analysis.scoreLow}–{analysis.scoreHigh}</span></span>
                  : row.status === "waiting" && <span className="flex items-center gap-2 text-sm text-muted"><LoaderCircle className="size-4 animate-spin text-accent-ink" aria-hidden />Analizando</span>}
              </div>
              <p className="mt-1 truncate text-sm text-muted"><Link href={`/videos/${video.id}?a=${analysis?.id}`} className="underline-offset-4 hover:underline">{video.title}</Link>{video.durationSec ? ` · ${clock(video.durationSec)}` : ""}</p>
            </article>
          );
        })}
      </div>

      {r && (
        <>
          <Section title="Por qué" className="mt-14">
            <ol className="max-w-3xl divide-y border-y">{r.reasons.map((x, i) => <li key={x} className="grid grid-cols-[28px_minmax(0,1fr)] py-3.5 text-[15px]"><span className="font-display font-semibold text-faint">{i + 1}</span>{x}</li>)}</ol>
          </Section>
          <Section title="Punto por punto" className="mt-14">
            <div className="card relative overflow-x-auto">
              <table className="w-full min-w-[560px] text-left text-sm">
                <thead className="border-b text-[13px] text-faint"><tr><th scope="col" className="px-5 py-3 font-normal">Categoría</th><th scope="col" className="w-28 px-3 font-normal">Versión A</th><th scope="col" className="w-28 px-3 font-normal">Versión B</th><th scope="col" className="px-5 font-normal max-md:hidden">Qué marca la diferencia</th></tr></thead>
                <tbody>
                  {r.rows.map((x) => (
                    <tr key={x.key} className="border-b last:border-0">
                      <th scope="row" className="px-5 py-3 font-medium">{x.label}</th>
                      {(["a", "b"] as const).map((k) => <td key={k} className={cn("px-3 tabular-nums", x.better === k ? "font-semibold text-ink" : "text-muted")}>{x[k]}{x.better === k && <Check className="ml-1.5 inline size-3.5 text-positive-ink" aria-label="Mejor" />}</td>)}
                      <td className="px-5 text-[13px] text-muted max-md:hidden">{x.note}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </Section>
        </>
      )}
    </>
  );
}
