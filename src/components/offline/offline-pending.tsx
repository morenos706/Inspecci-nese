"use client";

import { useEffect, useState } from "react";
import { listQueue, QUEUE_CHANGED, type QueueItem } from "@/lib/offline-queue";

/** Registros guardados en el teléfono (página sin conexión, fuera del contenedor de la aplicación). */
export function OfflinePending() {
  const [items, setItems] = useState<QueueItem[]>([]);
  useEffect(() => {
    const load = () =>
      void listQueue()
        .then(setItems)
        .catch(() => setItems([]));
    const frame = requestAnimationFrame(load);
    window.addEventListener(QUEUE_CHANGED, load);
    return () => {
      cancelAnimationFrame(frame);
      window.removeEventListener(QUEUE_CHANGED, load);
    };
  }, []);
  if (items.length === 0) return null;
  return (
    <section className="mt-8 rounded-lg border border-border bg-surface p-4">
      <h2 className="font-semibold text-foreground">
        {items.length === 1 ? "1 registro guardado en el teléfono" : `${items.length} registros guardados en el teléfono`}
      </h2>
      <ul className="mt-2 space-y-1 text-sm text-muted">
        {items.map((i) => (
          <li key={i.clientId}>
            {i.label}
            {i.status === "error" ? <span className="text-danger"> · por revisar</span> : " · pendiente de envío"}
          </li>
        ))}
      </ul>
    </section>
  );
}
