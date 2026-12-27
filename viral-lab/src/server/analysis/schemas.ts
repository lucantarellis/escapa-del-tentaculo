import { z } from "zod";
import { CONTENT_CATEGORY_KEYS, EVALUATED_CATEGORIES, type ContentCategory, type EvaluatedCategory } from "@/lib/domain";

const categoryEnum = z.enum(CONTENT_CATEGORY_KEYS as [ContentCategory, ...ContentCategory[]]);
const evaluatedEnum = z.enum(EVALUATED_CATEGORIES as [EvaluatedCategory, ...EvaluatedCategory[]]);
const level = z.enum(["high", "medium", "low"]);

export const understandSchema = z.object({
  topic: z.string().describe("Tema en una frase corta"),
  summary: z.string().describe("Qué pasa en el video, en dos o tres frases, solo con lo que se ve y se escucha"),
  format: z.string().describe("Formato narrativo, por ejemplo: rutina diaria, tutorial paso a paso, talking head"),
  detectedCategory: categoryEnum,
  niches: z.array(categoryEnum).describe("Hasta tres nichos en los que encaja"),
  aesthetic: z.string().describe("Estética visual en pocas palabras"),
  language: z.string().describe("Código ISO 639-1 del idioma principal"),
  peopleOnScreen: z.boolean(),
  hasSpeech: z.boolean(),
  hasOnScreenText: z.boolean(),
  hasMusic: z.enum(["yes", "no", "unknown"]).describe("unknown si las mediciones no alcanzan para saberlo"),
  hookType: z.enum(["talking_head", "dynamic_visual", "static_visual", "text_led", "question", "product", "other"]),
  hasCta: z.boolean(),
  onScreenText: z.array(z.object({ time: z.number(), text: z.string() })).describe("Textos leídos en los fotogramas, con el segundo del fotograma"),
  flags: z.object({
    watermark: z.boolean().describe("Marca de agua o logo de otra app o plataforma"),
    qrCode: z.boolean(),
    borders: z.boolean().describe("Franjas o marcos que no son parte de la escena"),
    mostlyText: z.boolean().describe("El texto cubre la mayor parte de la pantalla en la mayoría de los fotogramas"),
    flagsEvidence: z.string().describe("En qué fotograma se ve cada marca. Vacío si no hay ninguna"),
  }),
});

export const evaluationSchema = z.object({
  summary: z.string().describe("Diagnóstico general en tres o cuatro frases"),
  categories: z.array(z.object({
    key: evaluatedEnum,
    applicable: z.boolean(),
    notApplicableReason: z.string().nullable(),
    confidence: level,
    summary: z.string(),
    criteria: z.array(z.object({
      key: z.string(),
      rating: z.enum(["0", "1", "2", "3", "4", "na"]),
      evidence: z.string(),
      timestamps: z.array(z.number()),
    })),
    strengths: z.array(z.string()),
    weaknesses: z.array(z.string()),
  })),
  hookSynergy: z.object({ rating: z.enum(["0", "1", "2", "3", "4", "na"]), explanation: z.string() }),
  timeline: z.array(z.object({
    segment: z.number().int(),
    verdict: z.enum(["strong", "good", "neutral", "weak", "critical"]),
    observation: z.string(),
    problem: z.string().nullable(),
    recommendation: z.string().nullable(),
    priority: z.enum(["high", "medium", "low", "none"]),
  })),
  priorities: z.array(z.object({
    title: z.string(),
    detail: z.string(),
    category: evaluatedEnum,
    priority: level,
    effort: level,
    timestamps: z.array(z.number()),
    signalRefs: z.array(z.string()).describe("Referencias S1, S2… de las señales que respaldan el cambio. Vacío si ninguna"),
  })),
  performance: z.object({ drivers: z.array(z.string()), risks: z.array(z.string()), statement: z.string() }),
});
export type RawEvaluation = z.infer<typeof evaluationSchema>;

export const trendFitSchema = z.object({
  matches: z.array(z.object({
    ref: z.string().describe("Referencia T1, T2… de la tendencia"),
    fits: z.boolean(),
    compatibility: level,
    reason: z.string(),
    howToApply: z.string(),
  })),
});
