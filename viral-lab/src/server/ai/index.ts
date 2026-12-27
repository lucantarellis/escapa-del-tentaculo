import { env, type Env } from "@/server/env";
import { AppError } from "@/server/errors";
import { createAnthropicProvider } from "./providers/anthropic";
import { createGeminiProvider } from "./providers/gemini";
import { createOpenAIProvider } from "./providers/openai";
import { transcriptionStatus } from "./transcription";
import type { AIProvider } from "./types";

type ProviderId = AIProvider["id"];

/** Para sumar un proveedor: implementar `AIProvider` y agregarlo a este registro. */
const REGISTRY: Record<ProviderId, { ready: (e: Env) => boolean; create: () => AIProvider; needs: string }> = {
  anthropic: { ready: (e) => Boolean(e.ANTHROPIC_API_KEY), create: createAnthropicProvider, needs: "ANTHROPIC_API_KEY" },
  openai: { ready: (e) => Boolean(e.OPENAI_API_KEY && e.OPENAI_MODEL), create: createOpenAIProvider, needs: "OPENAI_API_KEY y OPENAI_MODEL" },
  gemini: { ready: (e) => Boolean(e.GEMINI_API_KEY && e.GEMINI_MODEL), create: createGeminiProvider, needs: "GEMINI_API_KEY y GEMINI_MODEL" },
};

export function aiProvider(): AIProvider | null {
  const e = env();
  if (e.AI_PROVIDER === "none") return null;
  const order: ProviderId[] = e.AI_PROVIDER === "auto" ? ["anthropic", "openai", "gemini"] : [e.AI_PROVIDER];
  const id = order.find((candidate) => REGISTRY[candidate].ready(e));
  return id ? REGISTRY[id].create() : null;
}

export function requireAI(): AIProvider {
  const provider = aiProvider();
  if (!provider) throw new AppError("ai_not_configured", "Falta configurar el proveedor de IA. Sin él no generamos resultados.", 503);
  return provider;
}

export interface Capabilities {
  ai: { ready: boolean; provider: string | null; model: string | null; needs: string };
  transcription: { ready: boolean; provider: string | null };
  webResearch: boolean;
  youtube: boolean;
}

/** Qué está conectado. Nunca expone claves, solo si existen. */
export function capabilities(): Capabilities {
  const e = env();
  const provider = aiProvider();
  const wanted = e.AI_PROVIDER === "auto" || e.AI_PROVIDER === "none" ? "ANTHROPIC_API_KEY (u OpenAI / Gemini)" : REGISTRY[e.AI_PROVIDER].needs;
  return {
    ai: { ready: Boolean(provider), provider: provider?.id ?? null, model: provider?.model ?? null, needs: wanted },
    transcription: transcriptionStatus(),
    webResearch: Boolean(provider?.researchWeb),
    youtube: Boolean(e.YOUTUBE_API_KEY),
  };
}
