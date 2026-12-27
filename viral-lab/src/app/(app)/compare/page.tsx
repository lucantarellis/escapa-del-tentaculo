import { GitCompareArrows, Lock } from "lucide-react";
import type { Metadata } from "next";
import Link from "next/link";
import { CompareForm } from "@/components/compare/compare-form";
import { Button } from "@/components/ui/button";
import { Badge, EmptyState, PageHeader, Section } from "@/components/ui/display";
import { GOALS } from "@/lib/domain";
import { planHas } from "@/lib/plans";
import { shortDate } from "@/lib/utils";
import { requireUser } from "@/server/auth";
import { env } from "@/server/env";
import { listComparisons } from "@/server/services/comparisons";
import { completedAnalyses } from "@/server/services/library";
import { getProfile } from "@/server/services/profile";
import { usageSummary } from "@/server/services/usage";

export const metadata: Metadata = { title: "Comparador A/B" };

export default async function ComparePage() {
  const user = await requireUser();
  const header = <PageHeader title="Comparador A/B" lead="Dos versiones del mismo video, medidas con la misma vara. Te dice cuál está mejor construida para tu objetivo y por qué." />;
  if (!planHas(user.plan, "comparison")) {
    return <>{header}<EmptyState icon={Lock} title="El comparador es parte de Pro" action={<Button asChild><Link href="/settings#plan">Ver planes</Link></Button>}>Sirve para decidir entre dos aperturas, dos duraciones o dos cierres antes de publicar.</EmptyState></>;
  }
  const [existing, history, profile, usage] = await Promise.all([completedAnalyses(user.id), listComparisons(user.id), getProfile(user.id), usageSummary(user.id)]);
  return (
    <>
      {header}
      <CompareForm limits={{ maxMb: env().MAX_UPLOAD_MB, maxSeconds: env().MAX_VIDEO_SECONDS }} existing={existing} remaining={usage.remaining}
        defaults={{ platform: profile.platforms[0] ?? "instagram_reels", goal: profile.goals[0] ?? "views", category: profile.contentCategories[0] ?? "", audience: "new", intent: "", market: profile.market }} />
      {history.length > 0 && (
        <Section title="Comparaciones anteriores" className="mt-16">
          <ul className="divide-y border-y">
            {history.map((c) => (
              <li key={c.id}>
                <Link href={`/compare/${c.id}`} className="group flex flex-wrap items-center gap-x-4 gap-y-1 py-4 text-sm">
                  <GitCompareArrows className="size-4 text-faint" aria-hidden />
                  <span className="min-w-0 flex-1 basis-64"><span className="group-hover:text-accent-ink">{c.analysisA.video.title} <span className="text-faint">contra</span> {c.analysisB.video.title}</span></span>
                  {c.result ? <span className="text-muted tabular-nums">{c.result.winner === "tie" ? "Parejas" : `Mejor ${c.result.winner.toUpperCase()}`} · {c.analysisA.score} a {c.analysisB.score}</span> : <Badge tone={c.status === "failed" ? "danger" : "neutral"}>{c.status === "failed" ? "Falló" : "Analizando"}</Badge>}
                  <span className="text-[13px] text-faint">{GOALS[c.goal]} · {shortDate(c.createdAt)}</span>
                </Link>
              </li>
            ))}
          </ul>
        </Section>
      )}
    </>
  );
}
