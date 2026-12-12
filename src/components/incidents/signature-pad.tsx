"use client";

import { useEffect, useEffectEvent, useId, useRef, useState, useTransition, type PointerEvent } from "react";
import { useRouter } from "next/navigation";
import { toast } from "sonner";
import { Eraser, MapPin, PenLine } from "lucide-react";
import type { IncidentSignatureType, LocationStatus } from "@/generated/prisma/enums";
import { Button } from "@/components/ui/button";
import { SIGNATURE_INFO } from "@/lib/incidents";
import { signIncidentAction } from "@/server/actions/incidents.actions";

type Location = { status: LocationStatus; latitude?: number; longitude?: number; accuracy?: number };

function locate(): Promise<Location> {
  return new Promise((resolve) => {
    if (typeof navigator === "undefined" || !navigator.geolocation) return resolve({ status: "UNAVAILABLE" });
    navigator.geolocation.getCurrentPosition(
      (p) => resolve({ status: "OBTAINED", latitude: p.coords.latitude, longitude: p.coords.longitude, accuracy: p.coords.accuracy }),
      (e) => resolve({ status: e.code === e.PERMISSION_DENIED ? "DENIED" : "UNAVAILABLE" }),
      { enableHighAccuracy: true, timeout: 15_000, maximumAge: 60_000 },
    );
  });
}

/**
 * Firma manuscrita en pantalla. El trazo se envía como PNG junto con la
 * ubicación del dispositivo; el servidor sella la firma con la huella del
 * contenido de la novedad.
 */
