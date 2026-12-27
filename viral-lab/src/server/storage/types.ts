export interface UploadTarget {
  url: string;
  method: "PUT";
  headers: Record<string, string>;
}

export interface StorageDriver {
  readonly id: "local" | "s3";
  createUploadTarget(key: string, opts: { contentType: string; sizeBytes: number; expiresInSec: number }): Promise<UploadTarget>;
  /** URL temporal para reproducir o ver un archivo privado. */
  signedUrl(key: string): Promise<string>;
  putFile(key: string, localPath: string, contentType: string): Promise<void>;
  downloadTo(key: string, localPath: string): Promise<void>;
  size(key: string): Promise<number | null>;
  readHead(key: string, bytes: number): Promise<Buffer>;
  deletePrefix(prefix: string): Promise<void>;
}

const KEY_PATTERN = /^[A-Za-z0-9_-]+(?:\/[A-Za-z0-9_-]+(?:\.[a-z0-9]{2,5})?)+$/;

/** Las claves las arma siempre el servidor; esto corta cualquier intento de salir del directorio. */
export function assertSafeKey(key: string) {
  if (key.length > 300 || !KEY_PATTERN.test(key)) throw new Error("Clave de almacenamiento inválida");
}

/** Vencimiento redondeado para que la misma imagen conserve su URL durante media hora y use la caché. */
export function signedExpiry(now = Date.now()): number {
  const half = 30 * 60;
  return (Math.floor(now / 1000 / half) + 3) * half;
}
