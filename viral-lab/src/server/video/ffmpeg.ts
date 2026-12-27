import { spawn } from "node:child_process";
import { env } from "@/server/env";

export interface RunOptions {
  timeoutMs?: number;
  signal?: AbortSignal;
  /** Recibe stdout línea a línea sin acumularlo en memoria. */
  onStdoutLine?: (line: string) => void;
  maxBuffer?: number;
}

export class ProcessError extends Error {
  constructor(message: string, public readonly stderrTail: string, public readonly timedOut = false) {
    super(message);
    this.name = "ProcessError";
  }
}

export function run(bin: string, args: string[], opts: RunOptions = {}): Promise<{ stdout: string; stderr: string }> {
  const { timeoutMs = 120_000, signal, onStdoutLine, maxBuffer = 48 * 1024 * 1024 } = opts;
  return new Promise((resolve, reject) => {
    const child = spawn(bin, args, { stdio: ["ignore", "pipe", "pipe"], signal });
    let stdout = "";
    let stderr = "";
    let pending = "";
    let timedOut = false;
    const timer = setTimeout(() => {
      timedOut = true;
      child.kill("SIGKILL");
    }, timeoutMs);

    child.stdout.setEncoding("utf8").on("data", (chunk: string) => {
      if (onStdoutLine) {
        const lines = (pending + chunk).split("\n");
        pending = lines.pop() ?? "";
        lines.forEach(onStdoutLine);
      } else {
        stdout += chunk;
        if (stdout.length > maxBuffer) child.kill("SIGKILL");
      }
    });
    child.stderr.setEncoding("utf8").on("data", (chunk: string) => {
      stderr += chunk;
      if (stderr.length > maxBuffer) stderr = stderr.slice(-maxBuffer / 2);
    });
    child.on("error", (error) => {
      clearTimeout(timer);
      const missing = (error as NodeJS.ErrnoException).code === "ENOENT";
      reject(missing ? new ProcessError(`No se encontró el ejecutable "${bin}". Instalá FFmpeg o definí su ruta.`, "") : error);
    });
    child.on("close", (code) => {
      clearTimeout(timer);
      if (pending && onStdoutLine) onStdoutLine(pending);
      if (code === 0) resolve({ stdout, stderr });
      else reject(new ProcessError(timedOut ? `${bin} superó el tiempo máximo` : `${bin} terminó con código ${code}`, stderr.slice(-2000), timedOut));
    });
  });
}

/**
 * `file,pipe` como únicos protocolos: un contenedor malicioso no puede hacer que FFmpeg
 * abra URLs ni otros archivos del servidor.
 */
const SAFE_INPUT = ["-protocol_whitelist", "file,pipe"];

export function ffmpeg(input: string, args: string[], opts: RunOptions & { before?: string[] } = {}) {
  return run(env().FFMPEG_PATH, ["-hide_banner", "-nostdin", "-y", ...SAFE_INPUT, ...(opts.before ?? []), "-i", input, ...args], opts);
}

export async function ffprobeJson(input: string, opts: RunOptions = {}): Promise<unknown> {
  const { stdout } = await run(env().FFPROBE_PATH, ["-v", "error", ...SAFE_INPUT, "-print_format", "json", "-show_format", "-show_streams", input], { timeoutMs: 30_000, ...opts });
  return JSON.parse(stdout);
}
