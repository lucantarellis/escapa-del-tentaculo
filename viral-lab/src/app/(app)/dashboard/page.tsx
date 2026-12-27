import { ArrowRight, FlaskConical, Lightbulb, LoaderCircle, PlugZap } from "lucide-react";
import type { Metadata } from "next";
import Link from "next/link";
import { EvolutionChart } from "@/components/charts/evolution";
import { VideoCard } from "@/components/library/video-card";
import { Button } from "@/components/ui/button";
import { Badge, EmptyState, Notice, Section } from "@/components/ui/display";
import { ScoreBar } from "@/components/video/score";
import { plural, timeAgo } from "@/lib/utils";
import { capabilities } from "@/server/ai";
import { requireUser } from "@/server/auth";
import { dashboardData, type DashboardData } from "@/server/services/dashboard";

export const metadata: Metadata = { title: "Dashboard" };

export default async function DashboardPage() {
  const user = await requireUser();
  const data = await dashboardData(user.id);
  const ai = capabilities().ai;
  const name = user.name.trim().split(/\s+/)[0];
  return (
    <div className="space-y-14">
      <header>
        <p className="text-muted">Hola, {name}</p>
        <h1 className="mt-2 max-w-3xl text-[28px] leading-[1.2] font-medium sm:text-[38px]"><Statement data={data} /></h1>
        <div className="mt-6 flex flex-wrap items-center gap-3">
          <Button asChild size="lg"><Link href="/analyze"><FlaskConical />Analizar nuevo video</Link></Button>
          {data.running > 0 && <Link href="/videos" className="inline-flex items-center gap-2 text-sm text-muted hover:text-ink"><LoaderCircle className="size-4 animate-spin text-accent-ink" aria-hidden />{plural(data.running, "análisis en curso", "análisis en curso")}</Link>}
          {!data.analyzed && <Button asChild size="lg" variant="ghost"><Link href="/demo">Ver un ejemplo</Link></Button>}
        </div>
        {!ai.ready && <Notice className="mt-6 max-w-3xl" tone="warning" icon={PlugZap} title="La IA todavía no está conectada">{user.role === "admin" ? <>Definí {ai.needs} en el servidor para tener score y diagnóstico. <Link href="/settings#proveedores" className="underline underline-offset-4">Ver estado de los proveedores</Link></> : "Por ahora los análisis entregan la medición técnica y el timeline, sin score."}</Notice>}
      </header>

      {data.recent.length > 0 && (
        <Section title="Últimos videos" aside={<Link href="/videos" className="inline-flex items-center gap-1 text-accent-ink hover:underline">Ver biblioteca <ArrowRight className="size-3.5" /></Link>}>
          <div className="grid grid-cols-2 gap-4 sm:gap-5 lg:grid-cols-4">{data.recent.map((v) => <VideoCard key={v.id} item={v} />)}</div>
        </Section>
      )}

      {data.analyzed > 0 && (
        <div className="grid items-start gap-x-10 gap-y-14 lg:grid-cols-[minmax(0,1.6fr)_minmax(0,1fr)]">
          <Section title="Evolución de tus scores">
            {data.evolution.length > 1 ? <EvolutionChart data={data.evolution} average={data.average} /> : <p className="card p-6 text-sm text-muted">Con el segundo análisis vas a empezar a ver una evolución.</p>}
          </Section>
          <Section title="Mejores videos">
            <ul className="divide-y border-y">
              {data.best.map((v) => (
                <li key={v.id}><Link href={`/videos/${v.id}`} className="group flex items-center gap-4 py-3">
                  <span className="h-14 w-10 shrink-0 overflow-hidden rounded-md bg-line">{v.thumbnailUrl && <img src={v.thumbnailUrl} alt="" className="size-full object-cover" />}</span>
                  <span className="min-w-0 flex-1 truncate text-sm group-hover:text-accent-ink">{v.title}</span>
                  <span className="font-display text-xl font-semibold tabular-nums">{v.analysis?.score}</span>
                </Link></li>
              ))}
            </ul>
          </Section>
        </div>
      )}

      <Section title="Your Content Insights" aside={data.analyzed > 0 && "Calculado con tus propios datos"}>
        {data.insights.length ? (
          <div className="grid gap-x-10 sm:grid-cols-2">
            {data.insights.map((i) => (
              <figure key={i.id} className="border-t py-5">
                <blockquote className="font-display text-lg leading-snug font-medium tracking-tight">{i.text}</blockquote>
                <figcaption className="mt-2 text-[13px] text-faint">{i.kind === "real_results" && <Badge tone="positive" className="mr-2">Resultados reales</Badge>}{i.basis}</figcaption>
              </figure>
            ))}
          </div>
        ) : (
          <EmptyState icon={Lightbulb} title="Todavía no hay patrones para contar">
            Comparamos grupos de tus videos y solo mostramos diferencias con al menos tres casos de cada lado. {data.analyzed ? `Llevás ${plural(data.analyzed, "video analizado", "videos analizados")}.` : "Empezá por analizar el primero."}
          </EmptyState>
        )}
      </Section>

      {data.strengths.length > 0 && (
        <div className="grid items-start gap-x-10 gap-y-12 lg:grid-cols-3">
          <CategoryList title="Principales fortalezas" items={data.strengths} />
          <CategoryList title="Oportunidades de mejora" items={data.opportunities} empty="Aparecen cuando haya más categorías evaluadas." />
          <Section title="Actividad reciente">
            {data.activity.length ? (
              <ul className="space-y-4 text-sm">
                {data.activity.map((n) => {
                  const text = <><span className="block">{n.title}</span><span className="line-clamp-1 text-[13px] text-faint">{timeAgo(n.createdAt)}{n.body && ` · ${n.body}`}</span></>;
                  return <li key={n.id} className="border-l-2 border-line pl-3">{n.href ? <Link href={n.href} className="hover:text-accent-ink">{text}</Link> : text}</li>;
                })}
              </ul>
            ) : <p className="text-sm text-muted">Sin novedades.</p>}
          </Section>
        </div>
      )}
    </div>
  );
}