export function SignaturePad({
  incidentId,
  type,
  signerName,
  requireLocation,
  label,
  autoOpen = false,
}: {
  incidentId: string;
  type: IncidentSignatureType;
  signerName: string;
  requireLocation: boolean;
  label?: string;
  autoOpen?: boolean;
}) {
  const dialogRef = useRef<HTMLDialogElement>(null);
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const drawing = useRef(false);
  const [hasStroke, setHasStroke] = useState(false);
  const [location, setLocation] = useState<Location | null>(null);
  const [locating, setLocating] = useState(false);
  const [pending, startTransition] = useTransition();
  const router = useRouter();
  const titleId = useId();
  const info = SIGNATURE_INFO[type];

  function setupCanvas() {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ratio = Math.max(window.devicePixelRatio || 1, 1);
    const rect = canvas.getBoundingClientRect();
    canvas.width = Math.round(rect.width * ratio);
    canvas.height = Math.round(rect.height * ratio);
    const ctx = canvas.getContext("2d")!;
    ctx.scale(ratio, ratio);
    ctx.lineWidth = 2.2;
    ctx.lineCap = "round";
    ctx.lineJoin = "round";
    ctx.strokeStyle = "#0f172a";
    setHasStroke(false);
  }

  async function refreshLocation() {
    setLocating(true);
    setLocation(await locate());
    setLocating(false);
  }

  function open() {
    dialogRef.current?.showModal();
    requestAnimationFrame(setupCanvas);
    void refreshLocation();
  }

  // Abre automáticamente al llegar con ?sign=TIPO (p. ej. tras registrar la novedad).
  const openFromLink = useEffectEvent(() => {
    if (!autoOpen) return;
    open();
    router.replace(`/incidents/${incidentId}`, { scroll: false });
  });
  useEffect(() => {
    const frame = requestAnimationFrame(() => openFromLink());
    return () => cancelAnimationFrame(frame);
  }, []);

  const point = (e: PointerEvent<HTMLCanvasElement>) => {
    const rect = e.currentTarget.getBoundingClientRect();
    return [e.clientX - rect.left, e.clientY - rect.top] as const;
  };
  function down(e: PointerEvent<HTMLCanvasElement>) {
    e.preventDefault();
    e.currentTarget.setPointerCapture(e.pointerId);
    drawing.current = true;
    const ctx = e.currentTarget.getContext("2d")!;
    const [x, y] = point(e);
    ctx.beginPath();
    ctx.moveTo(x, y);
    ctx.lineTo(x + 0.1, y + 0.1);
    ctx.stroke();
    setHasStroke(true);
  }
  function move(e: PointerEvent<HTMLCanvasElement>) {
    if (!drawing.current) return;
    const ctx = e.currentTarget.getContext("2d")!;
    const [x, y] = point(e);
    ctx.lineTo(x, y);
    ctx.stroke();
  }
  function up() {
    drawing.current = false;
  }

  const blocked = requireLocation && location?.status !== "OBTAINED";

  function submit() {
    const canvas = canvasRef.current;
    if (!canvas || !hasStroke || !location) return;
    startTransition(async () => {
      const result = await signIncidentAction({
        incidentId,
        type,
        stroke: canvas.toDataURL("image/png"),
        locationStatus: location.status,
        latitude: location.latitude,
        longitude: location.longitude,
        accuracy: location.accuracy,
      });
      if (result.ok) {
        dialogRef.current?.close();
        toast.success(result.message ?? "Firma registrada.");
        router.refresh();
      } else {
        toast.error(result.message ?? "No se pudo registrar la firma.");
      }
    });
  }

  return (
    <>
      <Button size="sm" onClick={open}>
        <PenLine className="h-4 w-4" aria-hidden /> {label ?? "Firmar"}
      </Button>
      <dialog ref={dialogRef} aria-labelledby={titleId} className="m-auto w-[calc(100%-1rem)] max-w-lg rounded-xl bg-surface p-0 shadow-xl">
        <div className="space-y-3 p-4 sm:p-5">
          <div>
            <h2 id={titleId} className="text-lg font-semibold">
              Firma de {info.title.toLowerCase()}
            </h2>
            <p className="mt-1 text-sm text-muted">{info.description}</p>
          </div>
          <div className="rounded-lg border-2 border-dashed border-border bg-white">
            <canvas
              ref={canvasRef}
              aria-label="Recuadro de firma: dibuja tu firma con el dedo o el mouse"
              className="block h-48 w-full touch-none cursor-crosshair"
              onPointerDown={down}
              onPointerMove={move}
              onPointerUp={up}
              onPointerCancel={up}
              onPointerLeave={up}
            />
          </div>
          <div className="flex items-center justify-between gap-2 text-sm">
            <span className="text-subtle">Firma: {signerName}</span>
            <Button variant="ghost" size="sm" onClick={setupCanvas} disabled={!hasStroke || pending}>
              <Eraser className="h-4 w-4" aria-hidden /> Borrar
            </Button>
          </div>
          <div className="flex items-start gap-2 rounded-lg bg-surface-muted p-3 text-sm" role="status">
            <MapPin className="mt-0.5 h-4 w-4 shrink-0 text-subtle" aria-hidden />
            <div className="flex-1">
              {locating || !location ? (
                "Obteniendo la ubicación del dispositivo…"
              ) : location.status === "OBTAINED" ? (
                <>Ubicación obtenida (precisión ±{Math.round(location.accuracy ?? 0)} m).</>
              ) : (
                <>
                  {location.status === "DENIED" ? "No diste permiso para usar la ubicación." : "No fue posible obtener la ubicación."}{" "}
                  {requireLocation ? "La ubicación es obligatoria para firmar: actívala y reintenta." : "La firma quedará sin ubicación."}
                </>
              )}
            </div>
            {!locating && location && location.status !== "OBTAINED" && (
              <Button variant="outline" size="sm" onClick={refreshLocation}>
                Reintentar
              </Button>
            )}
          </div>
          <p className="text-xs text-subtle">
            Al firmar declaras que la información es verídica. Se registran la fecha y hora, tu dirección IP, el dispositivo y la ubicación.
          </p>
        </div>
        <div className="flex flex-col-reverse gap-2 border-t border-border bg-surface-muted p-4 sm:flex-row sm:justify-end">
          <Button variant="outline" onClick={() => dialogRef.current?.close()} disabled={pending}>
            Cancelar
          </Button>
          <Button onClick={submit} loading={pending} disabled={!hasStroke || !location || locating || blocked}>
            Firmar
          </Button>
        </div>
      </dialog>
    </>
  );
}
