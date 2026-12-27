import { NextResponse, type NextRequest } from "next/server";
import { z } from "zod";
import { currentUser, type CurrentUser } from "@/server/auth";
import { env } from "@/server/env";
import { AppError, publicMessage } from "@/server/errors";
import { log } from "@/server/log";

type Ctx<P> = { params: Promise<P> };
type Handler<P> = (args: { req: NextRequest; user: CurrentUser; params: P }) => Promise<unknown>;

const uuid = z.string().uuid();

/**
 * Envuelve cada endpoint: sesión, rol, origen (CSRF), errores y forma de la respuesta.
 * Un endpoint sin este envoltorio queda público, así que los únicos que no lo usan son
 * el de autenticación, el de archivos firmados y el de salud.
 */
export function route<P extends Record<string, string> = Record<string, never>>(handler: Handler<P>, opts: { admin?: boolean } = {}) {
  return async (req: NextRequest, ctx: Ctx<P>): Promise<Response> => {
    try {
      if (req.method !== "GET" && req.method !== "HEAD") assertSameOrigin(req);
      const user = await currentUser();
      if (!user) throw new AppError("unauthenticated", "Tu sesión venció. Volvé a ingresar.", 401);
      if (opts.admin && user.role !== "admin") throw new AppError("forbidden", "Esta acción es solo para administradores.", 403);
      // Las rutas sin segmentos dinámicos reciben params indefinido.
      const params = (await ctx.params) ?? ({} as P);
      if ("id" in params && !uuid.safeParse(params.id).success) throw new AppError("not_found", "El recurso no existe.", 404);
      const result = await handler({ req, user, params });
      return result instanceof Response ? result : NextResponse.json(result ?? { ok: true });
    } catch (error) {
      return errorResponse(error, req);
    }
  };
}

export function errorResponse(error: unknown, req: NextRequest): Response {
  if (error instanceof z.ZodError) {
    const issue = error.issues[0];
    return NextResponse.json({ error: { code: "invalid_input", message: issue?.message ?? "Datos inválidos", field: issue?.path.join(".") } }, { status: 400 });
  }
  if (!(error instanceof AppError)) log("error", "http.unhandled", { path: req.nextUrl.pathname, method: req.method, error });
  const { code, message } = publicMessage(error);
  return NextResponse.json({ error: { code, message } }, { status: error instanceof AppError ? error.status : 500 });
}

function assertSameOrigin(req: NextRequest) {
  const origin = req.headers.get("origin");
  if (origin !== new URL(env().APP_URL).origin) throw new AppError("bad_origin", "Solicitud rechazada por seguridad.", 403);
}

export async function body<T extends z.ZodType>(req: NextRequest, schema: T): Promise<z.infer<T>> {
  let raw: unknown;
  try {
    raw = await req.json();
  } catch {
    throw new AppError("invalid_json", "El cuerpo de la solicitud no es JSON válido.");
  }
  return schema.parse(raw);
}

export const csvSchema = z.object({ csv: z.string().min(1, "El archivo está vacío.").max(2_000_000, "El archivo supera los 2 MB.") });
