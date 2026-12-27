import { and, eq, lt } from "drizzle-orm";
import { db, schema } from "@/server/db";
import { log } from "@/server/log";
import { SCHEDULED_JOBS } from "@/server/queue/jobs";
import { notifyAdmins } from "@/server/services/notifications";

export interface RunDetail { item: string; ok: boolean; message: string }
export interface RunReport { summary: string; details: RunDetail[]; skipped?: boolean }
export interface RunContext { trigger: "schedule" | "manual"; attempt: number; lastAttempt: boolean }

export const jobLabel = (job: string) => SCHEDULED_JOBS.find((j) => j.job === job)?.label ?? job;

/** Cada ejecución queda registrada, salga bien o mal. Si se agotan los reintentos, avisa a los administradores. */
export async function recordRun(job: string, ctx: RunContext, work: () => Promise<RunReport>): Promise<void> {
  const [run] = await db().insert(schema.jobRuns).values({ job, trigger: ctx.trigger, attempt: ctx.attempt }).returning({ id: schema.jobRuns.id });
  const finish = (values: Partial<typeof schema.jobRuns.$inferInsert>) => db().update(schema.jobRuns).set({ ...values, finishedAt: new Date() }).where(eq(schema.jobRuns.id, run.id));
  try {
    const { summary, details, skipped } = await work();
    const failed = details.filter((d) => !d.ok);
    const status = skipped ? "skipped" : !failed.length ? "succeeded" : failed.length === details.length ? "failed" : "partial";
    await finish({ status, summary, details });
    log("info", "job.finished", { job, status, summary });
    if (status === "failed") throw new Error(failed[0].message);
  } catch (error) {
    const message = error instanceof Error ? error.message : "Error desconocido";
    const current = await db().query.jobRuns.findFirst({ where: eq(schema.jobRuns.id, run.id) });
    if (current?.status === "running") await finish({ status: "failed", summary: message.slice(0, 500) });
    log("error", "job.failed", { job, attempt: ctx.attempt, error });
    if (ctx.lastAttempt) {
      await notifyAdmins({ kind: "job_failed", title: `Falló "${jobLabel(job)}"`, body: message.slice(0, 300), href: "/admin/jobs", dedupeKey: `run:${run.id}` });
    }
    throw error;
  }
}

/** Una ejecución que quedó "en curso" porque el proceso se cortó no puede figurar así para siempre. */
export async function closeInterruptedRuns() {
  await db().update(schema.jobRuns)
    .set({ status: "failed", summary: "El proceso se interrumpió antes de terminar.", finishedAt: new Date() })
    .where(and(eq(schema.jobRuns.status, "running"), lt(schema.jobRuns.startedAt, new Date(Date.now() - 45 * 60_000))));
}
