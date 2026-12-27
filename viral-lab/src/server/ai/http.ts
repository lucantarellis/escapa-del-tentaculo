import { z } from "zod";
import { AppError, PermanentError } from "@/server/errors";

/** Cliente mínimo para las APIs que se usan por HTTP (OpenAI compatible, Gemini, Deepgram). */
export async function callApi(label: string, url: string, init: RequestInit & { signal?: AbortSignal }, timeoutMs = 300_000): Promise<unknown> {
  let last: AppError | null = null;
  for (let attempt = 0; attempt < 3; attempt++) {
    if (attempt) await new Promise((r) => setTimeout(r, 1500 * 2 ** attempt));
    let res: Response;
    try {
      const timeout = AbortSignal.timeout(timeoutMs);
      res = await fetch(url, { ...init, signal: init.signal ? AbortSignal.any([init.signal, timeout]) : timeout });
    } catch (error) {
      if (init.signal?.aborted) throw error;
      last = new AppError("provider_unavailable", `${label} no respondió.`, 503);
      continue;
    }
    if (res.ok) return res.json();
    const detail = (await res.text()).slice(0, 300);
    if (res.status === 401 || res.status === 403) throw new PermanentError("provider_auth", `${label} rechazó la credencial configurada.`);
    if (res.status === 429 || res.status >= 500) {
      last = new AppError("provider_unavailable", `${label} está saturado o limitando pedidos.`, 503);
      continue;
    }
    throw new PermanentError("provider_bad_request", `${label} rechazó la solicitud (${res.status}): ${detail}`);
  }
  throw last ?? new AppError("provider_unavailable", `${label} no respondió.`, 503);
}

export function parseJsonReply<T extends z.ZodType>(label: string, text: string | null | undefined, schema: T): z.infer<T> {
  try {
    return schema.parse(JSON.parse(text ?? ""));
  } catch {
    throw new AppError("ai_schema", `${label} devolvió una respuesta con un formato inesperado.`, 502);
  }
}
