import { ArrowUpRight, RefreshCw } from "lucide-react";
import type { Metadata } from "next";
import { ActionButton } from "@/components/admin/action";
import { SourceSwitch } from "@/components/admin/controls";
import { ManualChangeDialog, SourceDialog } from "@/components/admin/forms";
import { ADAPTERS, SOURCE_TYPES } from "@/components/admin/labels";
import { platformName } from "@/components/intelligence/change";
import { ReliabilityBadge } from "@/components/intelligence/provenance";
import { Badge, PageHeader, type Tone } from "@/components/ui/display";
import { cn, safeHref, timeAgo } from "@/lib/utils";
import { requireAdmin } from "@/server/auth";
import { db } from "@/server/db";
import { QUEUES } from "@/server/queue/jobs";

export const metadata: Metadata = { title: "Fuentes" };
const AVAILABILITY: Record<string, { label: string; tone: Tone }> = { ok: { label: "Responde", tone: "positive" }, unknown: { label: "Sin consultar", tone: "neutral" }, error: { label: "Con errores", tone: "danger" }, blocked: { label: "No permite lectura automática", tone: "warning" }, manual: { label: "Carga manual", tone: "neutral" } };

export default async function SourcesPage() {
  await requireAdmin();
  const sources = await db().query.sources.findMany({ orderBy: (s, { asc }) => [asc(s.platform), asc(s.name)] });
  return (
    <>
      <PageHeader title="Fuentes" lead="Documentos y publicaciones que el motor revisa. Respeta robots.txt y no usa accesos privados." actions={<SourceDialog />} />
      <ul className="divide-y border-y">
        {sources.map((s) => (
          <li key={s.id} className={cn("grid items-start gap-x-8 gap-y-3 py-5 lg:grid-cols-[minmax(0,1fr)_auto]", !s.enabled && "opacity-60")}>
            <div className="min-w-0">
              <div className="flex flex-wrap items-center gap-2"><h2 className="text-base font-semibold"><a href={safeHref(s.url)} target="_blank" rel="noreferrer noopener" className="inline-flex items-center gap-1 underline-offset-4 hover:underline">{s.name}<ArrowUpRight className="size-3.5 text-faint" aria-hidden /></a></h2><Badge tone={AVAILABILITY[s.availability].tone}>{AVAILABILITY[s.availability].label}</Badge><ReliabilityBadge value={s.reliability} /></div>
              <p className="mt-1 text-[13px] text-faint">{platformName(s.platform)} · {SOURCE_TYPES[s.type]} · {ADAPTERS[s.adapter]} · {s.lastCheckedAt ? `consultada ${timeAgo(s.lastCheckedAt)}` : "nunca consultada"}{s.lastChangedAt && ` · último cambio ${timeAgo(s.lastChangedAt)}`}</p>
              {s.lastError && <p className="mt-1.5 text-[13px] text-danger-ink">{s.lastError}{s.consecutiveErrors > 1 && ` (${s.consecutiveErrors} veces seguidas)`}</p>}
              {s.notes && <p className="mt-1.5 max-w-prose text-[13px] text-muted">{s.notes}</p>}
            </div>
            <div className="flex flex-wrap items-center gap-2">
              {s.adapter !== "manual" && s.enabled && <ActionButton path={`/admin/jobs/${QUEUES.sourcesSync}`} body={{ sourceId: s.id }} success="Consulta en curso. Actualizá en unos segundos."><RefreshCw />Consultar</ActionButton>}
              <ManualChangeDialog sourceId={s.id} sourceName={s.name} url={s.url} />
              <SourceDialog source={{ id: s.id, name: s.name, url: s.url, platform: s.platform, type: s.type, reliability: s.reliability, adapter: s.adapter, notes: s.notes }} />
              <SourceSwitch id={s.id} name={s.name} enabled={s.enabled} />
            </div>
          </li>
        ))}
      </ul>
    </>
  );
}
