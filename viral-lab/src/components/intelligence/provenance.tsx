import { ArrowUpRight, CircleAlert, Clock3 } from "lucide-react";
import { Badge, type Tone } from "@/components/ui/display";
import { RELIABILITY, TREND_STATES, type Reliability, type TrendCategory, type TrendState } from "@/lib/domain";
import { freshness } from "@/lib/freshness";
import { cn, safeHref } from "@/lib/utils";

const RELIABILITY_TONE: Record<Reliability, Tone> = { official: "positive", secondary: "accent", observation: "neutral", hypothesis: "warning" };
export const ReliabilityBadge = ({ value }: { value: Reliability }) => <Badge tone={RELIABILITY_TONE[value]} title={RELIABILITY[value].description}>{RELIABILITY[value].label}</Badge>;

const STATE_TONE: Record<TrendState, Tone> = { emerging: "accent", growing: "positive", popular: "neutral", saturated: "warning", declining: "danger" };
export function StateBadge({ state }: { state: string | null }) {
  const known = state && state in TREND_STATES ? (state as TrendState) : null;
  return known ? <Badge tone={STATE_TONE[known]}>{TREND_STATES[known]}</Badge> : <Badge title="Faltan mediciones para clasificarla.">Sin clasificar</Badge>;
}

/** `extract`: se leyó un extracto y nadie abrió el documento todavía. No se puede llamar "verificado". */
const BASIS = { verified: "verificado", extract: "consultado", detected: "detectado" } as const;
export const signalBasis = (verification: string) => (verification === "search_extract" ? "extract" : "verified") as keyof typeof BASIS;

/** Fuente, confianza y antigüedad. Acompaña a toda recomendación dinámica. */
export function Provenance({ sourceName, sourceUrl, reliability, verifiedAt, kind, basis = "verified", extra, className }: {
  sourceName: string; sourceUrl: string; reliability: Reliability; verifiedAt: Date | string; kind: TrendCategory | "signal"; basis?: keyof typeof BASIS; extra?: string; className?: string;
}) {
  const age = freshness(verifiedAt, kind, undefined, BASIS[basis]);
  return (
    <div className={cn("text-[13px] text-faint", className)}>
      <div className="flex flex-wrap items-center gap-x-3 gap-y-1.5">
        <ReliabilityBadge value={reliability} />
        <a href={safeHref(sourceUrl)} target="_blank" rel="noreferrer noopener" className="inline-flex max-w-full min-w-0 items-center gap-1 text-muted underline-offset-4 hover:text-ink hover:underline"><span className="truncate">{sourceName}</span><ArrowUpRight className="size-3.5 shrink-0" aria-hidden /></a>
        <span className={cn("inline-flex items-center gap-1", age.level === "stale" && "text-warning-ink")}><Clock3 className="size-3.5" aria-hidden /><span>{age.label}{basis === "extract" && <span className="text-warning-ink" title="Se tomó de un extracto del documento oficial. Falta que una persona lo abra y lo confirme.">, sin confirmar</span>}</span></span>
        {extra && <span>{extra}</span>}
      </div>
      {age.level === "stale" && <p className="mt-1.5 flex items-start gap-1.5 text-warning-ink"><CircleAlert className="mt-0.5 size-3.5 shrink-0" aria-hidden />{age.warning}</p>}
    </div>
  );
}
