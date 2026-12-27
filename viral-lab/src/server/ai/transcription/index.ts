import fs from "node:fs/promises";
import path from "node:path";
import { z } from "zod";
import type { Transcript, TranscriptSegment } from "@/lib/types";
import { env, type Env } from "@/server/env";
import { AppError } from "@/server/errors";
import { run } from "@/server/video/ffmpeg";
import { callApi } from "../http";

export interface TranscriptionProvider {
  readonly id: "deepgram" | "openai" | "whispercpp";
  /** Recibe audio mono de 16 kHz en MP3 (`file`) y el idioma esperado. */
  transcribe(file: string, language: string, signal?: AbortSignal): Promise<{ language: string | null; segments: TranscriptSegment[] }>;
}

const deepgram: TranscriptionProvider = {
  id: "deepgram",
  async transcribe(file, language, signal) {
    const { DEEPGRAM_API_KEY, DEEPGRAM_BASE_URL, DEEPGRAM_MODEL } = env();
    const query = new URLSearchParams({ model: DEEPGRAM_MODEL, language, smart_format: "true", utterances: "true" });
    const raw = await callApi("Deepgram", `${DEEPGRAM_BASE_URL}/listen?${query}`, {
      method: "POST",
      signal,
      headers: { Authorization: `Token ${DEEPGRAM_API_KEY}`, "Content-Type": "audio/mpeg" },
      body: new Uint8Array(await fs.readFile(file)),
    });
    const reply = z.object({ results: z.object({ utterances: z.array(z.object({ start: z.number(), end: z.number(), transcript: z.string() })).default([]) }) }).parse(raw);
    return { language, segments: reply.results.utterances.map((u) => ({ start: u.start, end: u.end, text: u.transcript })) };
  },
};

const openai: TranscriptionProvider = {
  id: "openai",
  async transcribe(file, language, signal) {
    const { OPENAI_API_KEY, OPENAI_BASE_URL, OPENAI_TRANSCRIPTION_MODEL } = env();
    const form = new FormData();
    form.set("file", new Blob([new Uint8Array(await fs.readFile(file))], { type: "audio/mpeg" }), "audio.mp3");
    form.set("model", OPENAI_TRANSCRIPTION_MODEL);
    form.set("language", language);
    form.set("response_format", "verbose_json");
    form.set("timestamp_granularities[]", "segment");
    const raw = await callApi("La transcripción de OpenAI", `${OPENAI_BASE_URL}/audio/transcriptions`, {
      method: "POST", signal, headers: { Authorization: `Bearer ${OPENAI_API_KEY}` }, body: form,
    });
    const reply = z.object({
      language: z.string().nullish(),
      segments: z.array(z.object({ start: z.number(), end: z.number(), text: z.string(), no_speech_prob: z.number().optional() })).default([]),
    }).parse(raw);
    // Whisper tiende a "escuchar" frases en la música: se descartan los tramos que él mismo marca como sin voz.
    return { language: reply.language ?? language, segments: reply.segments.filter((s) => (s.no_speech_prob ?? 0) < 0.6).map(({ start, end, text }) => ({ start, end, text })) };
  },
};

/** whisper.cpp instalado en el servidor: gratis y sin enviar el audio a terceros. */
const whispercpp: TranscriptionProvider = {
  id: "whispercpp",
  async transcribe(file, language, signal) {
    const { WHISPER_CPP_BIN, WHISPER_CPP_MODEL } = env();
    const out = path.join(path.dirname(file), "whisper");
    await run(WHISPER_CPP_BIN!, ["-m", WHISPER_CPP_MODEL!, "-f", file, "-l", language, "-oj", "-of", out, "-np"], { signal, timeoutMs: 900_000 });
    return parseWhisperCpp(await fs.readFile(`${out}.json`, "utf8"));
  },
};

export function parseWhisperCpp(json: string) {
  const reply = z.object({
    result: z.object({ language: z.string().optional() }).optional(),
    transcription: z.array(z.object({ offsets: z.object({ from: z.number(), to: z.number() }), text: z.string() })),
  }).parse(JSON.parse(json));
  return {
    language: reply.result?.language ?? null,
    segments: reply.transcription.map((s) => ({ start: s.offsets.from / 1000, end: s.offsets.to / 1000, text: s.text.trim() })).filter((s) => s.text && !/^[[(].*[\])]$/.test(s.text)),
  };
}

const READY: Record<TranscriptionProvider["id"], (e: Env) => boolean> = {
  deepgram: (e) => Boolean(e.DEEPGRAM_API_KEY),
  openai: (e) => Boolean(e.OPENAI_API_KEY),
  whispercpp: (e) => Boolean(e.WHISPER_CPP_BIN && e.WHISPER_CPP_MODEL),
};

export function transcriptionProvider(): TranscriptionProvider | null {
  const e = env();
  if (e.TRANSCRIPTION_PROVIDER === "none") return null;
  const all = [deepgram, openai, whispercpp];
  const pool = e.TRANSCRIPTION_PROVIDER === "auto" ? all : all.filter((p) => p.id === e.TRANSCRIPTION_PROVIDER);
  return pool.find((p) => READY[p.id](e)) ?? null;
}

export function transcriptionStatus() {
  const provider = transcriptionProvider();
  return { ready: Boolean(provider), provider: provider?.id ?? null };
}

export async function transcribe(audioFile: string, language: string, signal?: AbortSignal): Promise<Transcript> {
  const provider = transcriptionProvider();
  if (!provider) {
    return { status: "skipped", provider: null, language: null, text: "", segments: [], note: "No hay un proveedor de transcripción configurado: lo que se dice en el video no se evaluó." };
  }
  try {
    const { language: detected, segments } = await provider.transcribe(audioFile, language, signal);
    const clean = segments.map((s) => ({ ...s, text: s.text.trim() })).filter((s) => s.text && s.end > s.start);
    return { status: clean.length ? "ok" : "no_speech", provider: provider.id, language: detected, text: clean.map((s) => s.text).join(" "), segments: clean };
  } catch (error) {
    if (signal?.aborted) throw error;
    // Un fallo acá no invalida el resto del análisis: se informa como límite.
    const reason = error instanceof AppError ? error.message : "Falló la transcripción.";
    return { status: "failed", provider: provider.id, language: null, text: "", segments: [], note: `No pudimos transcribir la voz. ${reason}` };
  }
}
