import { z } from "zod";
import type { OptimizerTool, SinglePlatform } from "./domain";

/** Salida de cada herramienta. El mismo esquema restringe a la IA, valida la respuesta y tipa la interfaz. */
const platform = z.enum(["tiktok", "instagram_reels", "youtube_shorts"]);

export const HOOK_TYPES = {
  visual: "Visuales", verbal: "Verbales", text: "De texto", curiosity: "De curiosidad", emotional: "Emocionales", identification: "De identificación",
} as const;
export type HookType = keyof typeof HOOK_TYPES;

export const optimizerSchemas = {
  hooks: z.object({
    hooks: z.array(z.object({
      type: z.enum(["visual", "verbal", "text", "curiosity", "emotional", "identification"]),
      hook: z.string().describe("El hook listo para usar: la frase exacta, el texto en pantalla o la acción visual"),
      execution: z.string().describe("Cómo filmarlo o editarlo con el material de este video"),
      why: z.string().describe("Por qué mejora la apertura actual, en una frase"),
    })).describe("Exactamente 10 hooks, con al menos uno de cada tipo"),
  }),
  script: z.object({
    script: z.array(z.object({
      moment: z.string().describe("Tramo, por ejemplo 0–3 s"),
      line: z.string().describe("Lo que se dice. Vacío si no se habla"),
      onScreen: z.string().describe("Qué se ve"),
      text: z.string().nullable().describe("Texto en pantalla"),
    })),
    estimatedSeconds: z.number(),
    kept: z.array(z.string()).describe("Qué se conservó de la voz original"),
    changed: z.array(z.string()).describe("Qué se cambió y por qué"),
  }),
  structure: z.object({
    order: z.array(z.object({ segment: z.number().int(), role: z.string(), note: z.string() })).describe("Intervalos en el nuevo orden propuesto, sin los eliminados"),
    remove: z.array(z.object({ segment: z.number().int(), reason: z.string() })),
    shorten: z.array(z.object({ segment: z.number().int(), toSeconds: z.number(), reason: z.string() })),
    highlight: z.array(z.object({ segment: z.number().int(), how: z.string() })),
    alternative: z.object({ name: z.string(), beats: z.array(z.string()), when: z.string().describe("Cuándo conviene esta alternativa") }),
    estimatedSeconds: z.number(),
  }),
  subtitles: z.object({
    fonts: z.array(z.object({ name: z.string(), use: z.string() })),
    size: z.string(),
    colors: z.array(z.object({ hex: z.string(), use: z.string() })),
    hierarchy: z.string(),
    animation: z.string(),
    position: z.string(),
    fixes: z.array(z.object({ time: z.number().nullable(), current: z.string(), suggestion: z.string() })).describe("Correcciones concretas sobre textos actuales, incluida la ortografía"),
    example: z.array(z.string()).describe("Primeras líneas de subtítulos ya partidas"),
  }),
  cta: z.object({
    ctas: z.array(z.object({
      text: z.string(), style: z.enum(["spoken", "on_screen", "caption", "visual"]), placement: z.string().describe("En qué momento del video va"), why: z.string(),
    })),
  }),
  captions: z.object({
    captions: z.array(z.object({ platform, caption: z.string(), firstLine: z.string().describe("Lo que se lee antes de tocar 'más'"), why: z.string() })),
  }),
  seo: z.object({
    keywords: z.array(z.object({ term: z.string(), intent: z.string().describe("Qué busca quien escribe eso"), where: z.string().describe("Dónde usarla: voz, texto en pantalla o descripción") })),
    hashtags: z.array(z.object({ tag: z.string(), role: z.enum(["topic", "niche", "format", "location"]), why: z.string() })),
    note: z.string(),
  }),
  cover: z.object({
    bestFrame: z.string().describe("Referencia F1, F2… del fotograma elegido"),
    why: z.string(),
    text: z.string().describe("Texto corto para la portada"),
    composition: z.string(),
    legibility: z.string(),
    alternatives: z.array(z.object({ frame: z.string(), idea: z.string() })),
  }),
} satisfies Record<OptimizerTool, z.ZodType>;

export type OptimizerRaw = { [K in OptimizerTool]: z.infer<(typeof optimizerSchemas)[K]> };

/** Portada: las referencias F1… se resuelven a segundos reales antes de guardar. */
export interface CoverOutput extends Omit<OptimizerRaw["cover"], "bestFrame" | "alternatives"> {
  best: { segment: number; time: number };
  alternatives: { segment: number; time: number; idea: string }[];
}
export type OptimizerOutput = Omit<OptimizerRaw, "cover"> & { cover: CoverOutput };
export type CaptionPlatform = SinglePlatform;
