import { Play } from "lucide-react";
import type { Metadata } from "next";
import { ActionButton } from "@/components/admin/action";
import { ScheduleForm } from "@/components/admin/controls";
import { RUN_STATUS } from "@/components/admin/run-status";
import { Badge, PageHeader, Section } from "@/components/ui/display";
import { dateTime, timeAgo } from "@/lib/utils";
import { requireAdmin } from "@/server/auth";
import { jobsOverview } from "@/server/services/admin";

export const metadata: Metadata = { title: "Procesos" };

export default async function JobsPage() {
  await requireAdmin();
  const { jobs, runs } = await jobsOverview();
  return (
    <>
      <PageHeader title="Procesos" lead="Cada cuánto se actualiza la información y qué pasó en cada ejecución. Los fallos se reintentan solos y avisan a los administradores." />
      <ul className="divide-y border-y">
        {jobs.map((j) => (
          <li key={j.job} className="grid items-start gap-x-8 gap-y-4 py-6 lg:grid-cols-[minmax(0,1fr)_auto]">
            <div><h2 className="text-base font-semibold">{j.label}</h2><p className="mt-1 max-w-prose text-sm text-muted">{j.description}</p>
              <p className="mt-2 flex flex-wrap items-center gap-2 text-[13px] text-faint">{j.lastRun ? <><Badge tone={RUN_STATUS[j.lastRun.status].tone}>{RUN_STATUS[j.lastRun.status].label}</Badge>{timeAgo(j.lastRun.startedAt)}. {j.lastRun.summary}</> : "Todavía no se ejecutó."}</p></div>
            <div className="flex flex-wrap items-end gap-3"><ScheduleForm key={`${j.cron}-${j.enabled}`} job={j.job} cron={j.cron} enabled={j.enabled} timezone={j.timezone} /><ActionButton className="mb-7 h-9" path={`/admin/jobs/${j.job}`} body={{}} success="En curso. Actualizá en unos segundos."><Play />Ejecutar ahora</ActionButton></div>
          </li>
        ))}
      </ul>
      <Section title="Últimas ejecuciones" className="mt-14">
        {runs.length ? (
          <ul className="divide-y border-y text-sm">
            {runs.map((r) => (
              <li key={r.id} className="py-3">
                <details>
                  <summary className="flex list-none flex-wrap items-center gap-x-3 gap-y-1"><Badge tone={RUN_STATUS[r.status].tone}>{RUN_STATUS[r.status].label}</Badge><span className="font-medium">{jobs.find((j) => j.job === r.job)?.label ?? r.job}</span><span className="min-w-0 flex-1 basis-60 text-muted">{r.summary}</span><span className="text-[13px] text-faint">{dateTime(r.startedAt)} · {r.trigger === "manual" ? "manual" : "programada"}{r.attempt > 1 && ` · intento ${r.attempt}`}</span></summary>
                  {r.details.length > 0 && <ul className="mt-3 space-y-1 border-l-2 pl-4 text-[13px] text-muted">{r.details.map((d, i) => <li key={i} className={d.ok ? "" : "text-danger-ink"}><span className="font-medium">{d.item}</span>: {d.message}</li>)}</ul>}
                </details>
              </li>
            ))}
          </ul>
        ) : <p className="text-sm text-muted">Ninguna todavía. Los procesos corren en el worker: verificá que esté encendido.</p>}
      </Section>
    </>
  );
}