const Figure = ({ children }: { children: React.ReactNode }) => <span className="font-semibold text-accent-ink tabular-nums">{children}</span>;

/** Los números del panel, contados en una frase. Solo dice lo que hay. */
function Statement({ data }: { data: DashboardData }) {
  if (!data.analyzed) return <>Subí tu primer video y mirá qué lo hace fuerte antes de publicarlo.</>;
  const best = data.strengths[0], worst = data.opportunities[0];
  // Con menos de 5 puntos entre la mejor y la peor no hay nada que destacar.
  const clear = best && worst && best.average - worst.average >= 5;
  return (
    <>
      Analizaste <Figure>{plural(data.analyzed, "video", "videos")}</Figure>, con <Figure>{data.average} puntos</Figure>{data.analyzed > 1 ? " de promedio" : ""}.
      {clear && <span className="text-muted"> Lo más firme es {lower(best.label)}. Lo que más margen tiene, {lower(worst.label)}.</span>}
    </>
  );
}
const lower = (label: string) => (/^(CTA|SEO)/.test(label) ? label : label[0].toLowerCase() + label.slice(1));

function CategoryList({ title, items, empty }: { title: string; items: { key: string; label: string; average: number; count: number }[]; empty?: string }) {
  return (
    <Section title={title}>
      {items.length ? <ul className="space-y-4">{items.map((c) => <li key={c.key}><div className="mb-1.5 flex justify-between text-sm"><span>{c.label}</span><span className="tabular-nums">{c.average}</span></div><ScoreBar score={c.average} /></li>)}</ul> : <p className="text-sm text-muted">{empty}</p>}
    </Section>
  );
}
