"use client";

import { useEffect, useRef, useState, useTransition, type FormEvent } from "react";
import { z } from "zod";
import { useRouter } from "next/navigation";
import { toast } from "sonner";
import { Clock } from "lucide-react";
import type { XmasShift } from "@/generated/prisma/enums";
import { Button } from "@/components/ui/button";
import { Card, CardBody, CardHeader } from "@/components/ui/card";
import { FormField } from "@/components/ui/form-field";
import { Input, Select, Textarea } from "@/components/ui/input";
import { StrokeField } from "@/components/christmas/stroke-field";
import { newClientId, useDeviceLocation } from "@/components/christmas/use-device-location";
import {
  handoverWindow,
  hour12,
  nextHandoverOpening,
  XMAS_EQUIPMENT_LABELS,
  XMAS_RAIN,
  XMAS_SHIFT_LABELS,
  XMAS_SHIFTS,
  XMAS_WIND,
  type HandoverWindow,
} from "@/lib/christmas";
import { enqueueOffline } from "@/lib/offline-queue";
import { localDateTimeInput } from "@/lib/utils";
import { xmasHandoverSchema } from "@/lib/validation/christmas";
import { saveXmasHandoverAction } from "@/server/actions/christmas.actions";

const dmy = (iso: string) => `${iso.slice(8, 10)}/${iso.slice(5, 7)}/${iso.slice(0, 4)}`;

