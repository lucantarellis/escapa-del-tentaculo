import http from "node:http";
import type { AddressInfo } from "node:net";
import { EVALUATED_CATEGORIES, criteriaOf } from "@/lib/domain";

/**
 * Servidor local que habla el protocolo de streaming de la API de Anthropic. Existe solo para las
 * pruebas: la aplicación usa su cliente real y se apunta acá con ANTHROPIC_BASE_URL.
 */
export interface StubCall { name: string; body: { system: { text: string }[] | string; messages: { content: { type: string; text?: string }[] | string }[]; output_config?: { format?: { schema?: { properties?: Record<string, unknown> } } } } }
type Reply = object | { __status: number; body?: object } | { __stop: string };
export type StubHandler = (call: StubCall) => Reply | undefined;

export interface Stub { url: string; calls: StubCall[]; handler: StubHandler | null; close(): Promise<void> }

export async function startAnthropicStub(port = 0): Promise<Stub> {
  const stub: Stub = { url: "", calls: [], handler: null, close: async () => {} };
  const server = http.createServer((req, res) => {
    let raw = "";
    req.on("data", (c) => (raw += c));
    req.on("end", () => {
      if (!req.url?.startsWith("/v1/messages")) return void res.writeHead(404).end("{}");
      const body = JSON.parse(raw) as StubCall["body"];
      const call = { name: identify(body), body };
      stub.calls.push(call);
      const reply = stub.handler?.(call) ?? defaultReply(call);
      if ("__status" in reply) {
        res.writeHead(reply.__status, { "content-type": "application/json" });
        return void res.end(JSON.stringify(reply.body ?? { type: "error", error: { type: "api_error", message: "stub" } }));
      }
      const stop = "__stop" in reply ? reply.__stop : "end_turn";
      stream(res, "__stop" in reply ? "" : JSON.stringify(reply), stop);
    });
  });
  await new Promise<void>((resolve) => server.listen(port, "127.0.0.1", resolve));
  stub.url = `http://127.0.0.1:${(server.address() as AddressInfo).port}`;
  stub.close = () => new Promise((resolve) => {
    server.closeAllConnections();
    server.close(() => resolve());
  });
  return stub;
}

function identify(body: StubCall["body"]): string {
  const keys = Object.keys(body.output_config?.format?.schema?.properties ?? {});
  if (keys.includes("detectedCategory")) return "understand";
  if (keys.includes("hookSynergy")) return "evaluate";
  if (keys.includes("matches")) return "trend_fit";
  if (keys.includes("newSignals")) return "platform_change";
  if (keys.includes("trends")) return "research";
  for (const [key, tool] of Object.entries({ hooks: "hooks", script: "script", order: "structure", fonts: "subtitles", ctas: "cta", captions: "captions", keywords: "seo", bestFrame: "cover" })) {
    if (keys.includes(key)) return tool;
  }
  return "unknown";
}

function stream(res: http.ServerResponse, text: string, stopReason: string) {
  res.writeHead(200, { "content-type": "text/event-stream" });
  const send = (type: string, data: object) => res.write(`event: ${type}\ndata: ${JSON.stringify({ type, ...data })}\n\n`);
  send("message_start", { message: { id: "msg_stub", type: "message", role: "assistant", model: "stub-model", content: [], stop_reason: null, stop_sequence: null, usage: { input_tokens: 100, output_tokens: 0 } } });
  send("content_block_start", { index: 0, content_block: { type: "text", text: "" } });
  for (let i = 0; i < text.length; i += 4000) send("content_block_delta", { index: 0, delta: { type: "text_delta", text: text.slice(i, i + 4000) } });
  send("content_block_stop", { index: 0 });
  send("message_delta", { delta: { stop_reason: stopReason, stop_sequence: null }, usage: { output_tokens: 200 } });
  send("message_stop", {});
  res.end();
}

const promptOf = (call: StubCall) => {
  const content = call.body.messages[0].content;
  return typeof content === "string" ? content : content.map((c) => c.text ?? "").join("\n");
};

