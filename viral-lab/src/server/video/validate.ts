import path from "node:path";
import { z } from "zod";
import { ACCEPTED_VIDEO, type AcceptedMime } from "@/lib/domain";
import type { VideoProbe } from "@/lib/types";
import { env } from "@/server/env";
import { AppError, PermanentError } from "@/server/errors";
import { ffprobeJson, ProcessError } from "./ffmpeg";

export function assertAcceptableUpload(input: { fileName: string; mime: string; sizeBytes: number }): { mime: AcceptedMime; ext: string } {
  const ext = path.extname(input.fileName).toLowerCase();
  const mime = input.mime as AcceptedMime;
  const extensions: readonly string[] | undefined = ACCEPTED_VIDEO[mime];
  if (!extensions) throw new AppError("bad_format", "Ese formato no es compatible. Usá MP4, MOV o WebM.", 415);
  if (!extensions.includes(ext)) throw new AppError("bad_format", "La extensión del archivo no coincide con su tipo.", 415);
  const maxMb = env().MAX_UPLOAD_MB;
  if (input.sizeBytes <= 0) throw new AppError("empty_file", "El archivo está vacío.");
  if (input.sizeBytes > maxMb * 1024 * 1024) throw new AppError("too_large", `El archivo supera el máximo de ${maxMb} MB.`, 413);
  return { mime, ext: ext === ".m4v" ? ".mp4" : ext };
}

/** Tipo real según los primeros bytes: el MIME que declara el navegador no alcanza. */
export function sniffContainer(head: Buffer): "mp4" | "webm" | null {
  if (head.length >= 12 && head.toString("latin1", 4, 8) === "ftyp") return "mp4";
  // Algunos MOV antiguos empiezan directo con otro átomo.
  if (head.length >= 8 && ["moov", "mdat", "wide", "free", "skip"].includes(head.toString("latin1", 4, 8))) return "mp4";
  if (head.length >= 4 && head.readUInt32BE(0) === 0x1a45dfa3) return "webm";
  return null;
}

export function assertMagicMatches(head: Buffer, mime: AcceptedMime) {
  const container = sniffContainer(head);
  const expected = mime === "video/webm" ? "webm" : "mp4";
  if (container !== expected) throw new PermanentError("bad_content", "El contenido del archivo no corresponde a un video válido.");
}

const probeSchema = z.object({
  format: z.object({
    format_name: z.string(),
    duration: z.coerce.number().optional(),
    bit_rate: z.coerce.number().optional(),
  }),
  streams: z.array(z.object({
    codec_type: z.string().optional(),
    codec_name: z.string().optional(),
    width: z.number().optional(),
    height: z.number().optional(),
    avg_frame_rate: z.string().optional(),
    r_frame_rate: z.string().optional(),
    duration: z.coerce.number().optional(),
    disposition: z.object({ attached_pic: z.number().optional() }).optional(),
    side_data_list: z.array(z.object({ rotation: z.number().optional() }).passthrough()).optional(),
  }).passthrough()),
});

const ALLOWED_CONTAINERS = ["mov", "mp4", "matroska", "webm"];

export async function probeVideo(file: string, signal?: AbortSignal): Promise<VideoProbe> {
  let raw: unknown;
  try {
    raw = await ffprobeJson(file, { signal });
  } catch (error) {
    if (error instanceof ProcessError && error.stderrTail) throw new PermanentError("unreadable", "No pudimos leer el video. Puede estar dañado o incompleto.");
    throw error;
  }
  const parsed = probeSchema.safeParse(raw);
  if (!parsed.success) throw new PermanentError("unreadable", "No pudimos leer la información del video.");
  const { format, streams } = parsed.data;
  if (!format.format_name.split(",").some((n) => ALLOWED_CONTAINERS.includes(n))) {
    throw new PermanentError("bad_container", "El contenedor del archivo no es MP4, MOV ni WebM.");
  }
  const video = streams.find((s) => s.codec_type === "video" && !s.disposition?.attached_pic);
  if (!video?.width || !video.height) throw new PermanentError("no_video", "El archivo no tiene una pista de video.");
  const audio = streams.find((s) => s.codec_type === "audio");
  const durationSec = format.duration ?? video.duration ?? 0;
  const max = env().MAX_VIDEO_SECONDS;
  if (!(durationSec >= 1)) throw new PermanentError("too_short", "El video dura menos de un segundo.");
  if (durationSec > max + 0.5) throw new PermanentError("too_long", `El video dura ${Math.round(durationSec)} segundos y el máximo es ${max}.`);
  if (video.width > 8192 || video.height > 8192) throw new PermanentError("too_big_frame", "La resolución del video es demasiado grande.");

  const rotation = Math.abs(video.side_data_list?.find((d) => d.rotation !== undefined)?.rotation ?? 0);
  const sideways = rotation === 90 || rotation === 270;
  return {
    container: format.format_name,
    durationSec,
    width: sideways ? video.height : video.width,
    height: sideways ? video.width : video.height,
    fps: parseRate(video.avg_frame_rate) || parseRate(video.r_frame_rate) || 30,
    videoCodec: video.codec_name ?? "desconocido",
    audioCodec: audio?.codec_name ?? null,
    bitrateKbps: format.bit_rate ? Math.round(format.bit_rate / 1000) : null,
  };
}

function parseRate(rate?: string): number {
  if (!rate) return 0;
  const [num, den] = rate.split("/").map(Number);
  const value = den ? num / den : num;
  return Number.isFinite(value) ? Math.round(value * 100) / 100 : 0;
}
