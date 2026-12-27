import { Badge, type Tone } from "@/components/ui/display";
import { TREND_PLATFORMS, type TrendPlatform } from "@/lib/domain";
import { longDate } from "@/lib/utils";
import type { ChangeRow } from "@/server/services/intelligence";
import { Provenance } from "./provenance";

export const CHANGE_STATUS: Record<ChangeRow["status"], { label: string; tone: Tone }> = { pending: { label: "En revisión", tone: "warning" }, approved: { label: "Confirmado", tone: "positive" }, rejected: { label: "Descartado", tone: "neutral" }, obsolete: { label: "Obsoleto", tone: "neutral" } };
export const platformName = (p: string) => (p === "all" ? "Varias plataformas" : TREND_PLATFORMS[p as TrendPlatform] ?? p);

/** Qué cambió, cuándo, quién lo confirma, qué queda viejo y cómo se adapta VIRAL LAB. */
export function ChangeItem({ change: c, obsoleteTitles = [] }: { change: ChangeRow; obsoleteTitles?: string[] }) {
  return (
    <li className="grid gap-x-8 gap-y-2 py-5 sm:grid-cols-[150px_minmax(0,1fr)]">
      <div className="text-[13px] text-faint"><p>{longDate(c.detectedAt)}</p><p>{platformName(c.platform)}</p></div>
      <div className="min-w-0">
        <div className="flex flex-wrap items-center gap-2"><h3 className="mr-1 text-base font-semibold">{c.title}</h3><Badge tone={CHANGE_STATUS[c.status].tone}>{CHANGE_STATUS[c.status].label}</Badge>{c.importance === "high" && <Badge tone="danger">Importante</Badge>}</div>
        <p className="mt-1.5 max-w-prose text-sm text-muted">{c.summary}</p>
        {(obsoleteTitles.length > 0 || c.proposal?.adaptation) && (
          <dl className="mt-3 max-w-prose space-y-2 text-sm">
            {obsoleteTitles.length > 0 && <div><dt className="inline font-medium">Puede quedar obsoleto: </dt><dd className="inline text-muted">{obsoleteTitles.join(", ")}.</dd></div>}
            {c.proposal?.adaptation && <div><dt className="inline font-medium">Cómo se adapta VIRAL LAB: </dt><dd className="inline text-muted">{c.proposal.adaptation}{c.status === "pending" && " Es una propuesta de IA y no se aplica hasta que alguien la apruebe."}</dd></div>}
          </dl>
        )}
        <Provenance className="mt-3" sourceName={c.sourceName} sourceUrl={c.sourceUrl} reliability={c.reliability} verifiedAt={c.detectedAt} basis="detected" kind="signal" extra={c.publishedAt ? `Publicado el ${longDate(c.publishedAt)}` : undefined} />
      </div>
    </li>
  );
}
