import { notFound } from "next/navigation";
import { AppError } from "@/server/errors";

/** En páginas, un recurso ajeno o inexistente termina en el 404 de la app. */
export async function orNotFound<T>(promise: Promise<T>): Promise<T> {
  try {
    return await promise;
  } catch (error) {
    if (error instanceof AppError && error.code === "not_found") notFound();
    // Un identificador que no es UUID llega hasta Postgres como error de sintaxis.
    if ((error as { cause?: { code?: string } }).cause?.code === "22P02") notFound();
    throw error;
  }
}
