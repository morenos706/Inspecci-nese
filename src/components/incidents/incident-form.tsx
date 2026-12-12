"use client";

import { useEffect, useRef } from "react";
import { z } from "zod";
import type { IncidentStatus, Priority } from "@/generated/prisma/enums";
import { Button } from "@/components/ui/button";
import { Card, CardBody, CardHeader } from "@/components/ui/card";
import { FormField } from "@/components/ui/form-field";
import { Input, Select, Textarea } from "@/components/ui/input";
import { FormActions } from "@/components/forms/form-actions";
import { useActionForm } from "@/hooks/use-action-form";
import { INCIDENT_STATUS_LABELS, INCIDENT_STATUSES } from "@/lib/incidents";
import { PRIORITIES, PRIORITY_LABELS } from "@/lib/labels";
import type { ActionState } from "@/lib/action-state";
import { enqueueOffline } from "@/lib/offline-queue";
import { localDateTimeInput } from "@/lib/utils";
import { incidentSchema } from "@/lib/validation/incidents";
import { newClientId } from "@/components/christmas/use-device-location";
import { saveIncidentAction } from "@/server/actions/incidents.actions";

interface Option {
  id: string;
  name: string;
}

export interface IncidentFormValues {
  id: string;
  occurredAt: string; // YYYY-MM-DDTHH:mm (hora local)
  siteId: string | null;
  processId: string | null;
  categoryId: string;
  description: string;
  priority: Priority;
  responsibleId: string;
  status: IncidentStatus;
  actionsTaken: string | null;
  observations: string | null;
}

