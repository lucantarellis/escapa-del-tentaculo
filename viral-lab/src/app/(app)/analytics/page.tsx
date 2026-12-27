import { ArrowDown, ArrowUp, BarChart3, FlaskConical, Minus, Plug } from "lucide-react";
import type { Metadata } from "next";
import Link from "next/link";
import { AnalyticsActions, RowActions } from "@/components/analytics/actions";
import { PredictionChart } from "@/components/charts/prediction";
import { Button } from "@/components/ui/button";
import { Badge, EmptyState, Notice, PageHeader, Section } from "@/components/ui/display";
import { PLATFORMS } from "@/lib/domain";
import { number, plural, safeHref, shortDate } from "@/lib/utils";
import { requireUser } from "@/server/auth";
import { completedAnalyses } from "@/server/services/library";
import { CSV_COLUMNS, analyticsData, type AnalyticsData } from "@/server/services/publications";

export const metadata: Metadata = { title: "Estadísticas" };
const VERSUS = { above: { label: "Por encima de lo habitual", tone: "positive", icon: ArrowUp }, similar: { label: "Como lo habitual", tone: "neutral", icon: Minus }, below: { label: "Por debajo de lo habitual", tone: "warning", icon: ArrowDown } } as const;

export default async function AnalyticsPage() {
  const user = await requireUser();
  const [data, analyses] = await Promise.all([analyticsData(user.id), completedAnalyses(user.id)]);
  const options = analyses.map(({ id, title, platform, createdAt }) => ({ id, title, platform, createdAt }));
  const points = data.items.flatMap((i) => (i.rate !== null && i.score !== null ? [{ id: i.id, title: i.title, score: i.score, rate: i.rate, platform: PLATFORMS[i.platform].label }] : []));
  return (
    <>
      <PageHeader title="Estadísticas" lead="Lo que pasó después de publicar, al lado de lo que el análisis había anticipado." actions={analyses.length > 0 && <AnalyticsActions analyses={options} columns={CSV_COLUMNS} />} />
      {!data.items.length ? (
        <EmptyState icon={BarChart3} title={analyses.length ? "Todavía no cargaste resultados reales" : "Primero hace falta un video analizado"} action={!analyses.length && <Button asChild><Link href="/analyze"><FlaskConical />Analizar un video</Link></Button>}>
          {analyses.length ? "Copiá los números que te muestra la plataforma. Con cuatro publicaciones empezamos a ver qué categorías van de la mano con una mejor respuesta de tu audiencia." : "Los resultados se comparan contra el score que tuvo el video antes de publicarse."}
        </EmptyState>
      ) : (
        <div className="space-y-14">
          {points.length >= 3 && <Section title="Anticipado y real"><div className="card p-5 sm:p-6"><PredictionChart data={points} typical={data.typicalRate} /></div></Section>}
          <Categories data={data} />
          <Section title="Publicaciones" aside={plural(data.items.length, "registro", "registros")}>
            <div className="card relative overflow-x-auto">
              <table className="w-full min-w-[860px] text-left text-sm">
                <thead className="border-b text-[13px] text-faint"><tr>{["Video", "Score", "Resultado", "Vistas", "Interacción", "Visto", "Finalización", "Seguidores", ""].map((h, i) => <th key={i} scope="col" className={`px-3 py-3 font-normal first:pl-5 ${i > 2 ? "text-right" : ""}`}>{h || <span className="sr-only">Acciones</span>}</th>)}</tr></thead>
                <tbody>
                  {data.items.map((i) => {
                    const v = i.versusTypical && VERSUS[i.versusTypical];
                    return (
                      <tr key={i.id} className="border-b last:border-0">
                        <th scope="row" className="max-w-52 py-3 pr-3 pl-5 font-medium"><Link href={`/videos/${i.videoId}?a=${i.analysisId}`} className="block truncate underline-offset-4 hover:underline">{i.title}</Link>
                          <span className="block text-[13px] font-normal text-faint">{i.url ? <a href={safeHref(i.url)} target="_blank" rel="noreferrer noopener" className="underline-offset-4 hover:underline">{PLATFORMS[i.platform].label}</a> : PLATFORMS[i.platform].label} · {shortDate(i.publishedAt)}</span></th>
                        <td className="px-3 whitespace-nowrap tabular-nums">{i.score}{i.potential !== null && <span className="block text-[13px] text-faint">pot. {i.potential}</span>}</td>
                        <td className="px-3 whitespace-nowrap">{v ? <Badge tone={v.tone} icon={v.icon}>{v.label}</Badge> : <span className="text-faint">{i.rate === null ? "Faltan datos" : "Hacen falta 3 publicaciones"}</span>}</td>
                        <Cell v={i.views} /><Cell v={i.rate} digits={1} suffix="%" /><Cell v={i.avgWatchSec} digits={1} suffix=" s" /><Cell v={i.completionRate} digits={1} suffix="%" /><Cell v={i.newFollowers} />
                        <td className="pr-3"><RowActions id={i.id} analyses={options} values={{ analysisId: i.analysisId, platform: i.platform, url: i.url, publishedAt: i.publishedAt.toISOString().slice(0, 10), views: i.views, likes: i.likes, comments: i.comments, shares: i.shares, saves: i.saves, newFollowers: i.newFollowers, clicks: i.clicks, avgWatchSec: i.avgWatchSec, completionRate: i.completionRate, retention3s: i.retention3s }} /></td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          </Section>
        </div>
      )}
      <Notice className="mt-10" icon={Plug} title="Conexión directa con las cuentas">Las APIs oficiales de TikTok, Instagram y YouTube piden una app aprobada por cada plataforma. Mientras esa conexión no exista, los números entran a mano o por CSV. No leemos cuentas por otros medios.</Notice>
    </>
  );
}

const Cell = ({ v, digits = 0, suffix = "" }: { v: number | null; digits?: number; suffix?: string }) => <td className="px-3 text-right whitespace-nowrap tabular-nums">{v === null ? <span className="text-faint">–</span> : `${number(v, digits)}${suffix}`}</td>;

function Categories({ data }: { data: AnalyticsData }) {
  if (data.needed) return <p className="max-w-prose text-sm text-muted">{data.needed === 1 ? "Falta una publicación" : `Faltan ${data.needed} publicaciones`} con visualizaciones e interacciones para ver qué categorías se asocian con mejores resultados.</p>;
  if (!data.categories.length) return <p className="max-w-prose text-sm text-muted">Tus videos tienen notas muy parecidas en cada categoría, así que todavía no se puede separar cuál pesa más en los resultados.</p>;
  const top = Math.max(...data.categories.flatMap((c) => [c.high, c.low]));
  return (
    <Section title="Qué categorías acompañaron los mejores resultados" aside={<span className="flex items-center gap-4"><span className="flex items-center gap-1.5"><span className="size-2.5 rounded-full bg-accent" />Videos con nota alta</span><span className="flex items-center gap-1.5"><span className="size-2.5 rounded-full border-2 border-faint" />Videos con nota baja</span></span>}>
      <div className="card p-5 sm:p-6">
        <ul className="space-y-4">
          {data.categories.map((c) => {
            const [h, l] = [(c.high / top) * 100, (c.low / top) * 100];
            return (
              <li key={c.key} className="grid items-center gap-x-6 gap-y-1.5 text-sm sm:grid-cols-[200px_minmax(0,1fr)_190px]" title={`${c.label}: ${number(c.high, 1)} con nota alta, ${number(c.low, 1)} con nota baja (${c.sample} publicaciones)`}>
                <span>{c.label}</span>
                <span className="relative mx-2 h-3" aria-hidden>
                  <span className="absolute inset-x-0 top-1/2 h-px bg-line" />
                  <span className="absolute top-1/2 h-0.5 -translate-y-1/2 bg-line-strong" style={{ left: `${Math.min(h, l)}%`, width: `${Math.abs(h - l)}%` }} />
                  <span className="absolute top-1/2 size-3 -translate-1/2 rounded-full border-2 border-faint bg-surface" style={{ left: `${l}%` }} />
                  <span className="absolute top-1/2 size-3 -translate-1/2 rounded-full bg-accent ring-2 ring-surface" style={{ left: `${h}%` }} />
                </span>
                <span className="text-[13px] text-muted tabular-nums sm:text-right">{number(c.high, 1)} contra {number(c.low, 1)} cada 100</span>
              </li>
            );
          })}
        </ul>
        <p className="mt-5 text-[13px] text-faint">Interacciones cada 100 visualizaciones, comparando tus videos con nota más alta y más baja en cada categoría. Muestra qué viene junto en tus datos. No prueba que una cosa cause la otra.</p>
      </div>
    </Section>
  );
}
