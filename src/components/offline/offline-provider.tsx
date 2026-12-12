"use client";

import { createContext, use, useCallback, useEffect, useMemo, useState, useSyncExternalStore, type ReactNode } from "react";
import { useRouter } from "next/navigation";
import { toast } from "sonner";
import { CloudOff, RefreshCw, Trash2, TriangleAlert, UploadCloud } from "lucide-react";
import { offlinePagesFor } from "@/lib/offline";
import { discardQueued, flushQueue, listQueue, QUEUE_CHANGED, setQueueOwner, type QueueItem, type SentItem } from "@/lib/offline-queue";
import { APP_TIMEZONE, cn } from "@/lib/utils";

interface OfflineState {
  online: boolean;
  /** Registros guardados en el teléfono por quien tiene la sesión abierta. */
  items: QueueItem[];
  /** Registros de otras personas que esperan su inicio de sesión en este teléfono. */
  others: number;
  syncing: boolean;
  sendNow: () => Promise<void>;
  discard: (clientId: string) => Promise<void>;
}

const OfflineContext = createContext<OfflineState | null>(null);
export const useOffline = () => use(OfflineContext);

const SYNC_MS = 30_000;
const PRECACHE_KEY = "offline.precached";
const PRECACHE_EVERY_MS = 60 * 60_000;

function subscribeOnline(callback: () => void) {
  window.addEventListener("online", callback);
  window.addEventListener("offline", callback);
  return () => {
    window.removeEventListener("online", callback);
    window.removeEventListener("offline", callback);
  };
}
export const useOnline = () =>
  useSyncExternalStore(
    subscribeOnline,
    () => navigator.onLine,
    () => true,
  );

/** Registra el service worker y guarda en el teléfono las pantallas de campo (una vez por hora y usuario). */
async function registerServiceWorker(userId: string, pages: string[]) {
  if (process.env.NODE_ENV !== "production" || !("serviceWorker" in navigator) || !window.isSecureContext) return;
  try {
    await navigator.serviceWorker.register("/sw.js", { scope: "/" });
    const registration = await navigator.serviceWorker.ready;
    if (!navigator.onLine || pages.length === 0) return;
    const last = sessionStorage.getItem(PRECACHE_KEY)?.split("|");
    if (last && last[0] === userId && Date.now() - Number(last[1]) < PRECACHE_EVERY_MS) return;
    registration.active?.postMessage({ type: "precache", urls: pages });
    sessionStorage.setItem(PRECACHE_KEY, `${userId}|${Date.now()}`);
  } catch (error) {
    console.warn("Modo sin conexión no disponible:", error);
  }
}

/** Cierra sesión: borra las pantallas guardadas (la cola de registros se conserva). */
export function clearOfflinePages() {
  try {
    sessionStorage.removeItem(PRECACHE_KEY);
  } catch {
    /* sin almacenamiento */
  }
  navigator.serviceWorker?.controller?.postMessage({ type: "clear" });
}

export function OfflineProvider({ userId, permissions, children }: { userId: string; permissions: string[]; children: ReactNode }) {
  const online = useOnline();
  const router = useRouter();
  const [all, setAll] = useState<QueueItem[]>([]);
  const [syncing, setSyncing] = useState(false);
  const pages = useMemo(() => offlinePagesFor(permissions), [permissions]);

  const refresh = useCallback(() => {
    listQueue()
      .then(setAll)
      .catch(() => setAll([]));
  }, []);

  const report = useCallback(
    (sent: SentItem[], needsLogin: boolean) => {
      if (needsLogin) toast.warning("Tu sesión expiró. Inicia sesión para enviar los registros guardados en el teléfono.");
      if (sent.length === 1) {
        const [{ item, code, link }] = sent as [SentItem];
        const incident = item.kind === "incident";
        toast.success(incident ? `Novedad ${code} enviada. Falta firmar el reporte.` : `${item.label}: ${code} enviado.`, {
          action: link ? { label: incident ? "Firmar" : "Ver", onClick: () => router.push(link) } : undefined,
          duration: incident ? 15_000 : 6_000,
        });
      } else if (sent.length > 1) {
        const unsigned = sent.filter((s) => s.item.kind === "incident").length;
        toast.success(
          `${sent.length} registros guardados sin señal se enviaron.${unsigned ? ` ${unsigned} novedad(es) esperan la firma del reporte.` : ""}`,
          { action: unsigned ? { label: "Ver novedades", onClick: () => router.push("/incidents") } : undefined },
        );
      }
      if (sent.length) router.refresh();
    },
    [router],
  );

  const flush = useCallback(
    async (manual = false) => {
      setSyncing(true);
      try {
        const { sent, needsLogin } = await flushQueue(userId, manual);
        report(sent, needsLogin);
      } catch {
        /* IndexedDB no disponible */
      } finally {
        setSyncing(false);
      }
    },
    [userId, report],
  );

  useEffect(() => {
    setQueueOwner(userId);
    void registerServiceWorker(userId, pages);
    const frame = requestAnimationFrame(() => {
      refresh();
      void flush();
    });
    const timer = setInterval(() => void flush(), SYNC_MS);
    const onOnline = () => void flush();
    window.addEventListener(QUEUE_CHANGED, refresh);
    window.addEventListener("online", onOnline);
    return () => {
      cancelAnimationFrame(frame);
      clearInterval(timer);
      window.removeEventListener(QUEUE_CHANGED, refresh);
      window.removeEventListener("online", onOnline);
    };
  }, [userId, pages, refresh, flush]);

  const value = useMemo<OfflineState>(
    () => ({
      online,
      items: all.filter((i) => i.userId === userId),
      others: all.filter((i) => i.userId !== userId).length,
      syncing,
      sendNow: async () => {
        if (!navigator.onLine) {
          toast.info("Sin conexión. Los registros se enviarán solos cuando vuelva la señal.");
          return;
        }
        await flush(true);
      },
      discard: async (clientId: string) => {
        await discardQueued(clientId);
      },
    }),
    [online, all, userId, syncing, flush],
  );

  return <OfflineContext value={value}>{children}</OfflineContext>;
}

