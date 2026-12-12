"use client";

import type { IncidentStatus, Priority } from "@/generated/prisma/enums";
import { Button } from "@/components/ui/button";
import { Card, CardBody, CardHeader } from "@/components/ui/card";
import { FormField } from "@/components/ui/form-field";
import { Input, Select, Textarea } from "@/components/ui/input";
import { FormActions } from "@/components/forms/form-actions";
import { useActionForm } from "@/hooks/use-action-form";
import { INCIDENT_STATUS_LABELS, INCIDENT_STATUSES } from "@/lib/incidents";
import { PRIORITIES, PRIORITY_LABELS } from "@/lib/labels";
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
  const { onSubmit, pending, errors } = useActionForm(saveIncidentAction);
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
    <form onSubmit={onSubmit} className="space-y-6" noValidate>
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
