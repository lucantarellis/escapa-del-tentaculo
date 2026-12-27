import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { NoTrends } from "@/components/intelligence/engine";
import { TrendFilters } from "@/components/intelligence/filters";
import { TrendCard } from "@/components/intelligence/trend-card";
import { PageHeader } from "@/components/ui/display";
import type { TrendCategory, TrendState } from "@/lib/domain";
import { plural, timeAgo } from "@/lib/utils";
import { requireUser } from "@/server/auth";
import { citiesOf, engineStatus, listTrends, trendFilterSchema } from "@/server/services/intelligence";
import { getProfile } from "@/server/services/profile";

const SECTIONS: Record<string, { title: string; lead: string; categories?: TrendCategory[]; states?: TrendState[] }> = {
  trending: { title: "Trending Now", lead: "Todo lo que las fuentes conectadas muestran como vigente en tu mercado." },
  rising: { title: "Rising Trends", lead: "Emergentes y en crecimiento según mediciones propias, todavía sin señales de saturación.", states: ["emerging", "growing"] },
  audio: { title: "Audio Radar", lead: "Audios y su evolución. Revisá la licencia antes de usarlos en una cuenta comercial.", categories: ["viral_audio"] },
  hooks: { title: "Hook Radar", lead: "Aperturas visuales y verbales, con la fuente donde se observaron.", categories: ["visual_hook", "verbal_hook"] },
  editing: { title: "Editing Radar", lead: "Edición, transiciones, tipografías, subtítulos y recursos visuales.", categories: ["editing_style", "transition", "typography", "subtitles", "audiovisual_resource", "visual_aesthetic"] },
};
type Props = { params: Promise<{ section: string }>; searchParams: Promise<Record<string, string>> };

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  return { title: SECTIONS[(await params).section]?.title ?? "Viral Intelligence" };
}

export default async function TrendSectionPage({ params, searchParams }: Props) {
  const user = await requireUser();
  const section = SECTIONS[(await params).section];
  if (!section) notFound();
  const raw = await searchParams;
  const [filter, profile] = [trendFilterSchema.parse(raw), await getProfile(user.id)];
  const market = filter.market ?? profile.market;
  const [trends, status, cities] = await Promise.all([listTrends({ ...filter, market, categories: section.categories, states: section.states }), engineStatus(market), citiesOf(market)]);
  return (
    <>
      <PageHeader title={section.title} lead={section.lead} />
      <TrendFilters market={profile.market} cities={cities} categories={section.categories} hideState={Boolean(section.states)} />
      {trends.length ? (
        <>
          <p className="mb-4 text-[13px] text-faint">{plural(trends.length, "tendencia", "tendencias")}{status.trends.lastVerifiedAt && ` · último dato ${timeAgo(status.trends.lastVerifiedAt)}`}</p>
          <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-3">{trends.map((t) => <TrendCard key={t.id} trend={t} />)}</div>
        </>
      ) : <NoTrends status={status} market={market} isAdmin={user.role === "admin"} filtered={Object.keys(raw).some((k) => k !== "market") ? "filters" : section.states ?? section.categories ? "section" : null} />}
    </>
  );
}
