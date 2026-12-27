import type { Metadata } from "next";
import Link from "next/link";
import { NoTrends } from "@/components/intelligence/engine";
import { StateBadge } from "@/components/intelligence/provenance";
import { Badge, PageHeader } from "@/components/ui/display";
import { CONTENT_CATEGORIES, TREND_CATEGORIES } from "@/lib/domain";
import { plural } from "@/lib/utils";
import { requireUser } from "@/server/auth";
import { engineStatus, nicheIntelligence } from "@/server/services/intelligence";
import { getProfile } from "@/server/services/profile";

export const metadata: Metadata = { title: "Niche Intelligence" };

export default async function NichesPage() {
  const user = await requireUser();
  const { market, contentCategories } = await getProfile(user.id);
  const [niches, status] = await Promise.all([nicheIntelligence(market), engineStatus(market)]);
  const sorted = [...niches].sort((a, b) => Number(contentCategories.includes(b.niche)) - Number(contentCategories.includes(a.niche)));
  return (
    <>
      <PageHeader title="Niche Intelligence" lead="Qué se mueve en cada categoría de contenido. Las tuyas van primero." />
      {sorted.length ? (
        <ul className="divide-y border-y">
          {sorted.map((n) => (
            <li key={n.niche} className="grid gap-x-8 gap-y-4 py-6 lg:grid-cols-[260px_minmax(0,1fr)]">
              <div>
                <h2 className="text-lg font-semibold"><Link href={`/intelligence/trending?niche=${n.niche}`} className="underline-offset-4 hover:underline">{CONTENT_CATEGORIES[n.niche]}</Link>{contentCategories.includes(n.niche) && <Badge tone="accent" className="ml-2 align-middle">Tu nicho</Badge>}</h2>
                <p className="mt-1 text-sm text-muted">{plural(n.total, "tendencia", "tendencias")}: {n.rising} en alza, {n.saturated} saturadas o en baja</p>
              </div>
              <ul className="grid gap-4 sm:grid-cols-3">{n.top.map((t) => <li key={t.id} className="min-w-0 text-sm"><StateBadge state={t.state} /><Link href={`/intelligence/trends/${t.id}`} className="mt-1.5 block font-medium underline-offset-4 hover:underline">{t.name}</Link><span className="text-[13px] text-faint">{TREND_CATEGORIES[t.category]}</span></li>)}</ul>
            </li>
          ))}
        </ul>
      ) : <NoTrends status={status} market={market} isAdmin={user.role === "admin"} filtered="section" />}
    </>
  );
}
