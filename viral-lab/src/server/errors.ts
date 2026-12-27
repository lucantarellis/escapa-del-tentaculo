/** Error pensado para mostrarse a la persona usuaria. El resto se registra y se responde genérico. */
export class AppError extends Error {
  constructor(
    public readonly code: string,
    message: string,
    public readonly status = 400,
    public readonly details?: unknown,
  ) {
    super(message);
    this.name = "AppError";
  }
}

export const notFound = (what = "El recurso") => new AppError("not_found", `${what} no existe o no tenés acceso.`, 404);

/** Fallo del que no tiene sentido reintentar (archivo inválido, credencial rechazada, etc.). */
export class PermanentError extends AppError {
  constructor(code: string, message: string) {
    super(code, message, 422);
    this.name = "PermanentError";
  }
}

export function publicMessage(error: unknown): { code: string; message: string } {
  if (error instanceof AppError) return { code: error.code, message: error.message };
  return { code: "internal", message: "Algo falló de nuestro lado. Probá de nuevo en unos minutos." };
}
