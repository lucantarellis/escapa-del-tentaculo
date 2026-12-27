import { Newspaper } from "lucide-react";
import type { Metadata } from "next";
import Link from "next/link";
import { CHANGE_STATUS, platformName } from "@/components/intelligence/change";
import { StateBadge } from "@/components/intelligence/provenance";
import { Badge, EmptyState, PageHeader, Section } from "@/components/ui/display";
import { TREND_CATEGORIES, marketLabel, type TrendCategory } from "@/lib/domain";
import { cn, number, safeHref, shortDate } from "@/lib/utils";
import { requireUser } from "@/server/auth";
import { reportsFor } from "@/server/services/intelligence";
import { getProfile } from "@/server/services/profile";

export const metadata: Metadata = { title: "Weekly Intelligence Report" };

export default async function ReportPage({ searchParams }: { searchParams: Promise<{ id?: string }> }) {
  const user = await requireUser();
  const { market } = await getProfile(user.id);
  const [reports, { id }] = await Promise.all([reportsFor(market), searchParams]);
  const report = reports.find((r) => r.id === id) ?? reports[0];
  if (!report) return <><PageHeader title="Weekly Intelligence Report" lead={`Qué cambió en la semana para ${marketLabel(market)}.`} /><EmptyState icon={Newspaper} title="Todavía no hay informes">Se genera solo todos los lunes a la mañana con los datos de los siete días anteriores.</EmptyState></>;
  const c = report.content;
  const last = new Date(report.periodEnd.getTime() - 1);
  return (
    <>
      <PageHeader title="Weekly Intelligence Report" lead={`Del ${shortDate(report.periodStart)} al ${shortDate(last)}, ${marketLabel(report.market)}.`} />
      <div className="grid items-start gap-x-12 gap-y-10 lg:grid-cols-[minmax(0,1fr)_200px]">
        <div className="space-y-12">
          <Section title="Cambios de plataforma">
            {c.changes.length ? <ul className="divide-y border-y text-sm">{c.changes.map((x) => <li key={x.url + x.title} className="flex flex-wrap items-center gap-x-3 gap-y-1 py-3"><a href={safeHref(x.url)} target="_blank" rel="noreferrer noopener" className="font-medium underline-offset-4 hover:underline">{x.title}</a><Badge tone={CHANGE_STATUS[x.status as keyof typeof CHANGE_STATUS]?.tone}>{CHANGE_STATUS[x.status as keyof typeof CHANGE_STATUS]?.label ?? x.status}</Badge><span className="text-faint">{platformName(x.platform)} · {shortDate(x.detectedAt)}</span></li>)}</ul> : <None>Ninguna fuente registró cambios esta semana.</None>}
          </Section>
          <Section title="Lo que más se movió">
            {c.movers.length ? <ul className="divide-y border-y text-sm">{c.movers.map((x) => <li key={x.name + x.platform} className="flex flex-wrap items-center gap-x-3 gap-y-1 py-3"><span className="font-medium">{x.name}</span><StateBadge state={x.state} /><span className="ml-auto tabular-nums">{x.growthPerDayPct > 0 ? "+" : ""}{number(x.growthPerDayPct, 1)}% por día</span></li>)}</ul> : <None>Ninguna tendencia tiene mediciones suficientes para hablar de crecimiento.</None>}
          </Section>
          <Section title="Tendencias nuevas">
            {c.newTrends.length ? <ul className="divide-y border-y text-sm">{c.newTrends.map((x) => <li key={x.name + x.platform + x.category} className="flex flex-wrap items-center gap-x-3 gap-y-1 py-3"><span className="font-medium">{x.name}</span><span className="text-faint">{TREND_CATEGORIES[x.category as TrendCategory] ?? x.category} · {platformName(x.platform)} · {marketLabel(x.country)}</span></li>)}</ul> : <None>No se detectaron tendencias nuevas.</None>}
          </Section>
          {(c.gaps.length > 0 || c.staleTrends > 0) && <Section title="Lo que este informe no cubre"><ul className="list-disc space-y-1.5 pl-4 text-sm text-muted marker:text-line-strong">{c.gaps.map((g) => <li key={g}>{g}</li>)}{c.staleTrends > 0 && <li>{c.staleTrends} tendencias no se volvieron a verificar en la semana.</li>}</ul></Section>}
          <p className="text-[13px] text-faint">{c.runs.succeeded} actualizaciones completadas y {c.runs.failed} con error en el período.</p>
        </div>
        {reports.length > 1 && <nav aria-label="Informes anteriores"><h2 className="mb-2 font-sans text-[13px] font-normal text-faint">Informes</h2><ul className="space-y-1 text-sm">{reports.map((r) => <li key={r.id}><Link href={`/intelligence/report?id=${r.id}`} aria-current={r.id === report.id ? "page" : undefined} className={cn("block rounded-lg px-3 py-1.5", r.id === report.id ? "bg-accent-soft font-medium text-accent-ink" : "text-muted hover:bg-sunken dark:hover:bg-line")}>{shortDate(r.periodStart)} al {shortDate(new Date(r.periodEnd.getTime() - 1))}</Link></li>)}</ul></nav>}
      </div>
    </>
  );
}

const None = ({ children }: { children: React.ReactNode }) => <p className="text-sm text-muted">{children}</p>;
