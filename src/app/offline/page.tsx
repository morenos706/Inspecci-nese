import { CloudOff } from "lucide-react";
import { OfflinePending } from "@/components/offline/offline-pending";

export const metadata = { title: "Sin conexión" };
export const dynamic = "force-static";

const LINKS = [
  { href: "/christmas/new", label: "Registrar avistamiento" },
  { href: "/christmas/new?kind=CAPTURE", label: "Registrar captura" },
  { href: "/christmas/handovers/new", label: "Entrega de turno" },
  { href: "/incidents/new", label: "Registrar novedad" },
  { href: "/christmas", label: "Tablero del Plan Navidad (última copia)" },
];

/** Respaldo del service worker: se muestra al abrir sin señal una pantalla que no está guardada. */
export default function OfflinePage() {
  return (
    <main className="mx-auto max-w-lg px-4 py-10">
      <div className="flex items-center gap-3">
        <span className="flex h-12 w-12 items-center justify-center rounded-full bg-warning-soft text-warning">
          <CloudOff className="h-6 w-6" aria-hidden />
        </span>
        <h1 className="font-display text-2xl font-semibold text-foreground">Sin conexión</h1>
      </div>
      <p className="mt-4 text-muted">
        Esta pantalla necesita señal. Sin conexión puedes seguir registrando: lo que guardes queda en este teléfono y se envía solo cuando vuelva la
        conexión.
      </p>
      <ul className="mt-6 space-y-2">
        {LINKS.map((l) => (
          <li key={l.href}>
            {/* Enlaces normales (no Link): sin señal, la navegación completa la atiende la copia guardada. */}
            {/* eslint-disable-next-line @next/next/no-html-link-for-pages -- navegación completa a propósito */}
            <a
              href={l.href}
              className="flex h-12 items-center rounded-lg border border-border bg-surface px-4 font-medium text-primary hover:bg-surface-muted"
            >
              {l.label}
            </a>
          </li>
        ))}
      </ul>
      <p className="mt-3 text-xs text-subtle">Solo abren las pantallas que visitaste con señal y que tu usuario tiene permitidas.</p>
      <OfflinePending />
    </main>
  );
}
