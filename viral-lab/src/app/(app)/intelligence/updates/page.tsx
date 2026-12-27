import { FileClock } from "lucide-react";
import type { Metadata } from "next";
import Link from "next/link";
import { ChangeItem } from "@/components/intelligence/change";
import { Provenance, signalBasis } from "@/components/intelligence/provenance";
import { Badge, EmptyState, Notice, PageHeader, Section } from "@/components/ui/display";
import { PLATFORMS, SIGNAL_KINDS, SIGNAL_KIND_KEYS, SINGLE_PLATFORMS, type SinglePlatform } from "@/lib/domain";
import { cn, longDate } from "@/lib/utils";
import { requireUser } from "@/server/auth";
import { activeScoringVersion } from "@/server/intelligence/knowledge";
import { algorithmData } from "@/server/services/intelligence";

export const metadata: Metadata = { title: "Algorithm Updates" };

export default async function UpdatesPage({ searchParams }: { searchParams: Promise<{ platform?: string }> }) {
  await requireUser();
  const { platform: raw } = await searchParams;
  const platform: SinglePlatform = SINGLE_PLATFORMS.includes(raw as SinglePlatform) ? (raw as SinglePlatform) : "tiktok";
  const [{ signals, retired, changes }, version] = await Promise.all([algorithmData(platform), activeScoringVersion(platform)]);
  const review = signals.filter((s) => s.status === "needs_review").length;
  return (
    <>
      <PageHeader title="Algorithm Updates" lead="Señales de recomendación que cada plataforma hizo públicas, con su documento de origen. Ninguna publica cuánto pesa cada una, así que acá tampoco vas a ver porcentajes." />
      <nav aria-label="Plataforma" className="mb-8 inline-flex gap-1 rounded-xl bg-sunken p-1 dark:bg-surface">
        {SINGLE_PLATFORMS.map((p) => <Link key={p} href={`/intelligence/updates?platform=${p}`} aria-current={p === platform ? "page" : undefined} className={cn("rounded-[9px] px-3.5 py-1.5 text-sm", p === platform ? "bg-surface font-medium shadow-card dark:bg-line" : "text-muted hover:text-ink")}>{PLATFORMS[p].label}</Link>)}
      </nav>
      {review > 0 && <Notice tone="warning" className="mb-8" title={review === signals.length ? "Estas señales esperan su primera confirmación" : `${review} señales esperan confirmación`}>Se tomaron de extractos de búsqueda de los documentos oficiales. Una persona del equipo tiene que abrir cada documento y confirmarla. Mientras tanto se usan en los análisis con ese aviso a la vista.</Notice>}
      <div className="grid items-start gap-x-12 gap-y-14 lg:grid-cols-[minmax(0,1fr)_260px]">
        <div className="space-y-12">
          {SIGNAL_KIND_KEYS.map((kind) => {
            const list = signals.filter((s) => s.kind === kind);
            if (!list.length) return null;
            return (
              <Section key={kind} id={kind} title={SIGNAL_KINDS[kind]}>
                <ul className="divide-y border-y">
                  {list.map((s) => (
                    <li key={s.id} className="py-5">
                      <div className="flex flex-wrap items-center gap-2"><h3 className="text-base font-semibold">{s.title}</h3>{s.status === "needs_review" && <Badge tone="warning">Por confirmar</Badge>}{s.checkKey && <Badge tone="accent">Se chequea en tu video</Badge>}</div>
                      <p className="mt-1.5 max-w-prose text-sm text-muted">{s.description}</p>
                      <p className="mt-1.5 max-w-prose text-sm"><span className="font-medium">Peso. </span><span className="text-muted">{s.weightNote}</span></p>
                      <Provenance className="mt-3" sourceName={s.sourceName} sourceUrl={s.sourceUrl} reliability={s.reliability} verifiedAt={s.verifiedAt} basis={signalBasis(s.verification)} kind="signal" extra={s.effectiveFrom ? `Vigente desde ${longDate(s.effectiveFrom)}` : undefined} />
                    </li>
                  ))}
                </ul>
              </Section>
            );
          })}
          <Section title="Historial de cambios">
            {changes.length ? <ul className="divide-y border-y">{changes.map((c) => <ChangeItem key={c.id} change={c} obsoleteTitles={c.obsoleteTitles} />)}</ul> : <EmptyState icon={FileClock} title="Sin cambios registrados">Cuando una fuente publique o modifique un documento, la novedad aparece acá con su fecha y su enlace.</EmptyState>}
          </Section>
          {retired.length > 0 && <Section title="Señales retiradas"><ul className="space-y-2 text-sm text-muted">{retired.map((s) => <li key={s.id}><s>{s.title}</s>{s.obsoleteAt && ` · desde el ${longDate(s.obsoleteAt)}`}</li>)}</ul></Section>}
        </div>
        <aside className="lg:sticky lg:top-10">
          <h2 className="text-[17px] font-semibold">Scoring vigente</h2>
          {version ? <><p className="mt-2 text-sm">{PLATFORMS[platform].label} Scoring v{version.version}</p>{version.activatedAt && <p className="text-[13px] text-faint">Desde el {longDate(version.activatedAt)}</p>}<p className="mt-3 text-sm text-muted">{version.changelog}</p></> : <p className="mt-2 text-sm text-muted">Sin versión activa.</p>}
          <p className="mt-4 text-[13px] text-faint">Los criterios no cambian solos: cada versión nueva la revisa y la activa una persona.</p>
        </aside>
      </div>
    </>
  );
}
