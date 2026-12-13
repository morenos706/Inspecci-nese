"use client";

import { useEffect, useState } from "react";
import { Download, Share, Smartphone, X } from "lucide-react";
import { Button } from "@/components/ui/button";

interface BeforeInstallPromptEvent extends Event {
  prompt: () => Promise<void>;
  userChoice: Promise<{ outcome: "accepted" | "dismissed" }>;
}

const DISMISS_KEY = "amenazas:install-dismissed";

function isStandalone() {
  return window.matchMedia("(display-mode: standalone)").matches || (navigator as Navigator & { standalone?: boolean }).standalone === true;
}

/**
 * Invita a instalar el sistema como app en el celular (PWA). En Android/Chrome
 * usa el diálogo nativo; en iPhone explica cómo agregarla a la pantalla de inicio.
 * No aparece si ya está instalada o si el usuario la descartó.
 */
export function InstallAppCard() {
  const [mode, setMode] = useState<"prompt" | "ios" | null>(null);
  const [deferred, setDeferred] = useState<BeforeInstallPromptEvent | null>(null);

  useEffect(() => {
    let dismissed = false;
    try {
      dismissed = localStorage.getItem(DISMISS_KEY) === "1";
    } catch {}
    if (dismissed || isStandalone()) return;

    const onPrompt = (e: Event) => {
      e.preventDefault();
      setDeferred(e as BeforeInstallPromptEvent);
      setMode("prompt");
    };
    const onInstalled = () => setMode(null);
    window.addEventListener("beforeinstallprompt", onPrompt);
    window.addEventListener("appinstalled", onInstalled);
    // Safari de iPhone/iPad no tiene diálogo de instalación: se dan instrucciones.
    const ua = navigator.userAgent;
    const ios = /iPhone|iPad|iPod/.test(ua) || (ua.includes("Macintosh") && navigator.maxTouchPoints > 1);
    const timer = ios ? window.setTimeout(() => setMode("ios"), 0) : undefined;
    return () => {
      window.removeEventListener("beforeinstallprompt", onPrompt);
      window.removeEventListener("appinstalled", onInstalled);
      window.clearTimeout(timer);
    };
  }, []);

  if (!mode) return null;

  function dismiss() {
    try {
      localStorage.setItem(DISMISS_KEY, "1");
    } catch {}
    setMode(null);
  }

  async function install() {
    if (!deferred) return;
    await deferred.prompt();
    await deferred.userChoice.catch(() => null);
    setDeferred(null);
    setMode(null);
  }

  return (
    <section
      aria-label="Instalar la app"
      className="relative mb-6 flex items-start gap-3 overflow-hidden rounded-xl border border-prebel-sky bg-prebel-sky-soft p-4 pr-12"
    >
      <span className="flex h-11 w-11 shrink-0 items-center justify-center rounded-xl bg-primary text-white">
        <Smartphone className="h-5 w-5" aria-hidden />
      </span>
      <div className="min-w-0 text-sm">
        <p className="font-semibold text-brand-navy">Instala Amenazas SST en tu celular</p>
        {mode === "prompt" ? (
          <>
            <p className="mt-0.5 text-muted">Ábrela como una app desde la pantalla de inicio, a pantalla completa y con acceso sin conexión.</p>
            <Button size="sm" className="mt-3" onClick={install}>
              <Download className="h-4 w-4" aria-hidden />
              Instalar app
            </Button>
          </>
        ) : (
          <p className="mt-0.5 text-muted">
            En Safari toca <Share className="inline h-4 w-4 align-text-bottom" aria-label="Compartir" /> <b>Compartir</b> y luego{" "}
            <b>Agregar a pantalla de inicio</b>.
          </p>
        )}
      </div>
      <button
        type="button"
        onClick={dismiss}
        className="absolute right-1 top-1 flex h-11 w-11 items-center justify-center rounded-lg text-subtle hover:bg-white/60"
        aria-label="Descartar"
      >
        <X className="h-5 w-5" aria-hidden />
      </button>
    </section>
  );
}
