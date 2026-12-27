import { ACCEPTED_VIDEO, type AcceptedMime } from "@/lib/domain";
import { api, putFile } from "@/lib/api";

export interface UploadLimits { maxMb: number; maxSeconds: number }
export interface LocalVideo { file: File; url: string; durationSec: number | null; width: number; height: number }

const EXTENSIONS = Object.values(ACCEPTED_VIDEO).flat();
export const ACCEPT = [...Object.keys(ACCEPTED_VIDEO), ...EXTENSIONS].join(",");

/** El tipo sale de la extensión: varios navegadores informan mal el MIME de los .mov. */
export const mimeOf = (file: File) => (Object.entries(ACCEPTED_VIDEO) as [AcceptedMime, readonly string[]][]).find(([, ext]) => ext.some((e) => file.name.toLowerCase().endsWith(e)))?.[0];

/** Primer filtro, para no esperar una subida que va a fallar. El servidor vuelve a validar todo. */
export async function inspect(file: File, limits: UploadLimits): Promise<LocalVideo> {
  if (!mimeOf(file)) throw new Error("Ese formato no se puede analizar. Usá MP4, MOV o WebM.");
  if (file.size === 0) throw new Error("El archivo está vacío.");
  if (file.size > limits.maxMb * 1024 * 1024) throw new Error(`El archivo pesa ${Math.round(file.size / 1024 / 1024)} MB y el máximo es ${limits.maxMb} MB.`);
  const url = URL.createObjectURL(file);
  const meta = await readMetadata(url);
  if (meta && meta.duration > limits.maxSeconds) {
    URL.revokeObjectURL(url);
    throw new Error(`El video dura ${Math.round(meta.duration / 60)} minutos y el máximo es ${Math.round(limits.maxSeconds / 60)}.`);
  }
  return { file, url, durationSec: meta?.duration ?? null, width: meta?.width ?? 0, height: meta?.height ?? 0 };
}

function readMetadata(url: string): Promise<{ duration: number; width: number; height: number } | null> {
  return new Promise((resolve) => {
    const el = document.createElement("video");
    const done = (value: { duration: number; width: number; height: number } | null) => { clearTimeout(timer); el.removeAttribute("src"); resolve(value); };
    // Un códec que el navegador no lee no significa que el video esté mal: lo decide el servidor.
    const timer = setTimeout(() => done(null), 6000);
    el.preload = "metadata";
    el.onloadedmetadata = () => done(Number.isFinite(el.duration) ? { duration: el.duration, width: el.videoWidth, height: el.videoHeight } : null);
    el.onerror = () => done(null);
    el.src = url;
  });
}

export async function uploadVideo(file: File, title: string, onProgress: (ratio: number) => void, signal: AbortSignal): Promise<string> {
  const { videoId, upload } = await api<{ videoId: string; upload: { url: string; method: string; headers: Record<string, string> } }>("/uploads", { body: { fileName: file.name, mime: mimeOf(file), sizeBytes: file.size, title: title.trim() || undefined }, signal });
  await putFile(upload, file, onProgress, signal);
  await api(`/uploads/${videoId}/complete`, { method: "POST", signal });
  return videoId;
}
