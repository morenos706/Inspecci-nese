import "server-only";
import { del, get, put } from "@vercel/blob";
import type { StorageProvider } from "@/server/storage/types";

/**
 * Vercel Blob en modo PRIVADO (despliegue en Vercel, donde el disco no es
 * persistente). Usa BLOB_READ_WRITE_TOKEN, que Vercel inyecta al conectar el
 * almacén al proyecto. Los archivos nunca tienen URL pública: se sirven por
 * /api/evidences con control de acceso, igual que con los otros proveedores.
 */
export function createVercelBlobStorage(): StorageProvider {
  return {
    async put(key, body, contentType) {
      await put(key, Buffer.from(body), { access: "private", contentType, addRandomSuffix: false, allowOverwrite: true });
    },
    async get(key) {
      const result = await get(key, { access: "private" });
      if (!result || result.statusCode !== 200) return null;
      return { body: result.stream, contentType: result.blob.contentType, contentLength: result.blob.size };
    },
    async delete(key) {
      await del(key);
    },
  };
}
