"use client";

import { z } from "zod";
import { useEffect, useRef, useState, useTransition, type FormEvent } from "react";
import { useRouter } from "next/navigation";
import { toast } from "sonner";
import { Camera, Eye, Flame, MapPin, X } from "lucide-react";
import type { XmasKind } from "@/generated/prisma/enums";
import { Button } from "@/components/ui/button";
import { Card, CardBody, CardHeader } from "@/components/ui/card";
import { Checkbox } from "@/components/ui/checkbox";
import { FormField } from "@/components/ui/form-field";
import { Input, Select, Textarea } from "@/components/ui/input";
import { newClientId, shrinkPhoto, useDeviceLocation } from "@/components/christmas/use-device-location";
import {
  XMAS_BALLOON_STATES,
  XMAS_CAPTURE_STATES,
  XMAS_DIRECTIONS,
  XMAS_MAX_PHOTOS,
  XMAS_RECORD_MAX_DAYS_BACK,
  XMAS_TRAJECTORIES,
} from "@/lib/christmas";
import { enqueueOffline } from "@/lib/offline-queue";
import { cn, localDateTimeInput } from "@/lib/utils";
import { xmasRecordSchema } from "@/lib/validation/christmas";
import { saveXmasRecordAction } from "@/server/actions/christmas.actions";

const REMEMBER = "xmas.record.defaults";
const remembered = (): { siteId?: string; post?: string; reporterName?: string } => {
  try {
    return JSON.parse(localStorage.getItem(REMEMBER) ?? "{}");
  } catch {
    return {};
  }
};