export function IncidentForm({
  incident,
  options,
  now,
  defaultResponsibleId,
  back,
}: {
  incident?: IncidentFormValues;
  options: { categories: Option[]; processes: Option[]; sites: Option[]; users: Option[] };
  now: string;
  defaultResponsibleId: string;
  back: string;
}) {
  const formRef = useRef<HTMLFormElement>(null);
  // UUID del registro: un reenvío (o la cola sin conexión) nunca duplica la novedad.
  const clientId = useRef(newClientId());

  // Novedad nueva sin señal (o si el envío falla en el camino): se valida aquí y se guarda en el teléfono.
  async function saveOnPhone(formData: FormData): Promise<ActionState> {
    if (incident) return { ok: false, message: "Sin conexión. Los cambios se pueden guardar cuando vuelva la señal.", at: Date.now() };
    const payload = Object.fromEntries([...formData.entries()].filter(([, v]) => typeof v === "string" && v !== "")) as Record<string, string>;
    const parsed = incidentSchema.safeParse(payload);
    if (!parsed.success) {
      return { ok: false, message: "Revisa los campos marcados.", fieldErrors: z.flattenError(parsed.error).fieldErrors, at: Date.now() };
    }
    const category = options.categories.find((c) => c.id === payload.categoryId)?.name ?? "Novedad";
    const site = options.sites.find((c) => c.id === payload.siteId)?.name;
    await enqueueOffline({ kind: "incident", clientId: clientId.current, payload, label: ["Novedad", category, site].filter(Boolean).join(" · ") });
    return {
      ok: true,
      message: "Sin conexión: la novedad quedó guardada en el teléfono y se enviará sola cuando vuelva la señal. Después podrás firmar el reporte.",
      at: Date.now(),
    };
  }
  async function save(prev: ActionState, formData: FormData): Promise<ActionState> {
    if (!incident) formData.set("clientId", clientId.current);
    if (!navigator.onLine) return saveOnPhone(formData);
    try {
      return await saveIncidentAction(prev, formData);
    } catch {
      return saveOnPhone(formData);
    }
  }
  const { onSubmit, pending, errors } = useActionForm(save, {
    // Guardada en el teléfono: el formulario queda listo para la siguiente.
    onSuccess: (state) => {
      if (state.redirectTo || incident) return;
      formRef.current?.reset();
      clientId.current = newClientId();
      const when = formRef.current?.elements.namedItem("occurredAt") as HTMLInputElement | null;
      if (when) when.value = when.max = localDateTimeInput(new Date());
    },
  });
  // La pantalla puede venir de la copia guardada en el teléfono: hora sugerida y límite según el reloj del teléfono.
  useEffect(() => {
    const el = formRef.current?.elements.namedItem("occurredAt") as HTMLInputElement | null;
    if (!el || incident) return;
    const current = localDateTimeInput(new Date());
    el.max = current;
    if (el.value === now) el.value = current;
  }, [now, incident]);
  const select = (name: string, opts: Option[], value: string | null | undefined, empty: string) => (
    <Select name={name} defaultValue={value ?? ""}>
      <option value="">{empty}</option>
      {opts.map((o) => (
        <option key={o.id} value={o.id}>
          {o.name}
        </option>
      ))}
    </Select>
  );
  return (
    <form ref={formRef} onSubmit={onSubmit} className="space-y-6" noValidate>
      {incident && <input type="hidden" name="id" value={incident.id} />}
      <Card>
        <CardHeader title="¿Qué pasó?" />
        <CardBody className="grid gap-4 sm:grid-cols-2">
          <FormField label="Fecha y hora" errors={errors("occurredAt")} required>
            <Input name="occurredAt" type="datetime-local" max={now} defaultValue={incident?.occurredAt ?? now} />
          </FormField>
          <FormField label="Tipo de novedad" errors={errors("categoryId")} required>
            {select("categoryId", options.categories, incident?.categoryId, "Selecciona…")}
          </FormField>
          <FormField label="Proceso / área" errors={errors("processId")} required>
            {select("processId", options.processes, incident?.processId, "Selecciona…")}
          </FormField>
          <FormField label="Sede" errors={errors("siteId")}>
            {select("siteId", options.sites, incident?.siteId, "— Sin sede —")}
          </FormField>
          <FormField label="Descripción" errors={errors("description")} required className="sm:col-span-2" hint="Mínimo 10 caracteres.">
            <Textarea name="description" defaultValue={incident?.description} maxLength={5000} rows={4} />
          </FormField>
        </CardBody>
      </Card>
      <Card>
        <CardHeader title="Seguimiento" />
        <CardBody className="grid gap-4 sm:grid-cols-3">
          <FormField label="Prioridad" errors={errors("priority")}>
            <Select name="priority" defaultValue={incident?.priority ?? "MEDIUM"}>
              {PRIORITIES.map((p) => (
                <option key={p} value={p}>
                  {PRIORITY_LABELS[p]}
                </option>
              ))}
            </Select>
          </FormField>
          <FormField label="Responsable" errors={errors("responsibleId")} required>
            {select("responsibleId", options.users, incident?.responsibleId ?? defaultResponsibleId, "Selecciona…")}
          </FormField>
          <FormField label="Estado" errors={errors("status")}>
            <Select name="status" defaultValue={incident?.status ?? "PENDING"}>
              {INCIDENT_STATUSES.map((s) => (
                <option key={s} value={s}>
                  {INCIDENT_STATUS_LABELS[s]}
                </option>
              ))}
            </Select>
          </FormField>
          <FormField
            label="Acciones realizadas"
            errors={errors("actionsTaken")}
            className="sm:col-span-3"
            hint="Obligatorio para marcarla como solucionada."
          >
            <Textarea name="actionsTaken" defaultValue={incident?.actionsTaken ?? ""} maxLength={5000} rows={3} />
          </FormField>
          <FormField label="Observaciones" errors={errors("observations")} className="sm:col-span-3">
            <Textarea name="observations" defaultValue={incident?.observations ?? ""} maxLength={5000} rows={2} />
          </FormField>
        </CardBody>
      </Card>
      <FormActions cancelHref={back}>
        <Button type="submit" loading={pending} className="w-full sm:w-auto">
          {incident ? "Guardar cambios" : "Registrar novedad"}
        </Button>
      </FormActions>
    </form>
  );
}
