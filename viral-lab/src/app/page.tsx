import { Check } from "lucide-react";
import Link from "next/link";
import { redirect } from "next/navigation";
import { LandingStrip } from "@/components/landing/strip";
import { Provenance, signalBasis } from "@/components/intelligence/provenance";
import { Logo } from "@/components/shell/logo";
import { ThemeToggle } from "@/components/shell/theme";
import { Button } from "@/components/ui/button";
import { SIGNAL_KINDS, type SignalKind } from "@/lib/domain";
import { PLANS } from "@/lib/plans";
import { clock } from "@/lib/utils";
import { demoDetail } from "@/demo";
import { currentUser } from "@/server/auth";

export const dynamic = "force-dynamic";

export default async function LandingPage() {
  if (await currentUser()) redirect("/dashboard");
  const { analysis } = demoDetail();
  const result = analysis.result!;
  const worst = analysis.segments.findIndex((s) => s.verdict === "critical");
  const drop = analysis.segments[worst];
  const answers: [string, string][] = [
    ["Qué tan bueno es mi video?", `${analysis.score} de 100, ${result.level.toLowerCase()}. El rango va de ${analysis.scoreLow} a ${analysis.scoreHigh} según la confianza de cada categoría.`],
    ["Qué funciona y qué lo perjudica?", `Funciona: ${lower(result.performance.drivers[0])}. Lo perjudica: ${lower(result.performance.risks[1])}.`],
    ["En qué momento pierde fuerza?", `De ${clock(drop.startSec)} a ${clock(drop.endSec)}. ${drop.problem}`],
    ["Qué tengo que modificar?", `${result.priorities[0].title}. ${result.priorities[0].detail}`],
    ["Cómo lo optimizo?", "Con hooks alternativos, guion reescrito, nueva estructura, subtítulos, llamados a la acción, descripciones, palabras clave y portada, todo a partir de tu propio video."],
  ];
  const signal = analysis.knowledge!.signals.find((s) => s.platform === analysis.platform && s.kind === "eligibility") ?? analysis.knowledge!.signals[0];
  return (
    <div className="mx-auto max-w-[1120px] px-5 sm:px-8">
      <header className="flex items-center gap-2 py-5">
        <Link href="/" className="mr-auto rounded-md"><Logo /></Link>
        <ThemeToggle compact />
        <Button asChild variant="ghost"><Link href="/login">Ingresar</Link></Button>
        <Button asChild className="max-sm:hidden"><Link href="/signup">Crear cuenta</Link></Button>
      </header>
      <main>
        <section className="pt-14 pb-10 sm:pt-20">
          <h1 className="max-w-[17ch] text-[44px] leading-[1.02] font-extrabold tracking-[-0.045em] sm:text-[72px]">Sabé qué arreglar antes de publicar.</h1>
          <div className="mt-7 flex flex-wrap items-end justify-between gap-x-12 gap-y-6">
            <p className="max-w-[52ch] text-[17px] text-muted">Subí tu video y miralo tramo por tramo: qué frena el scroll, dónde se cae el ritmo y qué cambiar. Para TikTok, Instagram Reels y YouTube Shorts.</p>
            <div className="flex flex-wrap gap-2"><Button asChild size="lg"><Link href="/signup">Analizar mi video</Link></Button><Button asChild size="lg" variant="secondary"><Link href="/demo">Ver un ejemplo completo</Link></Button></div>
          </div>
        </section>
        <section aria-label="Timeline de ejemplo">
          <LandingStrip initial={worst} segments={analysis.segments.map((s) => ({ idx: s.idx, startSec: s.startSec, endSec: s.endSec, frameUrl: s.frameUrl, verdict: s.verdict, observation: s.observation, recommendation: s.recommendation }))} />
          <p className="mt-3 text-[13px] text-faint">Ejemplo con un video propio. Los tramos y las mediciones salen del archivo; la evaluación es un ejemplo redactado de antemano para mostrar el formato.</p>
        </section>
        <section className="mt-24">
          <h2 className="max-w-[22ch] text-3xl font-bold tracking-[-0.03em]">Cinco preguntas y lo que respondió para ese video</h2>
          <dl className="mt-8 border-b">{answers.map(([q, a]) => <div key={q} className="grid gap-x-10 gap-y-1.5 border-t py-6 md:grid-cols-[minmax(0,2fr)_minmax(0,3fr)]"><dt className="font-display text-xl font-semibold tracking-tight">{q}</dt><dd className="max-w-prose text-muted">{a}</dd></div>)}</dl>
        </section>
        <section className="mt-24 grid items-start gap-x-16 gap-y-8 md:grid-cols-2">
          <div>
            <h2 className="text-3xl font-bold tracking-[-0.03em]">Cada recomendación dice de dónde sale</h2>
            <p className="mt-4 max-w-prose text-muted">Viral Intelligence revisa las fuentes oficiales todos los días y las tendencias cada seis horas, empezando por Argentina. Vas a ver la fecha, la fuente y el nivel de confianza de cada dato. Cuando algo no está verificado, lo decimos.</p>
          </div>
          <div className="card p-5 sm:p-6">
            <p className="text-[13px] text-faint">{SIGNAL_KINDS[signal.kind as SignalKind]}</p>
            <h3 className="mt-1 text-lg font-semibold">{signal.title}</h3>
            <p className="mt-2 text-sm text-muted">{signal.description}</p>
            <Provenance className="mt-4 border-t pt-4" sourceName={signal.sourceName} sourceUrl={signal.sourceUrl} reliability={signal.reliability} verifiedAt={signal.verifiedAt} basis={signalBasis(signal.verification)} kind="signal" />
          </div>
        </section>
        <section className="mt-24">
          <h2 className="text-3xl font-bold tracking-[-0.03em]">Planes</h2>
          <p className="mt-3 text-muted">Los pagos todavía no están habilitados. Las cuentas nuevas empiezan en Free.</p>
          <div className="mt-8 grid border-y md:grid-cols-3 md:divide-x max-md:divide-y">
            {Object.values(PLANS).map((p) => (
              <article key={p.id} className="py-7 md:px-7 md:first:pl-0 md:last:pr-0">
                <h3 className="text-xl font-bold">{p.name}</h3><p className="mt-1 text-sm text-muted">{p.tagline}</p>
                <ul className="mt-5 space-y-2 text-sm">{p.includes.map((x) => <li key={x} className="flex gap-2"><Check className="mt-0.5 size-4 shrink-0 text-positive-ink" aria-hidden />{x}</li>)}</ul>
                {p.upcoming.length > 0 && <p className="mt-4 text-[13px] text-faint">En desarrollo: {p.upcoming.join(", ").toLowerCase()}.</p>}
              </article>
            ))}
          </div>
        </section>
        <section className="mt-24 flex flex-wrap items-center justify-between gap-6">
          <div><h2 className="text-2xl font-bold tracking-tight">Tus videos son tuyos</h2><p className="mt-2 max-w-prose text-muted">Quedan privados desde que los subís, se comparten solo con el proveedor de IA que hace el análisis y los podés borrar cuando quieras.</p></div>
          <Button asChild size="lg"><Link href="/signup">Crear cuenta</Link></Button>
        </section>
      </main>
      <footer className="mt-24 flex flex-wrap items-center gap-x-6 gap-y-3 border-t py-8 text-sm text-faint"><Logo tagline /><Link href="/demo" className="ml-auto hover:text-ink">Demo</Link><Link href="/login" className="hover:text-ink">Ingresar</Link><Link href="/signup" className="hover:text-ink">Crear cuenta</Link></footer>
    </div>
  );
}

const lower = (s: string) => s.charAt(0).toLowerCase() + s.slice(1);
