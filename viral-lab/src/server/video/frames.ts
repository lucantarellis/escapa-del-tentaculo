import fs from "node:fs/promises";
import path from "node:path";
import { ffmpeg } from "./ffmpeg";

export interface ExtractedFrame { time: number; file: string }

/** Extrae un JPEG por instante, con lado mayor de 768 px (suficiente para leer textos en pantalla). */
export async function extractFrames(input: string, times: number[], outDir: string, prefix: string, signal?: AbortSignal, maxSide = 768): Promise<ExtractedFrame[]> {
  const out: (ExtractedFrame | null)[] = new Array(times.length).fill(null);
  const queue = times.map((time, i) => ({ time, i }));
  const worker = async () => {
    for (let job = queue.shift(); job; job = queue.shift()) {
      const file = path.join(outDir, `${prefix}-${String(job.i).padStart(3, "0")}.jpg`);
      await ffmpeg(input, [
        "-frames:v", "1", "-an",
        "-vf", `scale='if(gt(iw,ih),min(${maxSide},iw),-2)':'if(gt(iw,ih),-2,min(${maxSide},ih))'`,
        "-q:v", "4", file,
      ], { before: ["-ss", job.time.toFixed(3)], signal, timeoutMs: 45_000 });
      // Buscar más allá del último cuadro no falla: simplemente no escribe nada.
      if (await fs.stat(file).then((s) => s.size > 0, () => false)) out[job.i] = { time: job.time, file };
    }
  };
  await Promise.all(Array.from({ length: 4 }, worker));
  return out.filter((f): f is ExtractedFrame => f !== null);
}

export async function extractAudio(input: string, outFile: string, signal?: AbortSignal) {
  await ffmpeg(input, ["-vn", "-ac", "1", "-ar", "16000", "-b:a", "48k", outFile], { signal, timeoutMs: 180_000 });
}
