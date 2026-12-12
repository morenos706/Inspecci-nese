import "server-only";
import { notFound, redirect } from "next/navigation";
import { AuthenticationError, AuthorizationError, NotFoundError } from "@/server/errors";

/**
 * En páginas: convierte los errores del servicio en la respuesta de Next que
 * corresponde, en lugar de la pantalla de error genérica:
 *  - NotFoundError      → página 404
 *  - AuthorizationError → /forbidden (el registro existe pero no es de su alcance)
 *  - AuthenticationError → /login
 */
export async function orNotFound<T>(promise: Promise<T>): Promise<T> {
  try {
    return await promise;
  } catch (error) {
    if (error instanceof NotFoundError) notFound();
    if (error instanceof AuthorizationError) redirect("/forbidden");
    if (error instanceof AuthenticationError) redirect("/login");
    throw error;
  }
}
