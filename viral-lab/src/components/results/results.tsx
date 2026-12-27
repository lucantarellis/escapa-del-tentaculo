import { PlugZap } from "lucide-react";
import Link from "next/link";
import { Notice, Section } from "@/components/ui/display";
import type { AnalysisDetail, VideoDetail } from "@/server/services/analyses";
import { Categories } from "./categories";
import { PlatformChecks, Priorities, TrendMatches } from "./context";
import { HowScored, TechnicalFacts, TranscriptBlock } from "./facts";
import { PlayerProvider } from "./player";
import { TimelineAnalyzer } from "./timeline";
import { VerdictBlock } from "./verdict-block";

/** La ficha completa. La usan los resultados reales y la demo, así la demo no puede mostrar algo que el producto no hace. */
export function Results({ video, analysis, demo, isAdmin }: { video: VideoDetail["video"]; analysis: AnalysisDetail; demo?: boolean; isAdmin?: boolean }) {
  const { result, technical, knowledge } = analysis;
  if (!result || !technical) return null;
  const complete = analysis.status === "completed";
  const nav = complete
    ? [["veredicto", "Veredicto"], ["timeline", "Timeline"], ["prioridades", "Prioridades"], ["categorias", "Categorías"], ["contexto", "Plataforma y tendencias"], ["ficha", "Ficha técnica"]]
    : [["timeline", "Timeline"], ["contexto", "Plataforma"], ["ficha", "Ficha técnica"]];
  return (
    <PlayerProvider>
      <nav aria-label="Secciones del análisis" className="no-print no-scrollbar sticky top-14 z-20 -mx-4 mb-8 flex gap-1 overflow-x-auto border-b bg-page/90 px-4 backdrop-blur sm:-mx-8 sm:px-8 lg:top-0">
        {nav.map(([id, label]) => <a key={id} href={`#${id}`} className="shrink-0 border-b-2 border-transparent px-3 py-3 text-sm text-muted hover:text-ink">{label}</a>)}
      </nav>
      <div className="space-y-14">
        {complete ? (
          <section id="veredicto" className="scroll-mt-28"><h2 className="sr-only">Veredicto</h2><VerdictBlock analysis={analysis} /></section>
        ) : (
          <Notice tone="warning" icon={PlugZap} title="Falta conectar la IA para tener el diagnóstico completo"
            action={isAdmin ? <Link href="/settings#proveedores" className="font-medium underline underline-offset-4">Cómo configurarla</Link> : undefined}>
            {result.summary} No descontamos créditos por este análisis.
          </Notice>
        )}
        <Section id="timeline" title="Timeline Analyzer" aside="Tocá un fotograma para ver ese tramo">
          <TimelineAnalyzer segments={analysis.segments} technical={technical} video={video} />
        </Section>
        {complete && <Section id="prioridades" title="Qué cambiar primero"><Priorities items={result.priorities} knowledge={knowledge} /></Section>}
        {complete && <Section id="categorias" title="Las 12 categorías" aside="Abrí cada una para ver la evidencia"><Categories categories={analysis.categories} result={result} /></Section>}
        <div id="contexto" className="grid scroll-mt-28 items-start gap-x-8 gap-y-12 *:min-w-0 lg:grid-cols-2">
          <Section title="Recomendaciones de la plataforma" aside={knowledge && "Con la fuente de cada criterio"} className={complete ? undefined : "lg:col-span-2"}><PlatformChecks checks={result.eligibility} knowledge={knowledge} wide={!complete} /></Section>
          {complete && <Section title="Tendencias compatibles"><TrendMatches result={result} knowledge={knowledge} market={analysis.market} /></Section>}
        </div>
        <div id="ficha" className="grid scroll-mt-28 items-start gap-x-8 gap-y-12 *:min-w-0 lg:grid-cols-2">
          <Section title="Transcripción"><div className="card p-5"><TranscriptBlock transcript={analysis.transcript} /></div></Section>
          <Section title="Medición del archivo"><div className="card p-5"><TechnicalFacts t={technical} /></div></Section>
          {complete && <Section title="Cómo se calculó" className="lg:col-span-2"><div className="card p-5 sm:p-6"><HowScored analysis={analysis} demo={demo} /></div></Section>}
        </div>
      </div>
    </PlayerProvider>
  );
}