const when = (ms: number) => new Date(ms).toLocaleString("es-CO", { dateStyle: "short", timeStyle: "short", timeZone: APP_TIMEZONE });

/** Franja de estado: sin conexión y registros guardados en el teléfono pendientes de envío. */
export function OfflineStatus() {
  const state = useOffline();
  const [open, setOpen] = useState(false);
  if (!state) return null;
  const { online, items, others, syncing, sendNow, discard } = state;
  const errors = items.filter((i) => i.status === "error").length;
  if (online && items.length === 0 && others === 0) return null;

  return (
    <div
      className={cn(
        "mb-4 rounded-lg border p-3 text-sm",
        errors ? "border-danger/30 bg-danger-soft" : online ? "border-border bg-surface" : "border-amber-200 bg-warning-soft",
      )}
      role="status"
    >
      <div className="flex flex-wrap items-center gap-x-3 gap-y-2">
        {!online ? (
          <span className="flex items-center gap-2 font-medium text-warning">
            <CloudOff className="h-4 w-4 shrink-0" aria-hidden /> Sin conexión. Lo que registres se guarda en este teléfono y se envía solo al volver
            la señal.
          </span>
        ) : items.length > 0 ? (
          <span className="flex items-center gap-2 font-medium">
            {errors ? (
              <TriangleAlert className="h-4 w-4 shrink-0 text-danger" aria-hidden />
            ) : (
              <UploadCloud className="h-4 w-4 shrink-0 text-primary" aria-hidden />
            )}
            {items.length === 1 ? "1 registro guardado en el teléfono" : `${items.length} registros guardados en el teléfono`}
            {errors ? ` · ${errors} por revisar` : " · por enviar"}
          </span>
        ) : null}
        {items.length > 0 && (
          <span className="ml-auto flex gap-2">
            <button
              type="button"
              onClick={() => setOpen((o) => !o)}
              className="rounded-md px-2 py-1 font-medium text-primary hover:bg-surface-muted"
              aria-expanded={open}
            >
              {open ? "Ocultar" : `Ver (${items.length})`}
            </button>
            {online && (
              <button
                type="button"
                onClick={() => void sendNow()}
                disabled={syncing}
                className="flex items-center gap-1 rounded-md px-2 py-1 font-medium text-primary hover:bg-surface-muted disabled:opacity-60"
              >
                <RefreshCw className={cn("h-4 w-4", syncing && "animate-spin")} aria-hidden /> Enviar ahora
              </button>
            )}
          </span>
        )}
      </div>
      {others > 0 && (
        <p className="mt-2 text-xs text-muted">
          {others === 1 ? "Hay 1 registro" : `Hay ${others} registros`} de otra persona en este teléfono: se enviarán cuando esa persona inicie sesión
          aquí.
        </p>
      )}
      {open && items.length > 0 && (
        <ul className="mt-3 divide-y divide-border rounded-md border border-border bg-surface">
          {items.map((item) => (
            <li key={item.clientId} className="flex items-start justify-between gap-3 p-3">
              <div className="min-w-0">
                <p className="font-medium text-foreground">{item.label}</p>
                <p className="text-xs text-subtle">Guardado el {when(item.createdAt)}</p>
                {item.status === "error" ? (
                  <p className="mt-1 text-xs text-danger">{item.message}</p>
                ) : (
                  <p className="mt-1 text-xs text-muted">Pendiente de envío</p>
                )}
              </div>
              <button
                type="button"
                onClick={() => {
                  if (window.confirm("¿Descartar este registro? Se borrará del teléfono y no se enviará.")) void discard(item.clientId);
                }}
                className="flex shrink-0 items-center gap-1 rounded-md px-2 py-1 text-xs font-medium text-danger hover:bg-danger-soft"
              >
                <Trash2 className="h-3.5 w-3.5" aria-hidden /> Descartar
              </button>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}
