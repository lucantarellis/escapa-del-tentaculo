import { createHmac, timingSafeEqual } from "node:crypto";
import fs from "node:fs/promises";
import path from "node:path";
import { env } from "@/server/env";
import { assertSafeKey, signedExpiry, type StorageDriver } from "./types";

type Op = "get" | "put";

function sign(op: Op, key: string, exp: number, extra: string): string {
  return createHmac("sha256", `storage:${env().BETTER_AUTH_SECRET}`).update(`${op}\n${key}\n${exp}\n${extra}`).digest("base64url");
}

export function verifyLocalSignature(op: Op, key: string, params: URLSearchParams): { size: number | null } | null {
  const exp = Number(params.get("exp"));
  const sig = params.get("sig") ?? "";
  const size = params.get("size") ?? "";
  if (!Number.isFinite(exp) || exp * 1000 < Date.now()) return null;
  const expected = Buffer.from(sign(op, key, exp, size));
  const received = Buffer.from(sig);
  if (expected.length !== received.length || !timingSafeEqual(expected, received)) return null;
  return { size: size ? Number(size) : null };
}

export function localPath(key: string): string {
  assertSafeKey(key);
  const root = path.resolve(/* turbopackIgnore: true */ env().STORAGE_LOCAL_DIR);
  const full = path.resolve(root, key);
  if (!full.startsWith(root + path.sep)) throw new Error("Clave de almacenamiento inválida");
  return full;
}

export const localStorageDriver: StorageDriver = {
  id: "local",
  async createUploadTarget(key, { contentType, sizeBytes, expiresInSec }) {
    assertSafeKey(key);
    const exp = Math.floor(Date.now() / 1000) + expiresInSec;
    const sig = sign("put", key, exp, String(sizeBytes));
    return {
      url: `/api/storage/${key}?exp=${exp}&size=${sizeBytes}&sig=${sig}`,
      method: "PUT",
      headers: { "Content-Type": contentType },
    };
  },
  async signedUrl(key) {
    assertSafeKey(key);
    const exp = signedExpiry();
    return `/api/storage/${key}?exp=${exp}&sig=${sign("get", key, exp, "")}`;
  },
  async putFile(key, source) {
    const target = localPath(key);
    await fs.mkdir(path.dirname(target), { recursive: true });
    await fs.copyFile(source, target);
  },
  async downloadTo(key, target) {
    await fs.copyFile(localPath(key), target);
  },
  async size(key) {
    try {
      return (await fs.stat(localPath(key))).size;
    } catch {
      return null;
    }
  },
  async readHead(key, bytes) {
    const handle = await fs.open(localPath(key), "r");
    try {
      const buffer = Buffer.alloc(bytes);
      const { bytesRead } = await handle.read(buffer, 0, bytes, 0);
      return buffer.subarray(0, bytesRead);
    } finally {
      await handle.close();
    }
  },
  async deletePrefix(prefix) {
    await fs.rm(localPath(prefix), { recursive: true, force: true });
  },
};
