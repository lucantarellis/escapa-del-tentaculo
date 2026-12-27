import { z } from "zod";

const optional = z.preprocess((v) => (typeof v === "string" && v.trim() === "" ? undefined : v), z.string().trim().optional());
const int = (fallback: number) => z.preprocess((v) => (v === undefined || v === "" ? fallback : v), z.coerce.number().int().positive());

const schema = z.object({
  NODE_ENV: z.enum(["development", "test", "production"]).default("development"),
  APP_URL: z.string().url().default("http://localhost:3000"),
  DATABASE_URL: z.string().min(1, "Falta DATABASE_URL"),
  DATABASE_SSL: z.enum(["disable", "require"]).default("disable"),

  BETTER_AUTH_SECRET: z.string().min(32, "BETTER_AUTH_SECRET necesita al menos 32 caracteres"),
  ADMIN_EMAILS: z.string().default(""),
  DEFAULT_PLAN: z.enum(["free", "pro", "business"]).default("free"),

  STORAGE_DRIVER: z.enum(["local", "s3"]).default("local"),
  STORAGE_LOCAL_DIR: z.string().default(".data/storage"),
  S3_ENDPOINT: optional,
  S3_REGION: z.string().default("auto"),
  S3_BUCKET: optional,
  S3_ACCESS_KEY_ID: optional,
  S3_SECRET_ACCESS_KEY: optional,
  S3_FORCE_PATH_STYLE: z.enum(["true", "false"]).default("true"),

  MAX_UPLOAD_MB: int(300),
  MAX_VIDEO_SECONDS: int(600),
  FFMPEG_PATH: z.string().default("ffmpeg"),
  FFPROBE_PATH: z.string().default("ffprobe"),

  AI_PROVIDER: z.enum(["auto", "anthropic", "openai", "gemini", "none"]).default("auto"),
  ANTHROPIC_API_KEY: optional,
  ANTHROPIC_BASE_URL: z.string().url().default("https://api.anthropic.com"),
  ANTHROPIC_MODEL: z.string().default("claude-opus-5-6"),
  OPENAI_API_KEY: optional,
  OPENAI_BASE_URL: z.string().url().default("https://api.openai.com/v1"),
  OPENAI_MODEL: optional,
  GEMINI_API_KEY: optional,
  GEMINI_BASE_URL: z.string().url().default("https://generativelanguage.googleapis.com/v1beta"),
  GEMINI_MODEL: optional,

  TRANSCRIPTION_PROVIDER: z.enum(["auto", "openai", "deepgram", "whispercpp", "none"]).default("auto"),
  OPENAI_TRANSCRIPTION_MODEL: z.string().default("whisper-1"),
  DEEPGRAM_API_KEY: optional,
  DEEPGRAM_BASE_URL: z.string().url().default("https://api.deepgram.com/v1"),
  DEEPGRAM_MODEL: z.string().default("nova-3"),
  WHISPER_CPP_BIN: optional,
  WHISPER_CPP_MODEL: optional,

  YOUTUBE_API_KEY: optional,
  YOUTUBE_BASE_URL: z.string().url().default("https://www.googleapis.com/youtube/v3"),
  GOOGLE_TRENDS_RSS_URL: z.string().url().default("https://trends.google.com/trending/rss"),

  SMTP_URL: optional,
  MAIL_FROM: z.string().default("VIRAL LAB <no-reply@localhost>"),
});

export type Env = z.infer<typeof schema>;

let cached: Env | null = null;

/** Se valida en el primer uso para que `next build` no exija secretos. */
export function env(): Env {
  if (cached) return cached;
  const parsed = schema.safeParse(process.env);
  if (!parsed.success) {
    const detail = parsed.error.issues.map((i) => `  - ${i.path.join(".")}: ${i.message}`).join("\n");
    throw new Error(`Configuración inválida. Revisá .env (hay un ejemplo en .env.example):\n${detail}`);
  }
  if (parsed.data.STORAGE_DRIVER === "s3" && !(parsed.data.S3_BUCKET && parsed.data.S3_ACCESS_KEY_ID && parsed.data.S3_SECRET_ACCESS_KEY)) {
    throw new Error("STORAGE_DRIVER=s3 necesita S3_BUCKET, S3_ACCESS_KEY_ID y S3_SECRET_ACCESS_KEY.");
  }
  cached = parsed.data;
  return cached;
}

export function resetEnvForTests() {
  cached = null;
}

export function adminEmails(): string[] {
  return env().ADMIN_EMAILS.split(",").map((e) => e.trim().toLowerCase()).filter(Boolean);
}
