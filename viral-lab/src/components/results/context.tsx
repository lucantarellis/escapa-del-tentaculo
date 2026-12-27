import { CircleAlert, CircleCheck, CircleHelp, CircleX, Lightbulb, type LucideIcon } from "lucide-react";
import Link from "next/link";
import { Provenance, StateBadge, signalBasis } from "@/components/intelligence/provenance";
import { Badge, EmptyState, type Tone } from "@/components/ui/display";
import { PLATFORMS, TREND_CATEGORIES, TREND_PLATFORMS, marketLabel, type TrendCategory } from "@/lib/domain";
import type { AnalysisResult, EligibilityCheck, KnowledgeSnapshot, PriorityItem, TrendMatch } from "@/lib/types";
import { cn, shortDate } from "@/lib/utils";
import { Timestamps } from "./player";

const EFFORT = { low: "Poco trabajo", medium: "Trabajo medio", high: "Bastante trabajo" } as const;
const PRIORITY: Record<PriorityItem["priority"], { label: string; tone: Tone }> = { high: { label: "Prioridad alta", tone: "danger" }, medium: { label: "Prioridad media", tone: "warning" }, low: { label: "Prioridad baja", tone: "neutral" } };

export function Priorities({ items, knowledge }: { items: PriorityItem[]; knowledge: KnowledgeSnapshot | null }) {
  const signals = new Map(knowledge?.signals.map((s) => [s.id, s]));
  if (!items.length) return <p className="text-sm text-muted">No apareció ningún cambio que valga la pena priorizar.</p>;
  return (
    <ol className="card divide-y">
      {items.map((p, i) => {
        const backed = p.signalIds.flatMap((id) => signals.get(id) ?? []);
        return (
          <li key={p.title} className="grid grid-cols-[28px_minmax(0,1fr)] gap-x-3 px-4 py-5 sm:px-6">
            <span className="font-display text-lg leading-6 font-semibold text-faint tabular-nums">{i + 1}</span>
            <div>
              <div className="flex flex-wrap items-center gap-2"><h3 className="mr-1 font-sans text-[15px] font-medium tracking-normal">{p.title}</h3><Badge tone={PRIORITY[p.priority].tone}>{PRIORITY[p.priority].label}</Badge><Badge>{EFFORT[p.effort]}</Badge><Timestamps times={p.timestamps} /></div>
              <p className="mt-1.5 max-w-prose text-sm text-muted">{p.detail}</p>
              {backed.map((s) => (
                <div key={s.id} className="mt-3 border-l-2 border-lilac pl-3">
                  <p className="text-[13px]"><span className="font-medium">{PLATFORMS[s.platform].label}: {s.title}.</span> <span className="text-muted">{s.description}</span></p>
                  <Provenance className="mt-1.5" sourceName={s.sourceName} sourceUrl={s.sourceUrl} reliability={s.reliability} verifiedAt={s.verifiedAt} basis={signalBasis(s.verification)} kind="signal" />
                </div>
              ))}
            </div>
          </li>
        );
      })}
    </ol>
  );
}

const CHECK: Record<EligibilityCheck["status"], { icon: LucideIcon; className: string; label: string }> = {
  pass: { icon: CircleCheck, className: "text-positive-ink", label: "Cumple" }, warn: { icon: CircleAlert, className: "text-warning-ink", label: "Atención" },
  fail: { icon: CircleX, className: "text-danger-ink", label: "No cumple" }, unknown: { icon: CircleHelp, className: "text-faint", label: "Sin revisar" },
};

export function PlatformChecks({ checks, knowledge, wide }: { checks: EligibilityCheck[]; knowledge: KnowledgeSnapshot | null; wide?: boolean }) {
  const signals = new Map(knowledge?.signals.map((s) => [s.id, s]));
  if (!checks.length) return <p className="text-sm text-muted">No hay criterios vigentes con chequeo automático para esta plataforma.</p>;
  const order = { fail: 0, warn: 1, unknown: 2, pass: 3 };
  return (
    <ul className={cn("card", wide ? "grid gap-px overflow-hidden bg-line lg:grid-cols-2" : "divide-y")}>
      {[...checks].sort((a, b) => order[a.status] - order[b.status]).map((c) => {
        const ui = CHECK[c.status], s = c.signalId ? signals.get(c.signalId) : undefined;
        return (
          <li key={`${c.platform}-${c.key}`} className={cn("flex gap-3 px-4 py-3.5 text-sm sm:px-5", wide && "bg-surface lg:last:odd:col-span-2")}>
            <ui.icon className={`mt-0.5 size-4 shrink-0 ${ui.className}`} aria-label={ui.label} />
            <div className="min-w-0">
              <p><span className="font-medium">{c.label}</span> <span className="text-faint">· {PLATFORMS[c.platform].label}</span></p>
              <p className="text-muted">{c.detail}</p>
              {s && <Provenance className="mt-1.5" sourceName={s.sourceName} sourceUrl={s.sourceUrl} reliability={s.reliability} verifiedAt={s.verifiedAt} basis={signalBasis(s.verification)} kind="signal" />}
            </div>
          </li>
        );
      })}
    </ul>
  );
}

