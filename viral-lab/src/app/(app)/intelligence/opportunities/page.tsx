import { Compass, UserRound } from "lucide-react";
import type { Metadata } from "next";
import Link from "next/link";
import { TrendCard } from "@/components/intelligence/trend-card";
import { Button } from "@/components/ui/button";
import { EmptyState, PageHeader } from "@/components/ui/display";
import { requireUser } from "@/server/auth";
import { opportunities } from "@/server/services/intelligence";

export const metadata: Metadata = { title: "Opportunity Finder" };

export default async function OpportunitiesPage() {
  const user = await requireUser();
  const { reason, items } = await opportunities(user.id);
  return (
    <>
      <PageHeader title="Opportunity Finder" lead="Tendencias que crecen, tienen poca saturación, encajan con tu perfil y todavía no trabajaste en tus videos." />
      {reason === "no_profile" && <EmptyState icon={UserRound} title="Necesitamos saber de qué tratan tus videos" action={<Button asChild><Link href="/profile">Completar mi perfil</Link></Button>}>Elegí tus categorías en el perfil creativo. Sin eso cualquier oportunidad sería una apuesta al azar.</EmptyState>}
      {reason === "no_data" && <EmptyState icon={Compass} title="Hoy no hay ninguna oportunidad que cumpla todo" action={<Button asChild variant="secondary"><Link href="/intelligence/trending">Ver las tendencias disponibles</Link></Button>}>Para aparecer acá una tendencia necesita al menos tres mediciones en más de 48 horas, crecimiento sostenido y saturación baja en tu nicho. Te avisamos cuando surja una.</EmptyState>}
      {items.length > 0 && (
        <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-3">
          {items.map(({ trend, match }) => (
            <TrendCard key={trend.id} trend={trend}>
              <details className="mt-3 text-sm"><summary className="list-none text-accent-ink underline-offset-4 hover:underline">Por qué me lo recomendás?</summary><ul className="mt-2 list-disc space-y-1 pl-4 text-muted marker:text-line-strong">{match.reasons.map((r) => <li key={r}>{r}</li>)}<li>{trend.evidence.explanation}</li></ul></details>
            </TrendCard>
          ))}
        </div>
      )}
    </>
  );
}
