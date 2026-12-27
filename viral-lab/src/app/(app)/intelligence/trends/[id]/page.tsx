import { ArrowUpRight } from "lucide-react";
import type { Metadata } from "next";
import Link from "next/link";
import { ObservationsChart } from "@/components/charts/observations";
import { Provenance, StateBadge } from "@/components/intelligence/provenance";
import { Badge, Notice, PageHeader, Section } from "@/components/ui/display";
import { CONTENT_CATEGORIES, GLOBAL_MARKET, LANGUAGES, TREND_CATEGORIES, TREND_PLATFORMS, marketLabel } from "@/lib/domain";
import { longDate, safeHref } from "@/lib/utils";
import { requireUser } from "@/server/auth";
import { orNotFound } from "@/server/pages";
import { relatedTrends, trendDetail } from "@/server/services/intelligence";
import { getProfile } from "@/server/services/profile";

export const metadata: Metadata = { title: "Tendencia" };
const METRIC = { views_total: "Visualizaciones acumuladas", searches: "Búsquedas estimadas", mentions: "Videos distintos que la usan", uses_total: "Usos acumulados", rank: "Posición en el ranking" } as const;
const SATURATION = { low: "Baja", medium: "Media", high: "Alta" } as const;

export default async function TrendPage({ params }: { params: Promise<{ id: string }> }) {
  const user = await requireUser();
  const { id } = await params;
  const [t, { market }] = await Promise.all([orNotFound(trendDetail(id)), getProfile(user.id)]);
  const related = await relatedTrends(t.id, market, t.niches);
  const metric = t.evidence.metric as keyof typeof METRIC | null;
  const series = t.observations.filter((o) => o.metric === metric);
  const facts: [string, string][] = [
    ["Plataforma", TREND_PLATFORMS[t.platform]], ["Categoría", TREND_CATEGORIES[t.category]], ["Mercado", `${marketLabel(t.country)}${t.city ? `, ${t.city}` : ""}`], ["Idioma", LANGUAGES[t.language] ?? t.language],
    ["Nichos", t.niches.map((n) => CONTENT_CATEGORIES[n]).join(", ") || "La fuente no lo indica"], ["Audiencia potencial", t.audience ?? "La fuente no lo indica"], ["Detectada", longDate(t.detectedAt)], ["Última verificación", longDate(t.lastVerifiedAt)],
  ];
  return (
    <>
      <PageHeader eyebrow={<Link href="/intelligence/trending" className="underline-offset-4 hover:text-ink hover:underline">Tendencias</Link>} title={<span className="break-words">{t.name}</span>} lead={t.description} />
      <div className="mb-8 flex flex-wrap items-center gap-2"><StateBadge state={t.state} />{t.status === "obsolete" && <Badge>Marcada como obsoleta</Badge>}</div>
      {t.country !== market && t.country !== GLOBAL_MARKET && <Notice tone="warning" className="mb-8" title={`Se midió en ${marketLabel(t.country)}, no en ${marketLabel(market)}`}>Que funcione allá no significa que ya haya llegado a tu mercado. Tomala como referencia y probala antes de apostar fuerte.</Notice>}
      {t.country === GLOBAL_MARKET && <Notice className="mb-8" title="Es una tendencia global">La fuente no la midió en {marketLabel(market)} en particular.</Notice>}
      <div className="grid items-start gap-x-12 gap-y-12 lg:grid-cols-[minmax(0,1fr)_280px]">
        <div className="space-y-12">
          <Section title="Cómo viene">
            {metric && series.length > 1 && <div className="card mb-4 p-5"><ObservationsChart label={METRIC[metric]} reversed={metric === "rank"} data={series.map((o) => ({ at: o.observedAt.toISOString(), value: o.value }))} /></div>}
            <p className="max-w-prose text-sm"><span className="font-medium">{t.state ? "En qué se basa. " : "Sin clasificar. "}</span><span className="text-muted">{t.evidence.explanation}</span></p>
            <p className="mt-2 max-w-prose text-sm"><span className="font-medium">Saturación{t.saturation.level ? ` ${SATURATION[t.saturation.level].toLowerCase()}` : ""}. </span><span className="text-muted">{t.saturation.explanation}</span></p>
          </Section>
          {t.recommendation && <Section title="Cómo usarla"><p className="max-w-prose text-[15px]">{t.recommendation}</p></Section>}
          {t.examples.length > 0 && <Section title="Ejemplos públicos"><ul className="divide-y border-y text-sm">{t.examples.map((e) => <li key={e.url}><a href={safeHref(e.url)} target="_blank" rel="noreferrer noopener" className="flex items-center justify-between gap-4 py-3 hover:text-accent-ink"><span className="min-w-0 truncate">{e.title}</span><ArrowUpRight className="size-4 shrink-0 text-faint" aria-hidden /></a></li>)}</ul></Section>}
          {related.length > 0 && <Section title="En los mismos nichos"><ul className="divide-y border-y text-sm">{related.map((r) => <li key={r.id} className="flex items-center gap-3 py-3"><Link href={`/intelligence/trends/${r.id}`} className="min-w-0 flex-1 truncate font-medium underline-offset-4 hover:underline">{r.name}</Link><StateBadge state={r.state} /></li>)}</ul></Section>}
        </div>
        <aside className="space-y-6"><dl className="divide-y border-y text-sm">{facts.map(([k, v]) => <div key={k} className="py-2.5"><dt className="text-[13px] text-faint">{k}</dt><dd>{v}</dd></div>)}</dl><Provenance sourceName={t.sourceName} sourceUrl={t.sourceUrl} reliability={t.reliability} verifiedAt={t.lastVerifiedAt} kind={t.category} /></aside>
      </div>
    </>
  );
}
