import Anthropic from "@anthropic-ai/sdk";
import { betaZodOutputFormat } from "@anthropic-ai/sdk/helpers/beta/zod";
import type { z } from "zod";
import { env } from "@/server/env";
import { AppError, PermanentError } from "@/server/errors";
import type { AIPart, AIProvider } from "../types";

type Message = Anthropic.Beta.BetaMessage;

export function createAnthropicProvider(): AIProvider {
  const { ANTHROPIC_API_KEY, ANTHROPIC_BASE_URL, ANTHROPIC_MODEL } = env();
  const client = new Anthropic({ apiKey: ANTHROPIC_API_KEY, authToken: null, baseURL: ANTHROPIC_BASE_URL, maxRetries: 3, timeout: 10 * 60_000 });

  const base = {
    model: ANTHROPIC_MODEL,
    // Si el modelo rechaza un pedido por política, la API lo reintenta en su alternativa.
    betas: ["server-side-fallback-2026-07-01" as const],
    fallbacks: "default" as const,
  };

  return {
    id: "anthropic",
    model: ANTHROPIC_MODEL,

    async generateObject({ system, parts, schema, effort = "medium", maxTokens = 32_000, signal }) {
      return attempt(async () => {
        const message = await client.beta.messages.stream({
          ...base,
          max_tokens: maxTokens,
          system: [{ type: "text", text: system, cache_control: { type: "ephemeral" } }],
          messages: [{ role: "user", content: parts.map(toBlock) }],
          output_config: { effort, format: outputFormat(schema) },
        }, { signal }).finalMessage();
        return { data: parseReply(message, schema), model: message.model, usage: usageOf([message]) };
      });
    },

    async researchWeb({ system, prompt, schema, country, maxSearches = 8, signal }) {
      return attempt(async () => {
        const messages: Anthropic.Beta.BetaMessageParam[] = [{ role: "user", content: prompt }];
        const turns: Message[] = [];
        // Una búsqueda larga puede pausar el turno; se reenvía tal cual para que continúe.
        for (let i = 0; i < 6; i++) {
          const message = await client.beta.messages.stream({
            ...base,
            max_tokens: 32_000,
            system,
            messages,
            tools: [{
              type: "web_search_20260318",
              name: "web_search",
              max_uses: maxSearches,
              allowed_callers: ["direct"],
              ...(country && { user_location: { type: "approximate" as const, country } }),
            }],
            output_config: { effort: "medium", format: outputFormat(schema) },
          }, { signal }).finalMessage();
          turns.push(message);
          if (message.stop_reason !== "pause_turn") break;
          messages.push({ role: "assistant", content: message.content });
        }
        const last = turns[turns.length - 1];
        const visited = new Map<string, string>();
        for (const block of turns.flatMap((t) => t.content)) {
          if (block.type === "web_search_tool_result" && Array.isArray(block.content)) {
            for (const result of block.content) visited.set(result.url, result.title);
          }
        }
        return {
          data: parseReply(last, schema),
          model: last.model,
          usage: usageOf(turns),
          visited: [...visited].map(([url, title]) => ({ url, title })),
        };
      });
    },
  };
}

function toBlock(part: AIPart): Anthropic.Beta.BetaContentBlockParam {
  if (part.type === "text") return { type: "text", text: part.text };
  return { type: "image", source: { type: "base64", media_type: part.mime, data: part.data.toString("base64") } };
}

/** Solo el esquema: si se deja que el SDK interprete la respuesta, un rechazo sin texto se confunde con un JSON roto. */
function outputFormat(schema: z.ZodType) {
  const { type, schema: json } = betaZodOutputFormat(schema);
  return { type, schema: json };
}

class SchemaMismatch extends Error {}

function parseReply<T extends z.ZodType>(message: Message, schema: T): z.infer<T> {
  switch (message.stop_reason) {
    case "end_turn": break;
    case "refusal": throw new PermanentError("ai_refusal", "El modelo de IA no aceptó analizar este contenido por sus políticas de uso.");
    case "max_tokens": throw new AppError("ai_truncated", "La respuesta de la IA quedó incompleta.", 502);
    default: throw new SchemaMismatch(`stop_reason: ${message.stop_reason}`);
  }
  const text = message.content.filter((b) => b.type === "text").at(-1)?.text ?? "";
  try {
    return schema.parse(JSON.parse(text));
  } catch (error) {
    throw new SchemaMismatch(error instanceof Error ? error.message : "formato inesperado");
  }
}

function usageOf(messages: Message[]) {
  return messages.reduce((acc, m) => ({
    inputTokens: acc.inputTokens + m.usage.input_tokens + (m.usage.cache_read_input_tokens ?? 0) + (m.usage.cache_creation_input_tokens ?? 0),
    outputTokens: acc.outputTokens + m.usage.output_tokens,
  }), { inputTokens: 0, outputTokens: 0 });
}

/** Un segundo intento solo cuando la respuesta no respetó el esquema. */
async function attempt<R>(fn: () => Promise<R>): Promise<R> {
  try {
    return await fn();
  } catch (error) {
    if (!(error instanceof SchemaMismatch)) throw translate(error);
  }
  try {
    return await fn();
  } catch (error) {
    throw error instanceof SchemaMismatch ? new AppError("ai_schema", "La IA devolvió una respuesta con un formato inesperado.", 502) : translate(error);
  }
}

function translate(error: unknown): unknown {
  if (error instanceof AppError) return error;
  if (error instanceof Anthropic.AuthenticationError || error instanceof Anthropic.PermissionDeniedError) {
    return new PermanentError("ai_auth", "El proveedor de IA rechazó la credencial. Revisá ANTHROPIC_API_KEY.");
  }
  if (error instanceof Anthropic.NotFoundError) return new PermanentError("ai_model", "El modelo configurado en ANTHROPIC_MODEL no existe o no está disponible para tu cuenta.");
  if (error instanceof Anthropic.BadRequestError) return new PermanentError("ai_bad_request", `El proveedor de IA rechazó la solicitud: ${error.message.slice(0, 300)}`);
  if (error instanceof Anthropic.RateLimitError) return new AppError("ai_rate_limit", "El proveedor de IA está limitando los pedidos. Reintentamos en un momento.", 503);
  if (error instanceof Anthropic.APIUserAbortError) return error;
  if (error instanceof Anthropic.APIError) return new AppError("ai_unavailable", "El proveedor de IA no respondió. Reintentamos en un momento.", 503);
  return error;
}
