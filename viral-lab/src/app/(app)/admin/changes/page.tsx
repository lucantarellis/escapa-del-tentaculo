import { FileCheck2 } from "lucide-react";
import type { Metadata } from "next";
import { ActionButton } from "@/components/admin/action";
import { ReviewChange } from "@/components/admin/controls";
import { CHANGE_STATUS, platformName } from "@/components/intelligence/change";
import { Provenance } from "@/components/intelligence/provenance";
import { Badge, EmptyState, PageHeader, Section } from "@/components/ui/display";
import { dateTime, longDate } from "@/lib/utils";
import { requireAdmin } from "@/server/auth";
import { db } from "@/server/db";

export const metadata: Metadata = { title: "Revisión de cambios" };

export default async function ChangesPage() {
  await requireAdmin();
  const [changes, signals] = await Promise.all([
    db().query.platformChanges.findMany({ orderBy: (c, { desc }) => desc(c.detectedAt), limit: 100 }),
    db().query.platformSignals.findMany({ columns: { id: true, title: true, status: true } }),
  ]);
  const titles = Object.fromEntries(signals.filter((s) => s.status !== "obsolete").map((s) => [s.id, s.title]));
  const pending = changes.filter((c) => c.status === "pending"), done = changes.filter((c) => c.status !== "pending");
  return (
    <>
      <PageHeader title="Revisión de cambios" lead="Novedades detectadas en las fuentes. Aprobar una puede sumar o retirar señales y deja un borrador de scoring, que se activa aparte." />
      {pending.length ? (
        <ul className="space-y-4">
          {pending.map((c) => (
            <li key={c.id} className="card p-5 sm:p-6">
              <div className="flex flex-wrap items-center gap-2"><h2 className="mr-1 text-lg font-semibold">{c.title}</h2>{c.importance === "high" && <Badge tone="danger">Importante</Badge>}<Badge>{platformName(c.platform)}</Badge></div>
              <p className="mt-2 max-w-prose text-sm text-muted">{c.summary}</p>
              {c.excerpt && c.excerpt !== c.summary && <details className="mt-3 text-sm"><summary className="text-accent-ink">Ver el texto que cambió</summary><p className="mt-2 max-h-60 max-w-prose overflow-y-auto border-l-2 pl-3 text-[13px] whitespace-pre-line text-muted">{c.excerpt}</p></details>}
              {c.proposal?.adaptation && <p className="mt-3 max-w-prose text-sm"><span className="font-medium">Cómo podría adaptarse VIRAL LAB. </span><span className="text-muted">{c.proposal.adaptation}</span></p>}
              <Provenance className="mt-3" sourceName={c.sourceName} sourceUrl={c.sourceUrl} reliability={c.reliability} verifiedAt={c.detectedAt} basis="detected" kind="signal" extra={c.publishedAt ? `Publicado el ${longDate(c.publishedAt)}` : undefined} />
              <ReviewChange id={c.id} proposal={c.proposal} signalTitles={titles} />
            </li>
          ))}
        </ul>
      ) : <EmptyState icon={FileCheck2} title="No hay nada por revisar">Cuando una fuente cambie, la novedad aparece acá antes de afectar cualquier análisis.</EmptyState>}
      {done.length > 0 && (
        <Section title="Historial" className="mt-14">
          <ul className="divide-y border-y text-sm">
            {done.map((c) => (
              <li key={c.id} className="flex flex-wrap items-center gap-x-3 gap-y-1 py-3.5">
                <span className="min-w-0 flex-1 basis-72 font-medium">{c.title}{c.reviewNote && <span className="block text-[13px] font-normal text-muted">{c.reviewNote}</span>}</span>
                <Badge tone={CHANGE_STATUS[c.status].tone}>{CHANGE_STATUS[c.status].label}</Badge><span className="text-[13px] text-faint">{c.reviewedAt && dateTime(c.reviewedAt)}</span>
                {c.status === "approved" && <ActionButton variant="ghost" path={`/admin/changes/${c.id}`} body={{ action: "obsolete" }} success="Marcado como obsoleto.">Marcar obsoleto</ActionButton>}
              </li>
            ))}
          </ul>
        </Section>
      )}
    </>
  );
}
