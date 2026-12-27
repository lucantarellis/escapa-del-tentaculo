import type { Metadata } from "next";
import { DraftEditor, NewDraft } from "@/components/admin/controls";
import { Badge, PageHeader, Section } from "@/components/ui/display";
import { EVALUATED_CATEGORIES, PLATFORMS, SCORE_CATEGORIES, type EvaluatedCategory } from "@/lib/domain";
import { longDate, number } from "@/lib/utils";
import { requireAdmin } from "@/server/auth";
import { db } from "@/server/db";

export const metadata: Metadata = { title: "Versiones de scoring" };

export default async function ScoringPage() {
  await requireAdmin();
  const [versions, signals] = await Promise.all([db().query.scoringVersions.findMany({ orderBy: (v, { desc }) => desc(v.createdAt) }), db().query.platformSignals.findMany({ columns: { id: true, title: true, sourceName: true } })]);
  const active = versions.filter((v) => v.status === "active"), drafts = versions.filter((v) => v.status === "draft"), archived = versions.filter((v) => v.status === "archived");
  const name = (v: (typeof versions)[number]) => `${PLATFORMS[v.platform].label} Scoring v${v.version}`;
  const basis = (v: (typeof versions)[number]) => signals.filter((s) => v.signalIds.includes(s.id));
  return (
    <>
      <PageHeader title="Versiones de scoring" lead="Cuánto pesa cada categoría en cada plataforma. Cada cambio es una versión nueva, con su fecha, su motivo y sus fuentes." actions={<NewDraft active={active.map((v) => v.platform)} />} />
      {drafts.length > 0 && (
        <Section title="Borradores" className="mb-14">
          <div className="space-y-4">
            {drafts.map((v) => {
              const current = active.find((a) => a.platform === v.platform);
              return (
                <article key={v.id} className="card p-5 sm:p-6">
                  <h3 className="mb-4 text-lg font-semibold">{name(v)}</h3>
                  {basis(v).length > 0 && <p className="mb-4 text-[13px] text-muted">Surge de: {basis(v).map((s) => `${s.title} (${s.sourceName})`).join(", ")}.</p>}
                  <DraftEditor id={v.id} label={name(v)} base={v.weights.base} active={(current?.weights.base ?? v.weights.base) as Record<EvaluatedCategory, number>} changelog={v.changelog} />
                </article>
              );
            })}
          </div>
        </Section>
      )}
      <Section title="Vigentes">
        <div className="card relative overflow-x-auto">
          <table className="w-full min-w-[640px] text-left text-sm">
            <thead className="border-b text-[13px] text-faint"><tr><th scope="col" className="px-5 py-3 font-normal">Categoría</th>{active.map((v) => <th key={v.id} scope="col" className="px-4 text-right font-normal">{PLATFORMS[v.platform].label}<span className="block">v{v.version}</span></th>)}</tr></thead>
            <tbody>{EVALUATED_CATEGORIES.map((k) => <tr key={k} className="border-b last:border-0"><th scope="row" className="px-5 py-2.5 font-normal">{SCORE_CATEGORIES[k].label}</th>{active.map((v) => <td key={v.id} className="px-4 text-right tabular-nums">{number(v.weights.base[k], 1)}%</td>)}</tr>)}</tbody>
          </table>
        </div>
        <p className="mt-3 text-[13px] text-faint">Son los pesos de VIRAL LAB, no los del algoritmo de cada plataforma. El objetivo y la categoría del video los ajustan después, y lo que no corresponde al contenido se reparte entre el resto.</p>
      </Section>
      <Section title="Historial" className="mt-14">
        <ul className="divide-y border-y text-sm">
          {[...active, ...archived].map((v) => (
            <li key={v.id} className="grid gap-x-8 gap-y-1 py-4 sm:grid-cols-[230px_minmax(0,1fr)]">
              <div><p className="font-medium">{name(v)} {v.status === "active" && <Badge tone="positive">Vigente</Badge>}</p><p className="text-[13px] text-faint">{v.activatedAt ? longDate(v.activatedAt) : "Sin activar"}</p></div>
              <div className="text-muted"><p>{v.changelog}</p>{v.changedCategories.length > 0 && <p className="mt-1 text-[13px]">Categorías modificadas: {v.changedCategories.map((k) => SCORE_CATEGORIES[k as EvaluatedCategory].label).join(", ")}.</p>}{basis(v).length > 0 && <p className="mt-1 text-[13px]">Fuentes: {[...new Set(basis(v).map((s) => s.sourceName))].join(", ")}.</p>}</div>
            </li>
          ))}
        </ul>
      </Section>
    </>
  );
}
