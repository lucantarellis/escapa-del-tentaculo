import dns from "node:dns";
import http from "node:http";
import https from "node:https";
import net from "node:net";
import zlib from "node:zlib";
import robotsParser from "robots-parser";
import { AppError } from "@/server/errors";

export const USER_AGENT = "ViralLabBot/1.0";
const MAX_BYTES = 4 * 1024 * 1024;

export interface FetchedDocument {
  status: number;
  url: string;
  text: string;
  contentType: string;
  etag: string | null;
  lastModified: string | null;
}
export interface FetchOptions { headers?: Record<string, string>; timeoutMs?: number }
export type FetchDocument = (url: string, options?: FetchOptions) => Promise<FetchedDocument>;

/** Rangos que un servidor no debería visitar por pedido de nadie: red local, loopback, metadatos de la nube. */
export function isPublicAddress(address: string): boolean {
  const mapped = address.toLowerCase().match(/^::ffff:(\d+\.\d+\.\d+\.\d+)$/);
  const ip = mapped ? mapped[1] : address;
  if (net.isIPv4(ip)) {
    const [a, b] = ip.split(".").map(Number);
    return !(
      a === 0 || a === 10 || a === 127 || a >= 224 || (a === 100 && b >= 64 && b <= 127) || (a === 169 && b === 254) ||
      (a === 172 && b >= 16 && b <= 31) || (a === 192 && (b === 168 || b === 0)) || (a === 198 && (b === 18 || b === 19))
    );
  }
  if (!net.isIPv6(ip)) return false;
  const low = ip.toLowerCase();
  return !(low === "::" || low === "::1" || /^f[cd]/.test(low) || /^fe[89ab]/.test(low) || low.startsWith("ff") || low.startsWith("::ffff:") || low.startsWith("64:ff9b:"));
}

export function assertPublicUrl(raw: string): URL {
  let url: URL;
  try {
    url = new URL(raw);
  } catch {
    throw new AppError("bad_url", "La dirección no es válida.");
  }
  if (url.protocol !== "https:" && url.protocol !== "http:") throw new AppError("bad_url", "Solo se admiten direcciones http o https.");
  if (url.username || url.password) throw new AppError("bad_url", "La dirección no puede incluir credenciales.");
  const host = url.hostname.replace(/^\[|\]$/g, "");
  if ((net.isIP(host) && !isPublicAddress(host)) || /(^|\.)(localhost|local|internal)$/i.test(host)) throw new AppError("bad_url", "Esa dirección apunta a una red privada.");
  return url;
}

/** La IP se valida en el momento de conectar, así un cambio de DNS entre medio no sirve para esquivarlo. */
const guardedLookup: net.LookupFunction = (hostname, options, callback) => {
  dns.lookup(hostname, { ...options, all: true }, (error, addresses) => {
    if (error) return callback(error, "", 0);
    const list = addresses as dns.LookupAddress[];
    const blocked = list.find((a) => !isPublicAddress(a.address));
    if (blocked || !list.length) return callback(new Error("La dirección apunta a una red privada"), "", 0);
    if ((options as { all?: boolean }).all) return (callback as unknown as (e: null, a: dns.LookupAddress[]) => void)(null, list);
    callback(null, list[0].address, list[0].family);
  });
};

function connectionMessage(error: NodeJS.ErrnoException, host: string): string {
  if (error.name === "TimeoutError" || error.code === "ETIMEDOUT") return `${host} no respondió a tiempo.`;
  if (error.code === "ENOTFOUND" || error.code === "EAI_AGAIN") return `No se encontró ${host}. Puede ser la dirección o la salida a internet de este servidor.`;
  if (error.code === "ECONNREFUSED" || error.code === "ECONNRESET") return `${host} rechazó la conexión.`;
  return error.message;
}

function request(url: URL, headers: Record<string, string>, timeoutMs: number): Promise<{ status: number; headers: http.IncomingHttpHeaders; body: Buffer }> {
  return new Promise((resolve, reject) => {
    const client = url.protocol === "https:" ? https : http;
    const req = client.get(url, { headers: { "user-agent": USER_AGENT, "accept-encoding": "gzip, br", "accept-language": "es,en;q=0.8", ...headers }, lookup: guardedLookup, signal: AbortSignal.timeout(timeoutMs) }, (res) => {
      const encoding = res.headers["content-encoding"];
      const stream = encoding === "gzip" ? res.pipe(zlib.createGunzip()) : encoding === "br" ? res.pipe(zlib.createBrotliDecompress()) : res;
      const chunks: Buffer[] = [];
      let size = 0;
      stream.on("data", (chunk: Buffer) => {
        size += chunk.length;
        if (size > MAX_BYTES) {
          req.destroy(new Error("El documento es demasiado grande"));
          return;
        }
        chunks.push(chunk);
      });
      stream.on("end", () => resolve({ status: res.statusCode ?? 0, headers: res.headers, body: Buffer.concat(chunks) }));
      stream.on("error", reject);
      res.on("error", reject);
    });
    req.on("error", (error: NodeJS.ErrnoException) => reject(new Error(connectionMessage(error, url.hostname), { cause: error })));
  });
}

export const fetchPublic: FetchDocument = async (raw, { headers = {}, timeoutMs = 20_000 } = {}) => {
  let url = assertPublicUrl(raw);
  for (let hop = 0; hop < 5; hop++) {
    const res = await request(url, headers, timeoutMs);
    if (res.status >= 300 && res.status < 400 && res.status !== 304 && res.headers.location) {
      url = assertPublicUrl(new URL(res.headers.location, url).toString());
      continue;
    }
    return {
      status: res.status, url: url.toString(), text: res.body.toString("utf8"), contentType: res.headers["content-type"] ?? "",
      etag: res.headers.etag ?? null, lastModified: res.headers["last-modified"] ?? null,
    };
  }
  throw new Error("Demasiadas redirecciones");
};

export class BlockedByRobots extends Error {
  constructor() {
    super("El sitio no permite la lectura automática de esta página (robots.txt). Se actualiza con carga manual.");
  }
}

/** Respeta robots.txt. Si el archivo no existe se permite; si el servidor falla, no se insiste. */
export async function assertRobotsAllow(target: string, fetchDocument: FetchDocument, cache = new Map<string, string>()) {
  const robotsUrl = new URL("/robots.txt", target).toString();
  let content = cache.get(robotsUrl);
  if (content === undefined) {
    const res = await fetchDocument(robotsUrl, { timeoutMs: 10_000 });
    if (res.status >= 500 || res.status === 401 || res.status === 403) throw new BlockedByRobots();
    content = res.status === 200 ? res.text : "";
    cache.set(robotsUrl, content);
  }
  const parse = robotsParser as unknown as (url: string, text: string) => { isAllowed(url: string, ua: string): boolean | undefined };
  if (parse(robotsUrl, content).isAllowed(target, USER_AGENT) === false) throw new BlockedByRobots();
}