/** Entrega de turno de un puesto con las firmas a mano de quien entrega y quien recibe. */
export function HandoverForm({
  sites,
  posts,
  names,
  window: serverWindow,
  nextOpening: serverNextOpening,
  canLate,
  today,
  minLateDate,
  preset,
}: {
  sites: { id: string; name: string }[];
  posts: string[];
  names: string[];
  window: HandoverWindow | null;
  nextOpening: string;
  canLate: boolean;
  today: string;
  minLateDate: string;
  preset: { siteId?: string; post?: string; shiftDate?: string; shift?: XmasShift };
}) {
  // Franja de entrega según el reloj del teléfono (la pantalla puede venir de la copia guardada sin señal).
  const [clock, setClock] = useState({ window: serverWindow, nextOpening: serverNextOpening });
  useEffect(() => {
    const tick = () => {
      const local = localDateTimeInput(new Date());
      setClock({ window: handoverWindow(local), nextOpening: nextHandoverOpening(local) });
    };
    const frame = requestAnimationFrame(tick);
    const timer = setInterval(tick, 30_000);
    return () => {
      cancelAnimationFrame(frame);
      clearInterval(timer);
    };
  }, []);
  const openWindow = clock.window;
  const nextOpening = clock.nextOpening;
  const [late, setLate] = useState(
    Boolean(canLate && preset.shiftDate && (!serverWindow || preset.shiftDate !== serverWindow.shiftDate || preset.shift !== serverWindow.shift)),
  );
  const [strokes, setStrokes] = useState<{ deliver: string | null; receiver: string | null }>({ deliver: null, receiver: null });
  const [errors, setErrors] = useState<Record<string, string[] | undefined>>({});
  const [pending, startTransition] = useTransition();
  const [location] = useDeviceLocation();
  const clientId = useRef(newClientId());
  const router = useRouter();
  const err = (f: string) => errors[f];
  const blocked = !openWindow && !late;

  function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const f = new FormData(event.currentTarget);
    const get = (k: string) => (f.get(k) as string | null) ?? "";
    const input = {
      siteId: get("siteId"),
      post: get("post"),
      deliverName: get("deliverName"),
      receiverName: get("receiverName"),
      companion: get("companion"),
      wind: get("wind"),
      rain: get("rain"),
      extinguisher: get("extinguisher"),
      radio: get("radio"),
      flashlight: get("flashlight"),
      notes: get("notes"),
      deliverStroke: strokes.deliver ?? "",
      receiverStroke: strokes.receiver ?? "",
      shiftDate: late ? get("shiftDate") : "",
      shift: late ? get("shift") : "",
      clientId: clientId.current,
      offline: false,
      ...(location.status === "OBTAINED" ? { latitude: location.latitude, longitude: location.longitude, accuracy: location.accuracy } : {}),
    };
    // Sin señal (o si el envío falla en el camino): se valida aquí, se guarda en el teléfono con la hora de la firma.
    async function saveOnPhone() {
      const payload = { ...input, offline: true, signedAt: localDateTimeInput(new Date()) };
      const parsed = xmasHandoverSchema.safeParse(payload);
      if (!parsed.success) {
        setErrors(z.flattenError(parsed.error).fieldErrors as Record<string, string[]>);
        toast.error("Revisa los campos marcados.");
        return;
      }
      const site = sites.find((s) => s.id === input.siteId)?.name ?? "";
      await enqueueOffline({
        kind: "xmas-handover",
        clientId: input.clientId,
        payload,
        label: ["Entrega de turno", site, input.post].filter(Boolean).join(" · "),
      });
      toast.success("Sin conexión: la entrega quedó guardada en el teléfono con sus firmas y se enviará sola cuando vuelva la señal.");
      router.push("/christmas");
    }
    startTransition(async () => {
      if (!navigator.onLine) return saveOnPhone();
      const result = await saveXmasHandoverAction(input).catch(() => null);
      if (!result) return saveOnPhone();
      setErrors(result.fieldErrors ?? {});
      if (!result.ok) {
        toast.error(result.message ?? "No se pudo guardar.");
        return;
      }
      toast.success(result.message);
      if (result.redirectTo) router.push(result.redirectTo);
      router.refresh();
    });
  }

  const select = (name: string, options: Record<string, string>, label: string) => (
    <FormField label={label} errors={err(name)} required>
      <Select name={name} defaultValue="">
        <option value="">Selecciona…</option>
        {Object.entries(options).map(([k, v]) => (
          <option key={k} value={k}>
            {v}
          </option>
        ))}
      </Select>
    </FormField>
  );

  return (
    <form onSubmit={submit} className="space-y-6" noValidate>
      <Card>
        <CardHeader title="Turno" />
        <CardBody className="space-y-4">
          <p className="flex items-start gap-2 rounded-lg bg-surface-muted p-3 text-sm" role="status">
            <Clock className="mt-0.5 h-4 w-4 shrink-0 text-subtle" aria-hidden />
            {openWindow ? (
              <span>
                Franja abierta: se entrega el turno de <strong>{XMAS_SHIFT_LABELS[openWindow.shift]}</strong> del {dmy(openWindow.shiftDate)}, hasta
                las {hour12(openWindow.closes)}
              </span>
            ) : (
              <span>
                La entrega solo se registra cerca del cambio de turno (6:00 a. m., 2:00 p. m. y 10:00 p. m.), desde 30 minutos antes hasta 2 horas
                después. La próxima franja abre a las <strong>{hour12(nextOpening)}</strong>
              </span>
            )}
          </p>
          {canLate && (
            <>
              <label className="flex items-center gap-2 text-sm">
                <input type="checkbox" checked={late} onChange={(e) => setLate(e.currentTarget.checked)} className="h-4 w-4" />
                Registrar una entrega atrasada (coordinación, últimos 7 días)
              </label>
              {late && (
                <div className="grid gap-4 sm:grid-cols-2">
                  <FormField label="Fecha del turno" errors={err("shiftDate")} required>
                    <Input name="shiftDate" type="date" min={minLateDate} max={today} defaultValue={preset.shiftDate ?? today} />
                  </FormField>
                  <FormField label="Turno" errors={err("shift")} required>
                    <Select name="shift" defaultValue={preset.shift ?? ""}>
                      <option value="">Selecciona…</option>
                      {XMAS_SHIFTS.map((s) => (
                        <option key={s} value={s}>
                          {XMAS_SHIFT_LABELS[s]}
                        </option>
                      ))}
                    </Select>
                  </FormField>
                </div>
              )}
            </>
          )}
        </CardBody>
      </Card>
      <Card>
        <CardHeader title="Puesto y personas" />
        <CardBody className="grid gap-4 sm:grid-cols-2">
          <FormField label="Sede" errors={err("siteId")} required>
            <Select name="siteId" defaultValue={preset.siteId ?? (sites.length === 1 ? sites[0]!.id : "")}>
              <option value="">Selecciona…</option>
              {sites.map((s) => (
                <option key={s.id} value={s.id}>
                  {s.name}
                </option>
              ))}
            </Select>
          </FormField>
          <FormField label="Puesto de observación" errors={err("post")} required>
            <Input name="post" list="xmas-posts" defaultValue={preset.post} maxLength={150} autoComplete="off" />
          </FormField>
          <FormField label="Quién entrega" errors={err("deliverName")} required>
            <Input name="deliverName" list="xmas-names" maxLength={120} autoComplete="off" />
          </FormField>
          <FormField label="Quién recibe" errors={err("receiverName")} required>
            <Input name="receiverName" list="xmas-names" maxLength={120} autoComplete="off" />
          </FormField>
          <FormField label="Brigadista acompañante" errors={err("companion")}>
            <Input name="companion" list="xmas-names" maxLength={120} autoComplete="off" />
          </FormField>
          <datalist id="xmas-posts">
            {posts.map((p) => (
              <option key={p} value={p} />
            ))}
          </datalist>
          <datalist id="xmas-names">
            {names.map((n) => (
              <option key={n} value={n} />
            ))}
          </datalist>
        </CardBody>
      </Card>
      <Card>
        <CardHeader title="Condiciones y equipos" />
        <CardBody className="grid gap-4 sm:grid-cols-3">
          {select("wind", XMAS_WIND, "Viento")}
          {select("rain", XMAS_RAIN, "Lluvia")}
          <div className="hidden sm:block" />
          {select("extinguisher", XMAS_EQUIPMENT_LABELS, "Red contraincendio / extintor")}
          {select("radio", XMAS_EQUIPMENT_LABELS, "Radio")}
          {select("flashlight", XMAS_EQUIPMENT_LABELS, "Linterna")}
          <FormField label="Novedades del turno" errors={err("notes")} className="sm:col-span-3" hint="Obligatorio si algún equipo tiene novedad.">
            <Textarea name="notes" rows={3} maxLength={3000} />
          </FormField>
        </CardBody>
      </Card>
      <Card>
        <CardHeader title="Firmas" description="Los avistamientos y capturas del puesto en ese turno quedan incluidos y sellados con la entrega." />
        <CardBody className="grid gap-6 sm:grid-cols-2">
          <StrokeField label="Firma de quien entrega" error={err("deliverStroke")?.[0]} onChange={(v) => setStrokes((s) => ({ ...s, deliver: v }))} />
          <StrokeField
            label="Firma de quien recibe"
            error={err("receiverStroke")?.[0]}
            onChange={(v) => setStrokes((s) => ({ ...s, receiver: v }))}
          />
        </CardBody>
      </Card>
      <div className="sticky bottom-16 -mx-4 border-t border-border bg-surface/95 px-4 py-3 backdrop-blur sm:static sm:mx-0 sm:border-0 sm:bg-transparent sm:p-0 lg:bottom-0">
        <Button type="submit" size="lg" loading={pending} disabled={blocked} className="w-full sm:w-auto">
          Registrar entrega de turno
        </Button>
      </div>
    </form>
  );
}
