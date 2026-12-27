import os from "node:os";
import path from "node:path";

/** Entorno cerrado de las pruebas de punta a punta: base propia, almacenamiento temporal y una IA local de prueba. */
export const PORT = Number(process.env.E2E_PORT ?? 3100);
export const STUB_PORT = PORT + 1;
export const BASE_URL = `http://localhost:${PORT}`;
export const E2E_DATABASE_URL = process.env.E2E_DATABASE_URL ?? "postgres://viral:viral@localhost:5432/viral_lab_e2e_test";
export const PASSWORD = "clave-de-prueba-larga";
export const ACCOUNTS = { creator: "creador@viral.test", admin: "admin@viral.test" };

/** La demo en WebM: el Chromium de las pruebas no trae el decodificador de H.264. */
export const VIDEO = path.join(os.tmpdir(), "viral-lab-e2e.webm");

export const e2eEnv = {
  APP_URL: BASE_URL, PORT: String(PORT), HOSTNAME: "localhost",
  DATABASE_URL: E2E_DATABASE_URL, DATABASE_SSL: "disable",
  BETTER_AUTH_SECRET: "solo-para-pruebas-0123456789abcdef0123456789",
  ADMIN_EMAILS: ACCOUNTS.admin, DEFAULT_PLAN: "business",
  STORAGE_DRIVER: "local", STORAGE_LOCAL_DIR: path.join(os.tmpdir(), "viral-lab-e2e-storage"),
  AI_PROVIDER: "anthropic", ANTHROPIC_API_KEY: "clave-falsa-para-pruebas", ANTHROPIC_BASE_URL: `http://127.0.0.1:${STUB_PORT}`, ANTHROPIC_MODEL: "stub-model",
  TRANSCRIPTION_PROVIDER: "none", OPENAI_API_KEY: "", GEMINI_API_KEY: "", DEEPGRAM_API_KEY: "", YOUTUBE_API_KEY: "", SMTP_URL: "",
};