const FIT: Record<TrendMatch["compatibility"], { label: string; tone: Tone }> = { high: { label: "Compatibilidad alta", tone: "positive" }, medium: { label: "Compatibilidad media", tone: "accent" }, low: { label: "Compatibilidad baja", tone: "neutral" } };

export function TrendMatches({ result, knowledge, market }: { result: AnalysisResult; knowledge: KnowledgeSnapshot | null; market: string }) {
  if (!result.trendMatches.length) {
    const none = result.dimensions.trends === "no_data";
    return (
      <EmptyState icon={Lightbulb} title={none ? "No había tendencias vigentes para comparar" : "Ninguna tendencia encaja con este video"}
        action={<Link href="/intelligence/trending" className="text-sm text-accent-ink underline-offset-4 hover:underline">Ver el estado de las fuentes</Link>}>
        {none ? "Al momento del análisis no había datos recientes de tu mercado. No completamos ese hueco con suposiciones." : `Comparamos tu video con ${knowledge?.trendsConsidered ?? 0} tendencias y no forzamos ninguna.`}
      </EmptyState>
    );
  }
  return (
    <div className="grid items-start gap-3">
      {result.trendMatches.map((t) => (
        <article key={t.trendId} className="card p-4 sm:p-5">
          <div className="flex flex-wrap items-center gap-2"><h3 className="mr-1 font-sans text-[15px] font-medium tracking-normal"><Link href={`/intelligence/trends/${t.trendId}`} className="underline-offset-4 hover:underline">{t.name}</Link></h3><Badge tone={FIT[t.compatibility].tone}>{FIT[t.compatibility].label}</Badge><StateBadge state={t.state} /></div>
          <p className="mt-1 text-[13px] text-faint">{TREND_CATEGORIES[t.category as TrendCategory] ?? t.category} · {TREND_PLATFORMS[t.platform]} · {marketLabel(t.country)}{t.country !== market && t.country !== "GLOBAL" ? " (otro mercado)" : ""}</p>
          {t.howToApply && <p className="mt-3 max-w-prose text-sm"><span className="font-medium">Cómo aplicarla. </span>{t.howToApply}</p>}
          <details className="group mt-3 text-sm">
            <summary className="list-none text-accent-ink underline-offset-4 hover:underline [&::-webkit-details-marker]:hidden">Por qué me lo recomendás?</summary>
            <div className="mt-2 max-w-prose space-y-2 text-muted">
              <ul className="list-disc space-y-1 pl-4 marker:text-line-strong">{t.reasons.map((r) => <li key={r}>{r}</li>)}</ul>
              <p><span className="font-medium text-ink">En qué se basa su estado. </span>{t.stateExplanation}</p>
            </div>
          </details>
          {t.warnings.length > 0 && <ul className="mt-3 space-y-1 text-[13px] text-warning-ink">{t.warnings.map((w) => <li key={w} className="flex gap-1.5"><CircleAlert className="mt-0.5 size-3.5 shrink-0" aria-hidden />{w}</li>)}</ul>}
          <Provenance className="mt-3 border-t pt-3" sourceName={t.sourceName} sourceUrl={t.sourceUrl} reliability={t.reliability} verifiedAt={t.lastVerifiedAt} kind={t.category as TrendCategory} />
        </article>
      ))}
      {knowledge?.trendsLastUpdate && <p className="text-[13px] text-faint">Se compararon {knowledge.trendsConsidered} tendencias. Último dato recibido el {shortDate(knowledge.trendsLastUpdate)}.</p>}
    </div>
  );
}
