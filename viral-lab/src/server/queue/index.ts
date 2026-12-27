import { PgBoss } from "pg-boss";
import { env } from "@/server/env";
import { log } from "@/server/log";
import { QUEUES } from "./jobs";

const store = globalThis as unknown as { __viralBoss?: Promise<PgBoss> };

/**
 * pg-boss sobre el mismo Postgres: cola, reintentos con backoff y cron sin sumar Redis.
 * La web solo encola; el worker además supervisa y dispara los horarios.
 */
export function boss(role: "web" | "worker" = "web"): Promise<PgBoss> {
  store.__viralBoss ??= start(role).catch((error) => {
    store.__viralBoss = undefined;
    throw error;
  });
  return store.__viralBoss;
}

async function start(role: "web" | "worker") {
  const { DATABASE_URL, DATABASE_SSL } = env();
  const instance = new PgBoss({
    connectionString: DATABASE_URL,
    ssl: DATABASE_SSL === "require" ? { rejectUnauthorized: true } : undefined,
    schema: "pgboss",
    max: role === "worker" ? 6 : 2,
    supervise: role === "worker",
    schedule: role === "worker",
  });
  instance.on("error", (error) => log("error", "queue.error", { error }));
  await instance.start();
  await ensureQueues(instance);
  return instance;
}

async function ensureQueues(instance: PgBoss) {
  await instance.createQueue(QUEUES.analysis, { retryLimit: 2, retryDelay: 15, retryBackoff: true, expireInSeconds: 1800, heartbeatSeconds: 60 });
  await instance.createQueue(QUEUES.optimization, { retryLimit: 2, retryDelay: 10, retryBackoff: true, expireInSeconds: 900 });
  const intel = { policy: "exclusive" as const, retryLimit: 3, retryDelay: 120, retryBackoff: true, expireInSeconds: 1800 };
  for (const name of [QUEUES.sourcesSync, QUEUES.trendsSync, QUEUES.formatsSync, QUEUES.weeklyReport, QUEUES.cleanup]) {
    await instance.createQueue(name, intel);
  }
}

export async function enqueue(name: string, data: object, options: { singletonKey?: string } = {}): Promise<string | null> {
  return (await boss()).send(name, data, options);
}

export async function stopBoss() {
  const current = await store.__viralBoss;
  store.__viralBoss = undefined;
  await current?.stop({ graceful: true, timeout: 20_000 });
}
