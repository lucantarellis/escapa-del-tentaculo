import { z } from "zod";
import { body, route } from "@/server/http";
import { forceRun, updateSchedule } from "@/server/services/admin";

const schedule = z.object({ cron: z.string().trim().min(9).max(80), enabled: z.boolean() });
const run = z.object({ sourceId: z.uuid().optional() });

export const PATCH = route<{ job: string }>(async ({ req, user, params }) => {
  await updateSchedule(params.job, await body(req, schedule), user.id);
}, { admin: true });
/** Fuerza una ejecución fuera de horario. */
export const POST = route<{ job: string }>(async ({ req, user, params }) => {
  await forceRun(params.job, user.id, (await body(req, run)).sourceId);
}, { admin: true });
