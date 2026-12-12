"use client";

import { describeErrors, OFFLINE_SYNC_URL, syncOutcome, type OfflineKind } from "@/lib/offline";

/**
 * Cola de registros hechos sin señal, guardada en el teléfono (IndexedDB).
 * Cada registro lleva el `clientId` generado al llenarlo: si un envío se
 * repite, el servidor devuelve el mismo registro y nunca crea duplicados.
 * La cola sobrevive al cierre de sesión; solo se envían los registros de
 * quien tiene la sesión abierta.
 */

export interface QueueItem {
  clientId: string;
  kind: OfflineKind;
  payload: Record<string, unknown>;
  label: string;
  userId: string;
  createdAt: number;
  status: "pending" | "error";
  message: string;
}

export interface SentItem {
  item: QueueItem;
  code: string;
  link: string;
  duplicate: boolean;
}

const DB = "brigada-offline";
const STORE = "queue";
const OWNER_KEY = "offline.owner";
/** Se emite en `window` cada vez que la cola cambia. */
export const QUEUE_CHANGED = "offline-queue:changed";

function open(): Promise<IDBDatabase> {
  return new Promise((resolve, reject) => {
    const req = indexedDB.open(DB, 1);
    req.onupgradeneeded = () => req.result.createObjectStore(STORE, { keyPath: "clientId" });
    req.onsuccess = () => resolve(req.result);
    req.onerror = () => reject(req.error);
  });
}

async function run<T>(mode: IDBTransactionMode, fn: (store: IDBObjectStore) => IDBRequest<T> | void): Promise<T | undefined> {
  const db = await open();
  try {
    return await new Promise<T | undefined>((resolve, reject) => {
      const tx = db.transaction(STORE, mode);
      const req = fn(tx.objectStore(STORE));
      tx.oncomplete = () => resolve(req ? req.result : undefined);
      tx.onerror = () => reject(tx.error);
      tx.onabort = () => reject(tx.error);
    });
  } finally {
    db.close();
  }
}

const changed = () => window.dispatchEvent(new Event(QUEUE_CHANGED));

/** Usuario con la sesión abierta en este teléfono (lo fija el contenedor de la aplicación). */
export function setQueueOwner(userId: string) {
  try {
    localStorage.setItem(OWNER_KEY, userId);
  } catch {
    /* sin almacenamiento local */
  }
}
const owner = () => {
  try {
    return localStorage.getItem(OWNER_KEY) ?? "";
  } catch {
    return "";
  }
};

export async function listQueue(): Promise<QueueItem[]> {
  if (typeof indexedDB === "undefined") return [];
  const all = (await run<QueueItem[]>("readonly", (s) => s.getAll())) ?? [];
  return all.sort((a, b) => a.createdAt - b.createdAt);
}

/** Guarda en el teléfono un registro para enviarlo cuando vuelva la señal. */
export async function enqueueOffline(entry: { kind: OfflineKind; clientId: string; payload: Record<string, unknown>; label: string }) {
  const item: QueueItem = {
    ...entry,
    payload: { ...entry.payload, offline: true },
    userId: owner(),
    createdAt: Date.now(),
    status: "pending",
    message: "",
  };
  await run("readwrite", (s) => s.put(item));
  changed();
}

export async function discardQueued(clientId: string) {
  await run("readwrite", (s) => s.delete(clientId));
  changed();
}

let sending = false;

/**
 * Envía en orden los registros pendientes de quien tiene la sesión abierta.
 * `manual`: también reintenta los marcados con error.
 */
export async function flushQueue(userId: string, manual = false): Promise<{ sent: SentItem[]; needsLogin: boolean }> {
  const sent: SentItem[] = [];
  if (sending || !navigator.onLine) return { sent, needsLogin: false };
  sending = true;
  let needsLogin = false;
  try {
    for (const item of await listQueue()) {
      if (item.userId !== userId || (item.status === "error" && !manual)) continue;
      let response: Response;
      try {
        response = await fetch(OFFLINE_SYNC_URL, {
          method: "POST",
          credentials: "same-origin",
          headers: { "Content-Type": "application/json", Accept: "application/json" },
          body: JSON.stringify({ kind: item.kind, payload: item.payload }),
          // Sin cookie de sesión el proxy redirige al inicio de sesión: nunca se toma como enviado.
          redirect: "manual",
        });
      } catch {
        break; // sin señal otra vez: se reintenta después
      }
      const data = (await response.json().catch(() => ({}))) as {
        code?: string;
        link?: string;
        ok?: boolean;
        duplicate?: boolean;
        message?: string;
        fieldErrors?: Record<string, string[]>;
      };
      const outcome = response.type === "opaqueredirect" || response.redirected ? "login" : syncOutcome(response.status);
      if (outcome === "sent" && data.ok === true) {
        await run("readwrite", (s) => s.delete(item.clientId));
        sent.push({ item, code: data.code ?? "", link: data.link ?? "", duplicate: Boolean(data.duplicate) });
        continue;
      }
      if (outcome === "login") {
        needsLogin = true;
        break;
      }
      if (outcome === "retry" || outcome === "sent") break; // respuesta inesperada: se reintenta luego
      await run("readwrite", (s) =>
        s.put({ ...item, status: "error", message: describeErrors(data.message ?? "No se pudo registrar.", data.fieldErrors) } satisfies QueueItem),
      );
    }
  } finally {
    sending = false;
    changed();
  }
  return { sent, needsLogin };
}
