import { count, eq } from "drizzle-orm";
import type { Metadata } from "next";
import Link from "next/link";
import { RUN_STATUS } from "@/components/admin/run-status";
import { Badge, PageHeader, Section } from "@/components/ui/display";
import { timeAgo } from "@/lib/utils";
import { requireAdmin } from "@/server/auth";
import { db, schema } from "@/server/db";
import { jobsOverview } from "@/server/services/admin";

export const metadata: Metadata = { title: "Administración" };

export default async function AdminPage() {
  await requireAdmin();
  const { platformChanges, platformSignals, scoringVersions } = schema;
  const [[changes], [signals], [drafts], broken, { jobs }] = await Promise.all([
    db().select({ n: count() }).from(platformChanges).where(eq(platformChanges.status, "pending")),
    db().select({ n: count() }).from(platformSignals).where(eq(platformSignals.status, "needs_review")),
    db().select({ n: count() }).from(scoringVersions).where(eq(scoringVersions.status, "draft")),
    db().query.sources.findMany({ where: (s, { and, inArray }) => and(eq(s.enabled, true), inArray(s.availability, ["error", "blocked"])), columns: { id: true, name: true, lastError: true, consecutiveErrors: true } }),
    jobsOverview(),
  ]);
  const todo = [
    { n: changes.n, href: "/admin/changes", one: "cambio de plataforma por revisar", many: "cambios de plataforma por revisar" },
    { n: signals.n, href: "/admin/signals", one: "señal por confirmar contra su documento", many: "señales por confirmar contra su documento" },
    { n: drafts.n, href: "/admin/scoring", one: "borrador de scoring sin activar", many: "borradores de scoring sin activar" },
    { n: broken.length, href: "/admin/sources", one: "fuente con problemas de lectura", many: "fuentes con problemas de lectura" },
  ].filter((x) => x.n > 0);
  return (
    <>
      <PageHeader title="Administración" lead="Nada de lo que detecta el motor cambia un criterio sin que alguien lo apruebe acá." />
      <div className="grid items-start gap-x-12 gap-y-12 lg:grid-cols-2">
        <Section title="Para hacer">
          {todo.length ? <ul className="divide-y border-y">{todo.map((x) => <li key={x.href}><Link href={x.href} className="group flex items-baseline gap-4 py-4"><span className="w-10 font-display text-2xl font-semibold tabular-nums">{x.n}</span><span className="text-sm group-hover:text-accent-ink">{x.n === 1 ? x.one : x.many}</span></Link></li>)}</ul> : <p className="text-sm text-muted">Todo al día.</p>}
          {broken.length > 0 && <ul className="mt-6 space-y-2 text-[13px] text-muted">{broken.slice(0, 6).map((s) => <li key={s.id}><span className="font-medium text-ink">{s.name}</span>: {s.lastError ?? "sin detalle"} ({s.consecutiveErrors} seguidas)</li>)}</ul>}
        </Section>
        <Section title="Procesos" aside={<Link href="/admin/jobs" className="text-accent-ink hover:underline">Configurar</Link>}>
          <ul className="divide-y border-y text-sm">{jobs.map((j) => <li key={j.job} className="flex flex-wrap items-center gap-x-3 gap-y-1 py-3.5"><span className="font-medium">{j.label}</span>{!j.enabled && <Badge>Pausado</Badge>}<span className="ml-auto flex items-center gap-2 text-faint">{j.lastRun ? <><Badge tone={RUN_STATUS[j.lastRun.status].tone}>{RUN_STATUS[j.lastRun.status].label}</Badge>{timeAgo(j.lastRun.startedAt)}</> : "Sin ejecuciones"}</span></li>)}</ul>
        </Section>
      </div>
    </>
  );
}
