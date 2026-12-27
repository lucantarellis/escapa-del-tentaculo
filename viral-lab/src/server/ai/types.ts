import type { z } from "zod";
import type { AIUsage } from "@/lib/types";

export type AIPart = { type: "text"; text: string } | { type: "image"; mime: "image/jpeg"; data: Buffer };

export interface ObjectRequest<T extends z.ZodType> {
  system: string;
  parts: AIPart[];
  schema: T;
  /** Nombre corto en snake_case; algunas APIs lo exigen. */
  name: string;
  effort?: "low" | "medium" | "high";
  maxTokens?: number;
  signal?: AbortSignal;
}

export interface ObjectResponse<T> { data: T; model: string; usage: AIUsage }

export interface WebResearchRequest<T extends z.ZodType> {
  system: string;
  prompt: string;
  schema: T;
  name: string;
  country?: string;
  maxSearches?: number;
  signal?: AbortSignal;
}

export interface WebResearchResponse<T> extends ObjectResponse<T> {
  /** Páginas que el buscador devolvió de verdad. Sirve para descartar enlaces inventados. */
  visited: { url: string; title: string }[];
}

/**
 * Contrato que cumple cada proveedor. El resto de la aplicación solo conoce esta interfaz,
 * así que cambiar de modelo no toca el análisis, el optimizador ni la investigación.
 */
export interface AIProvider {
  readonly id: "anthropic" | "openai" | "gemini";
  readonly model: string;
  generateObject<T extends z.ZodType>(req: ObjectRequest<T>): Promise<ObjectResponse<z.infer<T>>>;
  /** Solo existe en proveedores con búsqueda web verificable. */
  researchWeb?<T extends z.ZodType>(req: WebResearchRequest<T>): Promise<WebResearchResponse<z.infer<T>>>;
}
