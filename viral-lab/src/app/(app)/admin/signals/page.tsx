import type { Metadata } from "next";
import Link from "next/link";
import { ActionButton } from "@/components/admin/action";
import { SignalDialog } from "@/components/admin/forms";
import { Provenance, signalBasis } from "@/components/intelligence/provenance";
import { Badge, PageHeader } from "@/components/ui/display";
import { PLATFORMS, SIGNAL_KINDS, SINGLE_PLATFORMS, type SinglePlatform } from "@/lib/domain";
import { cn } from "@/lib/utils";
import { requireAdmin } from "@/server/auth";
import { db } from "@/server/db";

export const metadata: Metadata = { title: "Señales" };
const VERIFICATION = { document: "Leída en el documento", admin: "Confirmada por una persona" } as const;

export default async function SignalsPage({ searchParams }: { searchParams: Promise<{ platform?: string }> }) {
  await requireAdmin();
  const raw = (await searchParams).platform as SinglePlatform;
  const platform = SINGLE_PLATFORMS.includes(raw) ? raw : "tiktok";
  const [signals, sources] = await Promise.all([
    db().query.platformSignals.findMany({ where: (s, { eq }) => eq(s.platform, platform), orderBy: (s, { asc }) => [asc(s.kind), asc(s.title)] }),
    db().query.sources.findMany({ columns: { id: true, name: true }, orderBy: (s, { asc }) => asc(s.name) }),
  ]);
  const order = { needs_review: 0, active: 1, obsolete: 2 };
  return (
    <>
      <PageHeader title="Señales" lead="Lo que el analizador toma como recomendación vigente. Confirmar una señal significa que abriste el documento y dice eso." actions={<SignalDialog key={platform} sources={sources} platform={platform} />} />
      <nav aria-label="Plataforma" className="mb-6 inline-flex gap-1 rounded-xl bg-sunken p-1 dark:bg-surface">{SINGLE_PLATFORMS.map((p) => <Link key={p} href={`/admin/signals?platform=${p}`} aria-current={p === platform ? "page" : undefined} className={cn("rounded-[9px] px-3.5 py-1.5 text-sm", p === platform ? "bg-surface font-medium shadow-card dark:bg-line" : "text-muted hover:text-ink")}>{PLATFORMS[p].label}</Link>)}</nav>
      <ul className="divide-y border-y">
        {[...signals].sort((a, b) => order[a.status] - order[b.status]).map((s) => (
          <li key={s.id} className={cn("grid items-start gap-x-8 gap-y-3 py-5 lg:grid-cols-[minmax(0,1fr)_auto]", s.status === "obsolete" && "opacity-60")}>
            <div><div className="flex flex-wrap items-center gap-2"><h2 className="text-base font-semibold">{s.title}</h2><Badge>{SIGNAL_KINDS[s.kind]}</Badge>{s.status !== "active" && <Badge tone={s.status === "needs_review" ? "warning" : "neutral"}>{s.status === "needs_review" ? "Por confirmar" : "Obsoleta"}</Badge>}</div>
              <p className="mt-1.5 max-w-prose text-sm text-muted">{s.description}</p>
              <Provenance className="mt-2.5" sourceName={s.sourceName} sourceUrl={s.sourceUrl} reliability={s.reliability} verifiedAt={s.verifiedAt} basis={signalBasis(s.verification)} kind="signal" extra={s.verification === "search_extract" ? undefined : VERIFICATION[s.verification]} /></div>
            <div className="flex gap-2"><ActionButton path={`/admin/signals/${s.id}`} body={{ action: "confirm" }} success="Señal confirmada.">{s.status === "active" ? "Volver a confirmar" : "Confirmar"}</ActionButton>{s.status !== "obsolete" && <ActionButton variant="ghost" path={`/admin/signals/${s.id}`} body={{ action: "obsolete" }} success="Señal retirada.">Marcar obsoleta</ActionButton>}</div>
          </li>
        ))}
      </ul>
    </>
  );
}
