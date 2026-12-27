import type { Metadata } from "next";
import { AnalyzeForm } from "@/components/analyze/analyze-form";
import { PageHeader } from "@/components/ui/display";
import { capabilities } from "@/server/ai";
import { requireUser } from "@/server/auth";
import { env } from "@/server/env";
import { videoDetail } from "@/server/services/analyses";
import { orNotFound } from "@/server/pages";
import { getProfile } from "@/server/services/profile";
import { usageSummary } from "@/server/services/usage";
import type { Market } from "@/lib/domain";

export const metadata: Metadata = { title: "Analizar video" };

export default async function AnalyzePage({ searchParams }: { searchParams: Promise<{ video?: string }> }) {
  const user = await requireUser();
  const { video: videoId } = await searchParams;
  const [profile, usage, detail] = await Promise.all([getProfile(user.id), usageSummary(user.id), videoId ? orNotFound(videoDetail(user, videoId)) : null]);
  const previous = detail?.analysis;
  return (
    <>
      <PageHeader title={detail ? "Volver a analizar" : "Analizar video"} lead={detail ? "Cambiá los parámetros o repetí el análisis con la información vigente hoy. El resultado anterior queda en el historial." : "Subilo antes de publicarlo. En unos minutos sabés qué funciona, qué lo frena y en qué segundo."} />
      <AnalyzeForm
        key={videoId ?? "new"}
        limits={{ maxMb: env().MAX_UPLOAD_MB, maxSeconds: env().MAX_VIDEO_SECONDS }}
        aiReady={capabilities().ai.ready}
        remaining={usage.remaining}
        existing={detail ? { id: detail.video.id, title: detail.video.title, url: detail.video.url, thumbnailUrl: detail.video.thumbnailUrl, durationSec: detail.video.durationSec } : null}
        defaults={previous
          ? { platform: previous.platform, goal: previous.goal, category: previous.category, audience: previous.audience, intent: previous.intent, market: previous.market as Market }
          : { platform: profile.platforms[0] ?? "instagram_reels", goal: profile.goals[0] ?? "views", category: profile.contentCategories[0] ?? "", audience: "new", intent: "", market: profile.market }}
      />
    </>
  );
}
