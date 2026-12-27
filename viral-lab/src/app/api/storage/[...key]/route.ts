import { createReadStream, createWriteStream } from "node:fs";
import fs from "node:fs/promises";
import path from "node:path";
import { Readable, Transform } from "node:stream";
import { pipeline } from "node:stream/promises";
import type { ReadableStream as NodeWebStream } from "node:stream/web";
import type { NextRequest } from "next/server";
import { env } from "@/server/env";
import { AppError, notFound } from "@/server/errors";
import { errorResponse } from "@/server/http";
import { localPath, verifyLocalSignature } from "@/server/storage/local";

/** Archivos privados del almacenamiento local. La firma de la URL reemplaza a la sesión, igual que en S3. */
type Ctx = { params: Promise<{ key: string[] }> };

const TYPES: Record<string, string> = { ".mp4": "video/mp4", ".m4v": "video/mp4", ".mov": "video/quicktime", ".webm": "video/webm", ".jpg": "image/jpeg" };

async function resolve(req: NextRequest, ctx: Ctx, op: "get" | "put") {
  if (env().STORAGE_DRIVER !== "local") throw notFound("El archivo");
  const key = (await ctx.params).key.join("/");
  const grant = verifyLocalSignature(op, key, req.nextUrl.searchParams);
  if (!grant) throw new AppError("bad_signature", "El enlace venció. Recargá la página.", 403);
  return { key, file: localPath(key), size: grant.size };
}

export async function GET(req: NextRequest, ctx: Ctx) {
  try {
    const { file } = await resolve(req, ctx, "get");
    const stat = await fs.stat(file).catch(() => null);
    if (!stat?.isFile()) throw notFound("El archivo");
    const headers: Record<string, string> = {
      "Content-Type": TYPES[path.extname(file)] ?? "application/octet-stream",
      "Accept-Ranges": "bytes",
      "Cache-Control": "private, max-age=1800",
      "Content-Security-Policy": "sandbox; default-src 'none'",
      "X-Content-Type-Options": "nosniff",
    };
    const range = parseRange(req.headers.get("range"), stat.size);
    if (range === "invalid") return new Response(null, { status: 416, headers: { "Content-Range": `bytes */${stat.size}` } });
    const { start, end } = range ?? { start: 0, end: stat.size - 1 };
    headers["Content-Length"] = String(end - start + 1);
    if (range) headers["Content-Range"] = `bytes ${start}-${end}/${stat.size}`;
    const stream = createReadStream(file, { start, end });
    return new Response(Readable.toWeb(stream) as ReadableStream, { status: range ? 206 : 200, headers });
  } catch (error) {
    return errorResponse(error, req);
  }
}

function parseRange(header: string | null, size: number): { start: number; end: number } | null | "invalid" {
  const m = header?.match(/^bytes=(\d*)-(\d*)$/);
  if (!m || (!m[1] && !m[2])) return null;
  const start = m[1] ? Number(m[1]) : Math.max(0, size - Number(m[2]));
  const end = m[1] && m[2] ? Math.min(Number(m[2]), size - 1) : size - 1;
  return start > end || start >= size ? "invalid" : { start, end };
}

export async function PUT(req: NextRequest, ctx: Ctx) {
  try {
    const { file, size } = await resolve(req, ctx, "put");
    if (!size || !req.body) throw new AppError("empty_upload", "El archivo llegó vacío.");
    if (Number(req.headers.get("content-length") ?? size) !== size) throw new AppError("size_mismatch", "El tamaño del archivo no coincide con el declarado.");
    // El enlace sirve para una sola subida: un archivo ya validado no se puede reemplazar.
    if (await fs.stat(file).catch(() => null)) throw new AppError("already_uploaded", "Este archivo ya se subió.", 409);
    await fs.mkdir(path.dirname(file), { recursive: true });
    const partial = `${file}.${crypto.randomUUID()}.part`;
    let received = 0;
    const meter = new Transform({
      transform(chunk: Buffer, _encoding, done) {
        received += chunk.length;
        done(received > size ? new AppError("size_mismatch", "El archivo es más grande que lo declarado.", 413) : null, chunk);
      },
    });
    try {
      await pipeline(Readable.fromWeb(req.body as unknown as NodeWebStream), meter, createWriteStream(partial, { mode: 0o600 }));
      if (received !== size) throw new AppError("size_mismatch", "La subida se cortó antes de terminar. Probá de nuevo.");
      await fs.rename(partial, file);
    } finally {
      await fs.rm(partial, { force: true });
    }
    return new Response(null, { status: 200 });
  } catch (error) {
    return errorResponse(error, req);
  }
}
