"use client";

import { Button } from "@/components/ui/button";
import { Card, CardBody, CardHeader } from "@/components/ui/card";
import { FormField } from "@/components/ui/form-field";
import { Input, Select, Textarea } from "@/components/ui/input";
import { FormActions } from "@/components/forms/form-actions";
import { useActionForm } from "@/hooks/use-action-form";
import { MEETING_TYPES } from "@/lib/committee";
import { saveMeetingAction } from "@/server/actions/committee.actions";

export interface MeetingFormValues {
  id: string;
  date: string;
  time: string | null;
  type: string;
  topic: string;
  place: string | null;
  minutesNumber: string | null;
  attendeesText: string | null;
  agenda: string | null;
  conclusions: string | null;
}

export function MeetingForm({ meeting, suggestedNumber, today }: { meeting?: MeetingFormValues; suggestedNumber?: string; today: string }) {
  const { onSubmit, pending, errors } = useActionForm(saveMeetingAction);
  return (
    <form onSubmit={onSubmit} className="space-y-6" noValidate>
      {meeting && <input type="hidden" name="id" value={meeting.id} />}
      <Card>
        <CardHeader title="Reunión" />
        <CardBody className="grid gap-4 sm:grid-cols-2">
          <FormField label="Tema / objetivo" errors={errors("topic")} required className="sm:col-span-2">
            <Input name="topic" defaultValue={meeting?.topic} maxLength={200} placeholder="Ej.: Seguimiento al plan de emergencias" />
          </FormField>
          <FormField label="Fecha" errors={errors("date")} required>
            <Input name="date" type="date" defaultValue={meeting?.date ?? today} />
          </FormField>
          <FormField label="Hora" errors={errors("time")}>
            <Input name="time" type="time" defaultValue={meeting?.time ?? ""} />
          </FormField>
          <FormField label="Tipo" errors={errors("type")}>
            <Select name="type" defaultValue={meeting?.type ?? "Ordinaria"}>
              {MEETING_TYPES.map((t) => (
                <option key={t} value={t}>
                  {t}
                </option>
              ))}
            </Select>
          </FormField>
          <FormField label="Lugar" errors={errors("place")}>
            <Input name="place" defaultValue={meeting?.place ?? ""} maxLength={150} />
          </FormField>
          <FormField label="Número de acta" errors={errors("minutesNumber")} hint={meeting ? undefined : "Se sugiere el siguiente consecutivo del año."}>
            <Input name="minutesNumber" defaultValue={meeting ? (meeting.minutesNumber ?? "") : suggestedNumber} maxLength={40} />
          </FormField>
        </CardBody>
      </Card>
      <Card>
        <CardHeader title="Acta" description="Los integrantes activos del comité se agregan solos a la lista de asistencia." />
        <CardBody className="grid gap-4">
          <FormField label="Otros asistentes / invitados" errors={errors("attendeesText")} hint="Personas externas o que no están registradas.">
            <Textarea name="attendeesText" defaultValue={meeting?.attendeesText ?? ""} maxLength={2000} rows={2} />
          </FormField>
          <FormField label="Desarrollo / orden del día" errors={errors("agenda")}>
            <Textarea name="agenda" defaultValue={meeting?.agenda ?? ""} maxLength={8000} rows={6} />
          </FormField>
          <FormField label="Conclusiones" errors={errors("conclusions")}>
            <Textarea name="conclusions" defaultValue={meeting?.conclusions ?? ""} maxLength={8000} rows={4} />
          </FormField>
        </CardBody>
      </Card>
      <FormActions cancelHref={meeting ? `/brigade/committee/${meeting.id}` : "/brigade/committee"}>
        <Button type="submit" loading={pending} className="w-full sm:w-auto">
          {meeting ? "Guardar cambios" : "Registrar reunión"}
        </Button>
      </FormActions>
    </form>
  );
}
