import { MapPin } from "lucide-react";
import Link from "next/link";
import { Badge } from "@/components/ui/display";
import { CONTENT_CATEGORIES, GLOBAL_MARKET, TREND_CATEGORIES, TREND_PLATFORMS, marketLabel } from "@/lib/domain";
import { number } from "@/lib/utils";
import type { TrendRow } from "@/server/services/intelligence";
import { Provenance, StateBadge } from "./provenance";

const SATURATION = { low: "Saturación baja", medium: "Saturación media", high: "Saturación alta" } as const;

export function TrendCard({ trend: t, children }: { trend: TrendRow; children?: React.ReactNode }) {
  const growth = t.evidence.growthPerDayPct;
  return (
    <article className="card flex min-w-0 flex-col p-5">
      <div className="flex flex-wrap items-center gap-1.5"><StateBadge state={t.state} />{t.saturation.level && <Badge title={t.saturation.explanation}>{SATURATION[t.saturation.level]}</Badge>}</div>
      <h3 className="mt-3 text-[17px] leading-snug font-semibold break-words"><Link href={`/intelligence/trends/${t.id}`} className="underline-offset-4 hover:underline">{t.name}</Link></h3>
      <p className="mt-1 text-[13px] text-faint">{TREND_CATEGORIES[t.category]} · {TREND_PLATFORMS[t.platform]}</p>
      <p className="mt-3 line-clamp-3 text-sm text-muted">{t.description}</p>
      {growth !== null && <p className="mt-3 text-sm"><span className="font-medium tabular-nums">{growth > 0 ? "+" : ""}{number(growth, 1)}% por día</span> <span className="text-faint">en {t.evidence.observations} mediciones</span></p>}
      {children}
      <div className="mt-auto pt-4">
        <p className="mb-2.5 flex items-start gap-2 text-[13px] text-faint"><MapPin className="mt-0.5 size-3.5 shrink-0" aria-hidden /><span>{t.country === GLOBAL_MARKET ? "Global, no medida en tu mercado" : marketLabel(t.country)}{t.city && `, ${t.city}`}{t.niches.length > 0 && ` · ${t.niches.slice(0, 3).map((n) => CONTENT_CATEGORIES[n]).join(", ")}`}</span></p>
        <Provenance className="border-t pt-3" sourceName={t.sourceName} sourceUrl={t.sourceUrl} reliability={t.reliability} verifiedAt={t.lastVerifiedAt} kind={t.category} />
      </div>
    </article>
  );
}
