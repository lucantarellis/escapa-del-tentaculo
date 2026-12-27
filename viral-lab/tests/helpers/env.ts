import os from "node:os";
import path from "node:path";

/** Entorno cerrado: las pruebas no leen .env ni usan credenciales reales. */
export const TEST_DATABASE_URL = process.env.TEST_DATABASE_URL ?? "postgres://viral:viral@localhost:5432/viral_lab_test";
export const TEST_WORKERS = 4;

/** Cada proceso de pruebas tiene su propia base, así los archivos corren en paralelo sin pisarse. */
export function workerDatabaseUrl(worker: string | number): string {
  const url = new URL(TEST_DATABASE_URL);
  url.pathname += `_${worker}`;
  return url.toString();
}
const worker = process.env.VITEST_POOL_ID ?? "1";

Object.assign(process.env, {
  NODE_ENV: "test",
  APP_URL: "http://localhost:3000",
  DATABASE_URL: workerDatabaseUrl(worker),
  DATABASE_SSL: "disable",
  BETTER_AUTH_SECRET: "solo-para-pruebas-0123456789abcdef0123456789",
  ADMIN_EMAILS: "admin@viral.test",
  DEFAULT_PLAN: "pro",
  STORAGE_DRIVER: "local",
  STORAGE_LOCAL_DIR: path.join(os.tmpdir(), `viral-lab-test-storage-${worker}`),
  AI_PROVIDER: "none",
  TRANSCRIPTION_PROVIDER: "none",
});
for (const key of ["ANTHROPIC_API_KEY", "OPENAI_API_KEY", "OPENAI_MODEL", "GEMINI_API_KEY", "GEMINI_MODEL", "DEEPGRAM_API_KEY", "YOUTUBE_API_KEY", "SMTP_URL"]) delete process.env[key];
