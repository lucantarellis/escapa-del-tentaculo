import { z } from "zod";
import { env } from "@/server/env";
import { PermanentError } from "@/server/errors";
import { callApi, parseJsonReply } from "../http";
import type { AIProvider } from "../types";

const replySchema = z.object({
  candidates: z.array(z.object({
    finishReason: z.string().optional(),
    content: z.object({ parts: z.array(z.object({ text: z.string().optional(), thought: z.boolean().optional() })).optional() }).optional(),
  })).optional(),
  promptFeedback: z.object({ blockReason: z.string().optional() }).optional(),
  usageMetadata: z.object({ promptTokenCount: z.number().optional(), candidatesTokenCount: z.number().optional() }).optional(),
  modelVersion: z.string().optional(),
});

export function createGeminiProvider(): AIProvider {
  const { GEMINI_API_KEY, GEMINI_BASE_URL, GEMINI_MODEL } = env();
  const model = GEMINI_MODEL!;
  return {
    id: "gemini",
    model,
    async generateObject({ system, parts, schema, signal }) {
      const raw = await callApi("Gemini", `${GEMINI_BASE_URL}/models/${encodeURIComponent(model)}:generateContent`, {
        method: "POST",
        signal,
        headers: { "Content-Type": "application/json", "x-goog-api-key": GEMINI_API_KEY! },
        body: JSON.stringify({
          systemInstruction: { parts: [{ text: system }] },
          contents: [{
            role: "user",
            parts: parts.map((p) => (p.type === "text" ? { text: p.text } : { inlineData: { mimeType: p.mime, data: p.data.toString("base64") } })),
          }],
          generationConfig: { responseMimeType: "application/json", responseJsonSchema: z.toJSONSchema(schema) },
        }),
      });
      const reply = replySchema.parse(raw);
      const candidate = reply.candidates?.[0];
      if (reply.promptFeedback?.blockReason || candidate?.finishReason === "SAFETY") {
        throw new PermanentError("ai_refusal", "El modelo de IA no aceptó analizar este contenido por sus políticas de uso.");
      }
      const text = candidate?.content?.parts?.filter((p) => !p.thought).map((p) => p.text ?? "").join("");
      return {
        data: parseJsonReply("Gemini", text, schema),
        model: reply.modelVersion ?? model,
        usage: { inputTokens: reply.usageMetadata?.promptTokenCount ?? 0, outputTokens: reply.usageMetadata?.candidatesTokenCount ?? 0 },
      };
    },
  };
}
