import { z } from "zod";
import { env } from "@/server/env";
import { AppError, PermanentError } from "@/server/errors";
import { callApi, parseJsonReply } from "../http";
import type { AIProvider } from "../types";

const replySchema = z.object({
  model: z.string(),
  choices: z.array(z.object({
    finish_reason: z.string().nullable(),
    message: z.object({ content: z.string().nullable(), refusal: z.string().nullish() }),
  })).min(1),
  usage: z.object({ prompt_tokens: z.number(), completion_tokens: z.number() }).nullish(),
});

/** OpenAI y servicios compatibles con su API de chat (con visión y salida JSON por esquema). */
export function createOpenAIProvider(): AIProvider {
  const { OPENAI_API_KEY, OPENAI_BASE_URL, OPENAI_MODEL } = env();
  const model = OPENAI_MODEL!;
  return {
    id: "openai",
    model,
    async generateObject({ system, parts, schema, name, signal }) {
      const raw = await callApi("OpenAI", `${OPENAI_BASE_URL}/chat/completions`, {
        method: "POST",
        signal,
        headers: { "Content-Type": "application/json", Authorization: `Bearer ${OPENAI_API_KEY}` },
        body: JSON.stringify({
          model,
          messages: [
            { role: "system", content: system },
            {
              role: "user",
              content: parts.map((p) => p.type === "text"
                ? { type: "text", text: p.text }
                : { type: "image_url", image_url: { url: `data:${p.mime};base64,${p.data.toString("base64")}` } }),
            },
          ],
          response_format: { type: "json_schema", json_schema: { name, schema: z.toJSONSchema(schema), strict: false } },
        }),
      });
      const reply = replySchema.parse(raw);
      const choice = reply.choices[0];
      if (choice.message.refusal) throw new PermanentError("ai_refusal", "El modelo de IA no aceptó analizar este contenido por sus políticas de uso.");
      if (choice.finish_reason === "length") throw new AppError("ai_truncated", "La respuesta de la IA quedó incompleta.", 502);
      return {
        data: parseJsonReply("OpenAI", choice.message.content, schema),
        model: reply.model,
        usage: { inputTokens: reply.usage?.prompt_tokens ?? 0, outputTokens: reply.usage?.completion_tokens ?? 0 },
      };
    },
  };
}
