import { ArrowRight } from "lucide-react";
import type { Metadata } from "next";
import Link from "next/link";
import { Line, NoTrends } from "@/components/intelligence/engine";
import { TrendCard } from "@/components/intelligence/trend-card";
import { ChangeItem } from "@/components/intelligence/change";
import { PageHeader, Section } from "@/components/ui/display";
import { marketLabel } from "@/lib/domain";
import { plural, timeAgo } from "@/lib/utils";
import { requireUser } from "@/server/auth";
import { engineStatus, listTrends, recentChanges } from "@/server/services/intelligence";
import { getProfile } from "@/server/services/profile";

export const metadata: Metadata = { title: "Viral Intelligence" };
const link = "inline-flex items-center gap-1 text-accent-ink hover:underline";

export default async function IntelligencePage() {
  const user = await requireUser();
  const { market } = await getProfile(user.id);
  const [status, trends, changes] = await Promise.all([engineStatus(market), listTrends({ market }, 6), recentChanges(4)]);
  const { sources, trends: t } = status;
  return (
    <>
      <PageHeader title="Viral Intelligence" lead={`Lo que se sabe hoy de cada plataforma y lo que se mueve en ${marketLabel(market)}. Cada análisis consulta esta información antes de recomendarte algo.`} />
      <section aria-label="Estado del motor" className="mb-14 grid gap-x-10 gap-y-6 border-y py-6 sm:grid-cols-3">
        <Status title="Fuentes" value={sources.lastCheckedAt ? timeAgo(sources.lastCheckedAt) : "Sin consultar"}>
          <Line ok={sources.ok > 0} warn={Boolean(sources.lastCheckedAt) && !sources.ok}>{sources.ok} de {plural(sources.total, "fuente responde", "fuentes responden")} a la lectura automática</Line>
          {status.pendingChanges > 0 && <Line warn>{plural(status.pendingChanges, "novedad espera revisión", "novedades esperan revisión")}</Line>}
        </Status>
        <Status title="Tendencias" value={t.lastVerifiedAt ? timeAgo(t.lastVerifiedAt) : "Sin datos"}>
          <Line ok={t.total > 0}>{plural(t.total, "vigente", "vigentes")} para {marketLabel(market)}</Line>
          <Line ok={status.connections.youtube}>YouTube Data API {status.connections.youtube ? "conectada" : "sin conectar"}</Line>
        </Status>
        <Status title="Formatos" value={t.formatsRun ? timeAgo(t.formatsRun.startedAt) : "Sin consultar"}>
          <Line ok={status.connections.webResearch}>Investigación web {status.connections.webResearch ? "disponible" : "sin conectar"}</Line>
          {t.formatsRun && <Line warn={t.formatsRun.status === "failed"} ok={t.formatsRun.status === "succeeded"}>{t.formatsRun.summary}</Line>}
        </Status>
      </section>
      <div className="space-y-14">
        <Section title="Tendencias en tu mercado" aside={<Link href="/intelligence/trending" className={link}>Ver todas <ArrowRight className="size-3.5" /></Link>}>
          {trends.length ? <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-3">{trends.map((x) => <TrendCard key={x.id} trend={x} />)}</div> : <NoTrends status={status} market={market} isAdmin={user.role === "admin"} filtered={null} />}
        </Section>
        <Section title="Últimos cambios de plataforma" aside={<Link href="/intelligence/updates" className={link}>Algorithm Updates <ArrowRight className="size-3.5" /></Link>}>
          {changes.length ? <ul className="divide-y border-y">{changes.map((c) => <ChangeItem key={c.id} change={c} />)}</ul> : <p className="text-sm text-muted">Las fuentes conectadas todavía no registraron cambios.</p>}
        </Section>
      </div>
    </>
  );
}

const Status = ({ title, value, children }: { title: string; value: string; children: React.ReactNode }) => <div><h2 className="font-sans text-[13px] font-normal tracking-normal text-faint">{title}</h2><p className="mt-0.5 font-display text-xl font-semibold">{value}</p><ul className="mt-3 space-y-1.5 text-[13px] text-muted">{children}</ul></div>;
