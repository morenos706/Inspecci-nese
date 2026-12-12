import "server-only";
import { createHash, createHmac, timingSafeEqual } from "node:crypto";
import { env } from "@/lib/env";
import { storage } from "@/server/storage";

/** Llave de los sellos de firmas (SIGNATURE_SECRET o derivada de AUTH_SECRET). */
function signatureKey(): Buffer {
  const secret = env.SIGNATURE_SECRET || `incident-signature:${env.AUTH_SECRET}`;
  return createHash("sha256").update(secret).digest();
}

export const sha256 = (data: string | Uint8Array) => createHash("sha256").update(data).digest("hex");

/** Sello HMAC-SHA256 del servidor. */
export const sealOf = (payload: string) => createHmac("sha256", signatureKey()).update(payload).digest("hex");

/** Comparación en tiempo constante de dos huellas hexadecimales. */
export function sameHex(a: string, b: string) {
  const x = Buffer.from(a, "hex");
  const y = Buffer.from(b, "hex");
  return x.length === y.length && timingSafeEqual(x, y);
}

/** Coordenada con 6 decimales fijos: la BD (Decimal) devuelve "6.2442" para lo que se selló como "6.244200". */
export const coord = (v: string | null | undefined) => (v === null || v === undefined ? "" : Number(v).toFixed(6));

/** Lee un archivo guardado (trazo de firma, foto) o null si no existe. */
export async function readStored(key: string): Promise<Uint8Array | null> {
  const object = await storage()
    .get(key)
    .catch(() => null);
  if (!object) return null;
  return new Uint8Array(await new Response(object.body).arrayBuffer());
}

const PNG_MAGIC = [0x89, 0x50, 0x4e, 0x47];
/** Decodifica un data URL PNG de un trazo; null si no es un PNG válido. */
export function strokeBytes(dataUrl: string): Uint8Array | null {
  const bytes = new Uint8Array(Buffer.from(dataUrl.slice(dataUrl.indexOf(",") + 1), "base64"));
  return bytes.length < 200 || PNG_MAGIC.some((b, i) => bytes[i] !== b) ? null : bytes;
}
