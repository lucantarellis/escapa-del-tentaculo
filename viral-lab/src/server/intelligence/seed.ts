import { eq } from "drizzle-orm";
import { PLATFORM_KEYS, PLATFORMS } from "@/lib/domain";
import { db, schema } from "@/server/db";
import { SCHEDULED_JOBS } from "@/server/queue/jobs";
import { DEFAULT_WEIGHTS } from "@/server/scoring/weights";
import { SEED_SIGNALS, SEED_SOURCES, SEED_VERIFIED_AT } from "./seed-data";

/** Idempotente: agrega lo que falta y no toca lo que alguien ya editó desde el panel. */
export async function seedKnowledge() {
  const { jobSchedules, platformSignals, scoringVersions, sources } = schema;
  await db().insert(sources).values(SEED_SOURCES.map((s) => ({ ...s, availability: s.adapter === "manual" ? "manual" as const : "unknown" as const }))).onConflictDoNothing();
  const bySlug = new Map((await db().query.sources.findMany()).map((s) => [s.slug, s]));
  await db().insert(platformSignals).values(SEED_SIGNALS.map(({ source, url, ...signal }) => {
    const origin = bySlug.get(source);
    if (!origin) throw new Error(`Falta la fuente ${source}`);
    return {
      ...signal, sourceId: origin.id, sourceName: origin.name, sourceUrl: url ?? origin.url, reliability: origin.reliability,
      status: "needs_review" as const, verification: "search_extract" as const, verifiedAt: SEED_VERIFIED_AT,
    };
  })).onConflictDoNothing();

  for (const platform of PLATFORM_KEYS) {
    const exists = await db().query.scoringVersions.findFirst({ where: eq(scoringVersions.platform, platform) });
    if (exists) continue;
    const signals = await db().query.platformSignals.findMany({ where: platform === "multi" ? undefined : eq(platformSignals.platform, platform), columns: { id: true } });
    await db().insert(scoringVersions).values({
      platform, version: "1.0", status: "active", weights: DEFAULT_WEIGHTS, activatedAt: new Date(), createdBy: "sistema",
      changelog: `Versión inicial de ${PLATFORMS[platform].label}: pesos base del producto y ajustes editoriales por objetivo y categoría.`,
      signalIds: signals.map((s) => s.id),
    });
  }
  await db().insert(jobSchedules).values(SCHEDULED_JOBS.map((j) => ({ job: j.job, cron: j.defaultCron }))).onConflictDoNothing();
}
