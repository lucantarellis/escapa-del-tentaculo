export class ApiError extends Error {
  constructor(public code: string, message: string, public status: number, public field?: string) {
    super(message);
  }
}

/** Cliente de la API propia. Todo error llega con un mensaje que se puede mostrar. */
export async function api<T = unknown>(path: string, init: { method?: string; body?: unknown; signal?: AbortSignal } = {}): Promise<T> {
  let res: Response;
  try {
    res = await fetch(`/api${path}`, {
      method: init.method ?? (init.body === undefined ? "GET" : "POST"), signal: init.signal, cache: "no-store",
      ...(init.body !== undefined && { headers: { "Content-Type": "application/json" }, body: JSON.stringify(init.body) }),
    });
  } catch (error) {
    if (init.signal?.aborted) throw error;
    throw new ApiError("network", "No hay conexión con el servidor. Revisá tu internet y probá de nuevo.", 0);
  }
  const data = (await res.json().catch(() => null)) as (T & { error?: { code: string; message: string; field?: string } }) | null;
  if (!res.ok) {
    if (res.status === 401 && typeof window !== "undefined") window.location.assign("/login");
    throw new ApiError(data?.error?.code ?? "unknown", data?.error?.message ?? "Algo falló. Probá de nuevo.", res.status, data?.error?.field);
  }
  return data as T;
}

export const errorMessage = (error: unknown) => (error instanceof ApiError ? error.message : "Algo falló. Probá de nuevo.");

/** Sube el archivo directo al almacenamiento, con progreso. `fetch` no informa el avance de una subida. */
export function putFile(target: { url: string; method: string; headers: Record<string, string> }, file: File, onProgress: (ratio: number) => void, signal: AbortSignal): Promise<void> {
  return new Promise((resolve, reject) => {
    const xhr = new XMLHttpRequest();
    xhr.open(target.method, target.url);
    for (const [k, v] of Object.entries(target.headers)) xhr.setRequestHeader(k, v);
    xhr.upload.onprogress = (e) => e.lengthComputable && onProgress(e.loaded / e.total);
    xhr.onload = () => {
      if (xhr.status >= 200 && xhr.status < 300) return resolve();
      let message = "La subida falló. Probá de nuevo.";
      try { message = JSON.parse(xhr.responseText).error.message; } catch { /* S3 responde XML */ }
      reject(new ApiError("upload", message, xhr.status));
    };
    xhr.onerror = () => reject(new ApiError("network", "Se cortó la conexión durante la subida. Probá de nuevo.", 0));
    xhr.onabort = () => reject(new ApiError("aborted", "Subida cancelada.", 0));
    signal.addEventListener("abort", () => xhr.abort(), { once: true });
    xhr.send(file);
  });
}
