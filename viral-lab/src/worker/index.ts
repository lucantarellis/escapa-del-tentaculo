import "../../scripts/env";
import type { JobWithMetadata } from "pg-boss";
import { runAnalysis } from "@/server/analysis/pipeline";
import { capabilities } from "@/server/ai";
import { closeDb } from "@/server/db";
import { closeInterruptedRuns, recordRun, type RunReport } from "@/server/intelligence/runs";
import { syncSources } from "@/server/intelligence/sources-sync";
import { retireOldTrends, syncFormats, syncTrends } from "@/server/intelligence/trends-sync";
import { runWeeklyReports } from "@/server/intelligence/weekly";
import { log } from "@/server/log";
import { boss, stopBoss } from "@/server/queue";
import { QUEUES, type AnalysisJob, type IntelJob, type OptimizationJob } from "@/server/queue/jobs";
import { restoreSchedules } from "@/server/queue/schedules";
import { recoverStuckAnalyses } from "@/server/services/analyses";
import { runOptimization } from "@/server/services/optimizations";
import { pruneSnapshots } from "@/server/services/maintenance";
import { purgeAbandonedUploads } from "@/server/services/videos";

const lastAttempt = (job: JobWithMetadata<unknown>) => job.retryCount >= job.retryLimit;
const concurrency = Math.max(1, Number(process.env.WORKER_CONCURRENCY ?? 2));

const queue = await boss("worker");

await queue.work(QUEUES.analysis, { includeMetadata: true, localConcurrency: concurrency, pollingIntervalSeconds: 1 }, async ([job]: JobWithMetadata<AnalysisJob>[]) => {
  await runAnalysis(job.data.analysisId, { signal: job.signal, lastAttempt: lastAttempt(job) });
});
await queue.work(QUEUES.optimization, { includeMetadata: true, localConcurrency: concurrency, pollingIntervalSeconds: 1 }, async ([job]: JobWithMetadata<OptimizationJob>[]) => {
  await runOptimization(job.data.optimizationId, { signal: job.signal, lastAttempt: lastAttempt(job) });
});

const INTEL: Record<string, (data: IntelJob) => Promise<RunReport>> = {
  [QUEUES.sourcesSync]: (data) => syncSources({ sourceId: data.sourceId }),
  [QUEUES.trendsSync]: () => syncTrends(),
  [QUEUES.formatsSync]: () => syncFormats(),
  [QUEUES.weeklyReport]: () => runWeeklyReports(),
  [QUEUES.cleanup]: async () => {
    await closeInterruptedRuns();
    const [uploads, snapshots, trends, recovered] = [await purgeAbandonedUploads(), await pruneSnapshots(), await retireOldTrends(), await recoverStuckAnalyses()];
    return { summary: `${uploads} subidas abandonadas, ${snapshots} capturas antiguas y ${trends} tendencias vencidas retiradas; ${recovered} análisis retomados.`, details: [] };
  },
};
for (const [name, work] of Object.entries(INTEL)) {
  await queue.work(name, { includeMetadata: true, pollingIntervalSeconds: 5 }, async ([job]: JobWithMetadata<IntelJob>[]) => {
    await recordRun(name, { trigger: job.data?.trigger ?? "schedule", attempt: job.retryCount + 1, lastAttempt: lastAttempt(job) }, () => work(job.data ?? {}));
  });
}

await closeInterruptedRuns();
await restoreSchedules();
const caps = capabilities();
log("info", "worker.ready", { concurrency, ai: caps.ai.provider ?? "sin configurar", transcription: caps.transcription.provider ?? "sin configurar" });

let stopping = false;
for (const event of ["SIGINT", "SIGTERM"] as const) {
  process.on(event, async () => {
    if (stopping) return;
    stopping = true;
    log("info", "worker.stopping");
    await stopBoss();
    await closeDb();
    process.exit(0);
  });
}