/** Registro rápido en campo de un avistamiento o una captura de globo. */
export function RecordForm({
  initialKind,
  sites,
  posts,
  names,
  now,
  minDateTime,
}: {
  initialKind: XmasKind;
  sites: { id: string; name: string }[];
  posts: string[];
  names: string[];
  now: string;
  minDateTime: string;
}) {
  const [kind, setKind] = useState<XmasKind>(initialKind);
  const [photos, setPhotos] = useState<string[]>([]);
  const [errors, setErrors] = useState<Record<string, string[] | undefined>>({});
  const [pending, startTransition] = useTransition();
  const [location, retryLocation] = useDeviceLocation();
  const clientId = useRef(newClientId());
  const formRef = useRef<HTMLFormElement>(null);
  const router = useRouter();
  // Sede, puesto y nombre del último registro en este teléfono (se aplican tras montar: evita diferencias con el servidor).
  useEffect(() => {
    const d = remembered();
    for (const [name, value] of Object.entries(d)) {
      const el = formRef.current?.elements.namedItem(name) as HTMLInputElement | null;
      if (el && value && !el.value) el.value = value;
    }
  }, []);
  // La pantalla puede venir de la copia guardada en el teléfono: la hora sugerida y los límites se toman del reloj del teléfono.
  useEffect(() => {
    const el = formRef.current?.elements.namedItem("occurredAt") as HTMLInputElement | null;
    if (!el) return;
    const current = localDateTimeInput(new Date());
    el.max = current;
    el.min = localDateTimeInput(new Date(Date.now() - XMAS_RECORD_MAX_DAYS_BACK * 86_400_000));
    if (el.value === now) el.value = current;
  }, [now]);
  const err = (f: string) => errors[f];
  const capture = kind === "CAPTURE";

  async function addPhotos(files: FileList | null) {
    if (!files) return;
    const room = XMAS_MAX_PHOTOS - photos.length;
    const list = [...files].slice(0, room);
    try {
      const shrunk = await Promise.all(list.map((f) => shrinkPhoto(f)));
      setPhotos((p) => [...p, ...shrunk].slice(0, XMAS_MAX_PHOTOS));
    } catch {
      toast.error("No fue posible leer la foto. Intenta con otra.");
    }
  }

  function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const f = new FormData(event.currentTarget);
    const get = (k: string) => (f.get(k) as string | null) ?? "";
    const input = {
      kind,
      occurredAt: get("occurredAt"),
      siteId: get("siteId"),
      post: get("post"),
      reporterName: get("reporterName"),
      direction: get("direction"),
      quantity: capture ? 1 : Number(get("quantity") || 1),
      balloonState: get("balloonState"),
      trajectory: get("trajectory"),
      captureState: get("captureState"),
      landingPlace: get("landingPlace"),
      fireStarted: f.get("fireStarted") === "on",
      actionTaken: get("actionTaken"),
      observations: get("observations"),
      photos: capture ? photos : [],
      clientId: clientId.current,
      offline: false,
      ...(location.status === "OBTAINED" ? { latitude: location.latitude, longitude: location.longitude, accuracy: location.accuracy } : {}),
    };
    const label = () => {
      const site = sites.find((s) => s.id === input.siteId)?.name ?? "";
      return [capture ? "Captura" : "Avistamiento", site, input.post].filter(Boolean).join(" · ");
    };
    // Sin señal (o si el envío falla en el camino): se valida aquí y se guarda en el teléfono.
    async function saveOnPhone(): Promise<boolean> {
      const parsed = xmasRecordSchema.safeParse(input);
      if (!parsed.success) {
        setErrors(z.flattenError(parsed.error).fieldErrors as Record<string, string[]>);
        toast.error("Revisa los campos marcados.");
        return false;
      }
      await enqueueOffline({ kind: "xmas-record", clientId: input.clientId, payload: input, label: label() });
      setErrors({});
      toast.success("Sin conexión: el registro quedó guardado en el teléfono y se enviará solo cuando vuelva la señal.");
      return true;
    }
    startTransition(async () => {
      let saved: boolean;
      if (!navigator.onLine) {
        saved = await saveOnPhone();
      } else {
        const result = await saveXmasRecordAction(input).catch(() => null);
        if (!result) {
          saved = await saveOnPhone();
        } else {
          setErrors(result.fieldErrors ?? {});
          if (!result.ok) toast.error(result.message ?? "No se pudo guardar.");
          else toast.success(result.message);
          saved = result.ok;
          if (saved) router.refresh();
        }
      }
      if (!saved) return;
      try {
        localStorage.setItem(REMEMBER, JSON.stringify({ siteId: input.siteId, post: input.post, reporterName: input.reporterName }));
      } catch {
        /* sin almacenamiento local */
      }
      // Listo para el siguiente: conserva sede, puesto y nombre.
      clientId.current = newClientId();
      setPhotos([]);
      for (const name of ["direction", "quantity", "balloonState", "trajectory", "captureState", "landingPlace", "actionTaken", "observations"]) {
        const el = formRef.current?.elements.namedItem(name) as HTMLInputElement | null;
        if (el) el.value = name === "quantity" ? "1" : "";
      }
      const fire = formRef.current?.elements.namedItem("fireStarted") as HTMLInputElement | null;
      if (fire) fire.checked = false;
      const when = formRef.current?.elements.namedItem("occurredAt") as HTMLInputElement | null;
      if (when) when.value = when.max = localDateTimeInput(new Date());
    });
  }

  const kindButton = (value: XmasKind, label: string, Icon: typeof Eye) => (
    <button
      type="button"
      role="radio"
      aria-checked={kind === value}
      onClick={() => setKind(value)}
      className={cn(
        "flex h-16 flex-1 items-center justify-center gap-2 rounded-xl border-2 text-base font-semibold transition-colors",
        kind === value ? "border-primary bg-primary-soft text-primary" : "border-border bg-surface text-muted hover:border-border-strong",
      )}
    >
      <Icon className="h-5 w-5" aria-hidden /> {label}
    </button>
  );

  return (
    <form ref={formRef} onSubmit={submit} className="space-y-6" noValidate>
      <div role="radiogroup" aria-label="Tipo de registro" className="flex gap-3">
        {kindButton("SIGHTING", "Avistamiento", Eye)}
        {kindButton("CAPTURE", "Captura", Flame)}
      </div>
      <Card>
        <CardHeader title="Dónde y quién" />
        <CardBody className="grid gap-4 sm:grid-cols-2">
          <FormField label="Sede" errors={err("siteId")} required>
            <Select name="siteId" defaultValue={sites.length === 1 ? sites[0]!.id : ""}>
              <option value="">Selecciona…</option>
              {sites.map((s) => (
                <option key={s.id} value={s.id}>
                  {s.name}
                </option>
              ))}
            </Select>
          </FormField>
          <FormField label="Puesto de observación" errors={err("post")} required>
            <Input name="post" list="xmas-posts" maxLength={150} autoComplete="off" />
          </FormField>
          <FormField label="Quién reporta" errors={err("reporterName")} required>
            <Input name="reporterName" list="xmas-names" maxLength={120} autoComplete="off" />
          </FormField>
          <FormField label="Fecha y hora" errors={err("occurredAt")} hint="Por defecto, ahora. Se aceptan hechos de los últimos 3 días.">
            <Input name="occurredAt" type="datetime-local" min={minDateTime} max={now} defaultValue={now} />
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
      {!capture ? (
        <Card>
          <CardHeader title="Avistamiento" />
          <CardBody className="grid gap-4 sm:grid-cols-2">
            <FormField label="¿Desde dónde viene?" errors={err("direction")} required>
              <Select name="direction" defaultValue="">
                <option value="">Selecciona…</option>
                {Object.entries(XMAS_DIRECTIONS).map(([k, v]) => (
                  <option key={k} value={k}>
                    {v} ({k})
                  </option>
                ))}
              </Select>
            </FormField>
            <FormField label="Cantidad de globos" errors={err("quantity")} required>
              <Input name="quantity" type="number" inputMode="numeric" min={1} max={500} defaultValue={1} />
            </FormField>
            <FormField label="Estado del globo" errors={err("balloonState")} required>
              <Select name="balloonState" defaultValue="">
                <option value="">Selecciona…</option>
                {Object.entries(XMAS_BALLOON_STATES).map(([k, v]) => (
                  <option key={k} value={k}>
                    {v}
                  </option>
                ))}
              </Select>
            </FormField>
            <FormField label="Trayectoria" errors={err("trajectory")} required>
              <Select name="trajectory" defaultValue="">
                <option value="">Selecciona…</option>
                {Object.entries(XMAS_TRAJECTORIES).map(([k, v]) => (
                  <option key={k} value={k}>
                    {v}
                  </option>
                ))}
              </Select>
            </FormField>
          </CardBody>
        </Card>
      ) : (
        <Card>
          <CardHeader title="Captura" />
          <CardBody className="grid gap-4 sm:grid-cols-2">
            <FormField label="Estado del globo capturado" errors={err("captureState")} required>
              <Select name="captureState" defaultValue="">
                <option value="">Selecciona…</option>
                {Object.entries(XMAS_CAPTURE_STATES).map(([k, v]) => (
                  <option key={k} value={k}>
                    {v}
                  </option>
                ))}
              </Select>
            </FormField>
            <FormField label="Dónde cayó o se capturó" errors={err("landingPlace")} required>
              <Input name="landingPlace" maxLength={200} />
            </FormField>
            <FormField label="Dirección de llegada" errors={err("direction")}>
              <Select name="direction" defaultValue="">
                <option value="">— Opcional —</option>
                {Object.entries(XMAS_DIRECTIONS).map(([k, v]) => (
                  <option key={k} value={k}>
                    {v} ({k})
                  </option>
                ))}
              </Select>
            </FormField>
            <div className="flex items-end pb-2">
              <Checkbox name="fireStarted" label="Generó conato de incendio" description="Se avisa de inmediato a la coordinación." />
            </div>
            <FormField label="Acción realizada" errors={err("actionTaken")} className="sm:col-span-2">
              <Textarea name="actionTaken" rows={2} maxLength={500} />
            </FormField>
            <div className="space-y-2 sm:col-span-2">
              <p className="text-sm font-medium">
                Fotos <span className="text-danger">*</span> <span className="font-normal text-subtle">(1 a {XMAS_MAX_PHOTOS})</span>
              </p>
              <div className="flex flex-wrap gap-3">
                {photos.map((p, i) => (
                  <div key={i} className="relative">
                    {/* eslint-disable-next-line @next/next/no-img-element */}
                    <img src={p} alt={`Foto ${i + 1}`} className="h-24 w-24 rounded-lg object-cover" />
                    <button
                      type="button"
                      aria-label={`Quitar foto ${i + 1}`}
                      onClick={() => setPhotos((list) => list.filter((_, j) => j !== i))}
                      className="absolute -right-2 -top-2 rounded-full bg-danger p-1 text-white shadow"
                    >
                      <X className="h-3 w-3" aria-hidden />
                    </button>
                  </div>
                ))}
                {photos.length < XMAS_MAX_PHOTOS && (
                  <label className="flex h-24 w-24 cursor-pointer flex-col items-center justify-center gap-1 rounded-lg border-2 border-dashed border-border text-xs text-subtle hover:border-border-strong">
                    <Camera className="h-6 w-6" aria-hidden />
                    Agregar
                    <input
                      type="file"
                      accept="image/*"
                      capture="environment"
                      multiple
                      className="sr-only"
                      aria-label="Agregar fotos de la captura"
                      onChange={(e) => {
                        void addPhotos(e.currentTarget.files);
                        e.currentTarget.value = "";
                      }}
                    />
                  </label>
                )}
              </div>
              {err("photos") && (
                <p className="text-xs font-medium text-danger" role="alert">
                  {err("photos")![0]}
                </p>
              )}
            </div>
          </CardBody>
        </Card>
      )}
      <Card>
        <CardBody className="space-y-4">
          <FormField label="Observaciones" errors={err("observations")}>
            <Textarea name="observations" rows={2} maxLength={2000} />
          </FormField>
          <p className="flex items-center gap-2 text-xs text-subtle" role="status">
            <MapPin className="h-3.5 w-3.5" aria-hidden />
            {location.status === "OBTAINED"
              ? `Ubicación del dispositivo obtenida (±${Math.round(location.accuracy ?? 0)} m).`
              : location.status === "PENDING"
                ? "Obteniendo la ubicación…"
                : "Sin ubicación del dispositivo (opcional)."}
            {(location.status === "DENIED" || location.status === "UNAVAILABLE") && (
              <button type="button" className="underline" onClick={retryLocation}>
                Reintentar
              </button>
            )}
          </p>
        </CardBody>
      </Card>
      <div className="sticky bottom-16 -mx-4 border-t border-border bg-surface/95 px-4 py-3 backdrop-blur sm:static sm:mx-0 sm:border-0 sm:bg-transparent sm:p-0 lg:bottom-0">
        <Button type="submit" size="lg" loading={pending} className="w-full sm:w-auto">
          {capture ? "Registrar captura" : "Registrar avistamiento"}
        </Button>
      </div>
    </form>
  );
}
