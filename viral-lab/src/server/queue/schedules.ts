import { CronExpressionParser } from "cron-parser";
import { and, desc, eq, inArray } from "drizzle-orm";
import { db, schema } from "@/server/db";
import { AppError } from "@/server/errors";
import { log } from "@/server/log";
import { boss, enqueue } from "./index";
import { SCHEDULED_JOBS } from "./jobs";

export function nextRun(cron: string, timezone: string, from = new Date()): Date {
  return CronExpressionParser.parse(cron, { tz: timezone, currentDate: from }).next().toDate();
}

export function assertCron(cron: string, timezone: string) {
  try {
    if (cron.trim().split(/\s+/).length !== 5) throw new Error("campos");
    const parsed = CronExpressionParser.parse(cron, { tz: timezone });
    const [a, b] = [parsed.next().toDate(), parsed.next().toDate()];
    if (b.getTime() - a.getTime() < 15 * 60_000) throw new AppError("bad_cron", "La frecuencia mínima es de 15 minutos: son fuentes de terceros.");
  } catch (error) {
    if (error instanceof AppError) throw error;
    throw new AppError("bad_cron", "La expresión no es válida. Usá los cinco campos de cron, por ejemplo: 0 */6 * * *");
  }
}

export async function applySchedule(row: { job: string; cron: string; timezone: string; enabled: boolean }) {
  const instance = await boss();
  if (row.enabled) await instance.schedule(row.job, row.cron, { trigger: "schedule" }, { tz: row.timezone });
  else await instance.unschedule(row.job);
}

/** Al arrancar el worker: aplica los horarios guardados y recupera la corrida que se haya perdido con el proceso apagado. */
export async function restoreSchedules(now = new Date()) {
  const known = SCHEDULED_JOBS.map((j) => j.job);
  const rows = await db().query.jobSchedules.findMany({ where: inArray(schema.jobSchedules.job, known) });
  for (const row of rows) {
    await applySchedule(row);
    if (!row.enabled) continue;
    const due = CronExpressionParser.parse(row.cron, { tz: row.timezone, currentDate: now }).prev().toDate();
    const last = await db().query.jobRuns.findFirst({ where: and(eq(schema.jobRuns.job, row.job)), orderBy: desc(schema.jobRuns.startedAt) });
    if (!last || last.startedAt < due) {
      await enqueue(row.job, { trigger: "schedule" });
      log("info", "schedule.catch_up", { job: row.job });
    }
  }
}
