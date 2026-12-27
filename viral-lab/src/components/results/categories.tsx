"use client";

import { ChevronDown, Ruler } from "lucide-react";
import { Accordion } from "radix-ui";
import { Badge } from "@/components/ui/display";
import { ScoreBar } from "@/components/video/score";
import { CONFIDENCE, SCORE_CATEGORIES, SCORE_CATEGORY_KEYS } from "@/lib/domain";
import type { AnalysisResult, CategoryCriterion } from "@/lib/types";
import { cn, number } from "@/lib/utils";
import type { AnalysisDetail } from "@/server/services/analyses";
import { Timestamps } from "./player";

const RATING = ["Muy flojo", "Flojo", "Correcto", "Bueno", "Muy bueno"];

export function Categories({ categories, result }: { categories: AnalysisDetail["categories"]; result: AnalysisResult }) {
  const byKey = new Map(categories.map((c) => [c.key, c]));
  return (
    <Accordion.Root type="multiple" className="card divide-y overflow-hidden">
      {SCORE_CATEGORY_KEYS.flatMap((key) => {
        const c = byKey.get(key);
        if (!c) return [];
        const info = SCORE_CATEGORIES[key];
        const performance = key === "performance";
        return [
          <Accordion.Item key={key} value={key}>
            <Accordion.Header asChild>
              <h3 className="font-sans tracking-normal">
                <Accordion.Trigger className="group grid w-full grid-cols-[minmax(0,1fr)_auto_20px] items-center gap-x-4 gap-y-2 px-4 py-4 text-left hover:bg-sunken/60 sm:grid-cols-[minmax(0,1fr)_160px_44px_20px] sm:px-6">
                  <span><span className="block text-[15px] font-medium">{info.label}</span><span className="block text-[13px] font-normal text-faint">{c.applicable || performance ? info.question : c.notApplicableReason}</span></span>
                  <ScoreBar score={c.score} className="max-sm:order-4 max-sm:col-span-3" />
                  <span className="text-right text-[15px] font-medium tabular-nums">{c.score ?? <span className="font-normal text-faint">N/A</span>}</span>
                  <ChevronDown className="size-4 text-faint transition-transform group-data-[state=open]:rotate-180" aria-hidden />
                </Accordion.Trigger>
              </h3>
            </Accordion.Header>
            <Accordion.Content className="border-t bg-sunken/40 px-4 py-5 sm:px-6">
              {performance ? <Performance result={result} /> : (
                <>
                  <div className="flex flex-wrap items-center gap-2 text-[13px] text-faint">
                    {c.weight > 0 && <span>Pesa {number(c.weight, 1)}% del score</span>}
                    {c.applicable && <Badge>Confianza {CONFIDENCE[c.confidence].toLowerCase()}</Badge>}
                  </div>
                  {c.summary && <p className="mt-3 max-w-prose text-[15px]">{c.summary}</p>}
                  {(key === "hook_visual" || key === "hook_script") && result.hookSynergy.explanation && (
                    <p className="mt-3 max-w-prose text-sm text-muted"><span className="font-medium text-ink">Imagen y guion juntos. </span>{result.hookSynergy.explanation}</p>
                  )}
                  <div className="mt-4 grid gap-6 lg:grid-cols-2">
                    <List title="Fortalezas" items={c.strengths} /><List title="Debilidades" items={c.weaknesses} />
                  </div>
                  {c.criteria.length > 0 && <Criteria items={c.criteria} />}
                </>
              )}
            </Accordion.Content>
          </Accordion.Item>,
        ];
      })}
    </Accordion.Root>
  );
}

function List({ title, items }: { title: string; items: string[] }) {
  if (!items.length) return null;
  return <div><h4 className="mb-1.5 text-sm font-medium">{title}</h4><ul className="list-disc space-y-1 pl-4 text-sm text-muted marker:text-line-strong">{items.map((i) => <li key={i}>{i}</li>)}</ul></div>;
}

function Criteria({ items }: { items: CategoryCriterion[] }) {
  const rated = items.filter((i) => i.rating !== null), skipped = items.filter((i) => i.rating === null);
  return (
    <div className="mt-5">
      <h4 className="mb-1 text-sm font-medium">Criterio por criterio</h4>
      <ul className="divide-y">
        {rated.map((i) => (
          <li key={i.key} className="grid gap-x-5 gap-y-1 py-3 text-sm sm:grid-cols-[190px_minmax(0,1fr)]">
            <div>
              <p className="font-medium">{i.label}</p>
              <p className="mt-0.5 flex items-center gap-2 text-[13px] text-faint"><Dots value={i.rating!} />{RATING[i.rating!]}</p>
            </div>
            <div className="text-muted">
              {i.evidence} <Timestamps times={i.timestamps} />
              {i.source === "measured" && <span className="ml-1 inline-flex items-center gap-1 text-[13px] whitespace-nowrap text-faint"><Ruler className="size-3" aria-hidden />medido en el archivo</span>}
            </div>
          </li>
        ))}
      </ul>
      {skipped.length > 0 && <p className="mt-2 text-[13px] text-faint">Sin evaluar por falta de evidencia o porque no corresponde: {skipped.map((s) => s.label.toLowerCase()).join(", ")}.</p>}
    </div>
  );
}

const Dots = ({ value }: { value: number }) => <span className="flex gap-0.5" aria-hidden>{[1, 2, 3, 4].map((n) => <span key={n} className={cn("size-1.5 rounded-full", n <= value ? "bg-accent" : "bg-line-strong")} />)}</span>;

function Performance({ result }: { result: AnalysisResult }) {
  const { performance: p } = result;
  return (
    <>
      <p className="text-[15px] font-medium">{p.label}</p>
      {p.statement && <p className="mt-2 max-w-prose text-[15px]">{p.statement}</p>}
      <div className="mt-4 grid gap-6 lg:grid-cols-2"><List title="A favor" items={p.drivers} /><List title="Riesgos" items={p.risks} /></div>
      <p className="mt-4 max-w-prose text-[13px] text-faint">Se deriva de las otras once categorías y no suma al score general. El rendimiento depende también de la cuenta, el momento y la audiencia, que ningún análisis previo puede conocer.</p>
    </>
  );
}
