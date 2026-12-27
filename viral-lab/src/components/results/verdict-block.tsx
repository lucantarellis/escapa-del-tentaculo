import type { ReactNode } from "react";
import { Hint } from "@/components/ui/overlay";
import { Badge } from "@/components/ui/display";
import { ScoreScale } from "@/components/video/score";
import { CONFIDENCE, SCORE_CATEGORIES } from "@/lib/domain";
import { plural } from "@/lib/utils";
import type { AnalysisDetail } from "@/server/services/analyses";

const TRENDS = { high: "Alta", medium: "Media", low: "Baja", none: "Ninguna compatible", no_data: "Sin datos vigentes" } as const;

export function VerdictBlock({ analysis }: { analysis: AnalysisDetail }) {
  const { result, score, scoreLow, scoreHigh, confidence } = analysis;
  if (!result || score === null) return null;
  const { technical, creative, platform, trends } = result.dimensions;
  const issues = platform.fail + platform.warn;
  const strengths = pick(analysis, "strengths"), weaknesses = pick(analysis, "weaknesses");
  return (
    <div className="card">
      <div className="grid gap-x-12 gap-y-6 p-5 sm:p-8 lg:grid-cols-[minmax(0,5fr)_minmax(0,7fr)]">
        <div>
          <div className="flex items-baseline gap-3">
            <span className="font-display text-[72px] leading-none font-semibold tracking-[-0.05em] tabular-nums">{score}</span>
            <span className="text-muted"><span className="block font-display text-lg font-semibold text-ink">{result.level}</span>entre {scoreLow} y {scoreHigh}</span>
          </div>
          <div className="mt-6"><ScoreScale score={score} low={scoreLow!} high={scoreHigh!} /></div>
          <p className="mt-4 flex items-center gap-2 text-[13px] text-faint">Confianza {CONFIDENCE[confidence ?? "low"].toLowerCase()}
            <Hint label="Qué significa el rango">El rango muestra cuánto podría moverse el score según la confianza de cada categoría. Mide cómo está construido el video. No es la probabilidad de que se haga viral.</Hint>
          </p>
        </div>
        <div>
          <p className="text-[17px] leading-relaxed">{result.summary}</p>
          <div className="mt-6 grid gap-6 sm:grid-cols-2">
            <Points title="Lo que funciona" items={strengths} tone="positive" />
            <Points title="Lo que lo perjudica" items={weaknesses} tone="danger" />
          </div>
        </div>
      </div>
      <dl className="grid grid-cols-2 border-t text-sm sm:grid-cols-3 lg:grid-cols-5 [&>div]:border-line [&>div]:p-4 sm:[&>div]:px-5 lg:[&>div+div]:border-l max-lg:[&>div]:border-b">
        <Dimension label="Calidad técnica" value={technical === null ? "Sin datos" : `${technical}/100`} hint="Imagen, audio, subtítulos." />
        <Dimension label="Calidad creativa" value={creative === null ? "Sin datos" : `${creative}/100`} hint="Hook, ritmo, historia, identidad." />
        <Dimension label="Recomendaciones de plataforma" value={!platform.pass && !issues ? "Sin datos" : issues ? plural(issues, "punto a revisar", "puntos a revisar") : "Cumple"} hint={plural(platform.pass, "chequeo aprobado", "chequeos aprobados")} />
        <Dimension label="Compatibilidad con tendencias" value={TRENDS[trends]} hint="Según lo vigente en tu mercado." />
        <Dimension label="Rendimiento real" value={analysis.publications.length ? "Cargado" : "Todavía no"} hint={analysis.publications.length ? "Lo ves en Estadísticas." : "Se carga después de publicar."} />
      </dl>
    </div>
  );
}

/** Lo más pesado primero: un acierto en el hook dice más que uno en subtítulos. */
function pick(analysis: AnalysisDetail, field: "strengths" | "weaknesses") {
  return [...analysis.categories].sort((a, b) => b.weight - a.weight).flatMap((c) => (c[field][0] ? [{ text: c[field][0], category: SCORE_CATEGORIES[c.key].label, score: c.score ?? 50 }] : []))
    .sort((a, b) => (field === "strengths" ? b.score - a.score : a.score - b.score)).slice(0, 3);
}

function Points({ title, items, tone }: { title: string; items: { text: string; category: string }[]; tone: "positive" | "danger" }) {
  return (
    <div>
      <h3 className="mb-2 font-sans text-sm font-medium">{title}</h3>
      {items.length ? <ul className="space-y-2.5 text-sm">{items.map((i) => <li key={i.category} className="space-y-1"><Badge tone={tone}>{i.category}</Badge><p className="text-muted">{i.text}</p></li>)}</ul> : <p className="text-sm text-faint">Nada destacado.</p>}
    </div>
  );
}

function Dimension({ label, value, hint }: { label: string; value: ReactNode; hint: string }) {
  return <div className="flex flex-col"><dt className="text-[13px] text-faint">{label}</dt><dd className="mt-1 font-medium">{value}</dd><dd className="mt-auto pt-1 text-[13px] text-faint">{hint}</dd></div>;
}