export function defaultReply(call: StubCall): object {
  switch (call.name) {
    case "understand": return understandReply();
    case "evaluate": return evaluationReply(segmentsIn(promptOf(call)));
    case "trend_fit": return { matches: [...new Set(promptOf(call).match(/\bT\d+\b/g) ?? [])].map((ref) => ({ ref, fits: true, compatibility: "high", reason: "[prueba] Encaja con el tema.", howToApply: "[prueba] Abrí con esa idea en el primer plano." })) };
    case "hooks": return { hooks: ["visual", "verbal", "text", "curiosity", "emotional", "identification", "visual", "verbal", "text", "curiosity"].map((type, i) => ({ type, hook: `[prueba] Hook ${i + 1}`, execution: "Primer plano con la mano entrando a cuadro.", why: "Suma movimiento desde el segundo cero." })) };
    case "script": return { script: [{ moment: "0–3 s", line: "[prueba] Este error arruina tus videos.", onScreen: "Primer plano", text: "EL ERROR" }], estimatedSeconds: 12, kept: ["El tono directo"], changed: ["La promesa va primero"] };
    case "structure": return { order: [{ segment: 1, role: "Apertura", note: "Abre con acción" }, { segment: 0, role: "Contexto", note: "Explica" }, { segment: 99, role: "Inexistente", note: "No debería aparecer" }], remove: [{ segment: 2, reason: "No aporta" }], shorten: [{ segment: 3, toSeconds: 1.5, reason: "Se repite" }], highlight: [{ segment: 1, how: "Zoom" }], alternative: { name: "Resultado primero", beats: ["Resultado", "Proceso"], when: "Para audiencia nueva" }, estimatedSeconds: 9 };
    case "subtitles": return { fonts: [{ name: "Montserrat", use: "Cuerpo" }], size: "64 px", colors: [{ hex: "#FFFFFF", use: "Texto" }, { hex: "rojo", use: "Inválido" }], hierarchy: "Una idea por línea", animation: "Palabra por palabra", position: "Tercio medio", fixes: [{ time: 999, current: "ola", suggestion: "hola" }], example: ["Este error", "arruina tus videos"] };
    case "cta": return { ctas: [{ text: "[prueba] Guardalo para tu próxima edición", style: "spoken", placement: "Últimos dos segundos", why: "Pide una acción concreta" }] };
    case "captions": return { captions: ["tiktok", "instagram_reels", "youtube_shorts"].map((platform) => ({ platform, caption: `[prueba] Descripción para ${platform}`, firstLine: "[prueba] Primera línea", why: "Va al punto" })) };
    case "seo": return { keywords: [{ term: "cómo editar reels", intent: "Aprender", where: "Voz" }], hashtags: [{ tag: "edición de video", role: "topic", why: "Describe el tema" }], note: "Sin datos de volumen." };
    case "cover": return { bestFrame: "F1", why: "Mayor contraste", text: "EL ERROR", composition: "Centrada", legibility: "Buena", alternatives: [{ frame: "F2", idea: "Con texto" }, { frame: "F99", idea: "Inexistente" }] };
    case "platform_change": return { title: "[prueba] Cambió una regla", summary: "Resumen", importance: "high", newSignals: [], obsoleteRefs: ["S1"], adaptation: "Revisar la señal" };
    default: return { trends: [] };
  }
}

const segmentsIn = (prompt: string) => (prompt.match(/^Intervalo \d+:/gm) ?? []).length;

export function understandReply(overrides: object = {}) {
  return {
    topic: "Errores de edición", summary: "[prueba] Una voz anticipa un error común y muestra ejemplos.", format: "Consejo a cámara", detectedCategory: "educational", niches: ["educational", "tutorial"],
    aesthetic: "Gráfica y colorida", language: "es", peopleOnScreen: false, hasSpeech: true, hasOnScreenText: true, hasMusic: "unknown", hookType: "dynamic_visual", hasCta: false,
    onScreenText: [{ time: 0, text: "00:00" }, { time: 500, text: "fuera de duración" }],
    flags: { watermark: false, qrCode: false, borders: false, mostlyText: false, flagsEvidence: "" }, ...overrides,
  };
}

export function evaluationReply(segments: number, rating = "3") {
  const verdicts = ["strong", "good", "critical", "weak", "good", "neutral"];
  return {
    summary: "[prueba] El video abre con energía y pierde fuerza en el medio, cuando la imagen queda quieta.",
    categories: EVALUATED_CATEGORIES.map((key, i) => ({
      key, applicable: key !== "cta", notApplicableReason: key === "cta" ? "El video no busca una acción." : null, confidence: i % 3 === 0 ? "high" : "medium",
      summary: `[prueba] Resumen de ${key}.`,
      criteria: Object.keys(criteriaOf(key)).slice(0, 5).map((k, j) => ({ key: k, rating: key === "cta" ? "na" : j === 1 ? "2" : rating, evidence: "[prueba] Se ve en los primeros segundos.", timestamps: [0.5, 999] })),
      strengths: ["[prueba] Movimiento desde el inicio"], weaknesses: ["[prueba] Tramo quieto en el medio"],
    })),
    hookSynergy: { rating: "3", explanation: "[prueba] La imagen y la frase prometen lo mismo." },
    timeline: Array.from({ length: segments }, (_, i) => {
      const verdict = verdicts[i % verdicts.length];
      const bad = verdict === "critical" || verdict === "weak";
      return { segment: i, verdict, observation: `[prueba] Observación del intervalo ${i + 1}.`, problem: bad ? "[prueba] La imagen queda quieta." : null, recommendation: bad ? "[prueba] Recortá este tramo a un segundo." : null, priority: bad ? "high" : "none" };
    }),
    priorities: [
      { title: "[prueba] Recortar el tramo quieto", detail: "Sacá los tres segundos sin movimiento.", category: "retention", priority: "high", effort: "low", timestamps: [5], signalRefs: ["S1", "S999"] },
      { title: "[prueba] Reforzar el cierre", detail: "Volvé a la promesa inicial.", category: "storytelling", priority: "medium", effort: "medium", timestamps: [12], signalRefs: [] },
    ],
    performance: { drivers: ["[prueba] Apertura con movimiento"], risks: ["[prueba] Tramo sin estímulos"], statement: "[prueba] Buenas bases si se ajusta el ritmo." },
  };
}
