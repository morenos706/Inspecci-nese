"use client";

import type { TrainingRecordStatus } from "@/generated/prisma/enums";
import { Button } from "@/components/ui/button";
import { Card, CardBody } from "@/components/ui/card";
import { FormField } from "@/components/ui/form-field";
import { Input, Select, Textarea } from "@/components/ui/input";
import { FormActions } from "@/components/forms/form-actions";
import { useActionForm } from "@/hooks/use-action-form";
import { RECORD_STATUS_LABELS } from "@/lib/training";
import { saveRecordAction } from "@/server/actions/training.actions";

export interface RecordFormValues {
  id: string;
  course: string;
  topic: string | null;
  date: string | null;
  hours: number | null;
  institution: string | null;
  expiresAt: string | null;
  status: TrainingRecordStatus;
  grade: string | null;
  notes: string | null;
}

export function RecordForm({ personId, record }: { personId: string; record?: RecordFormValues }) {
  const { onSubmit, pending, errors } = useActionForm(saveRecordAction);
  return (
    <form onSubmit={onSubmit} className="space-y-6" noValidate>
      {record && <input type="hidden" name="id" value={record.id} />}
      <input type="hidden" name="personId" value={personId} />
      <Card>
        <CardBody className="grid gap-4 sm:grid-cols-2">
          <FormField label="Curso / capacitación" errors={errors("course")} required className="sm:col-span-2">
            <Input name="course" defaultValue={record?.course} maxLength={150} placeholder="Ej.: Curso de primeros auxilios básicos" />
          </FormField>
          <FormField label="Tema" errors={errors("topic")} className="sm:col-span-2">
            <Input name="topic" defaultValue={record?.topic ?? ""} maxLength={200} />
          </FormField>
          <FormField label="Fecha" errors={errors("date")}>
            <Input name="date" type="date" defaultValue={record?.date ?? ""} />
          </FormField>
          <FormField label="Intensidad (horas)" errors={errors("hours")}>
            <Input name="hours" type="number" min={0} step={0.5} inputMode="decimal" defaultValue={record?.hours ?? ""} />
          </FormField>
          <FormField label="Institución capacitadora" errors={errors("institution")}>
            <Input name="institution" defaultValue={record?.institution ?? ""} maxLength={150} />
          </FormField>
          <FormField label="Vencimiento del certificado" errors={errors("expiresAt")} hint="Vacío = no vence.">
            <Input name="expiresAt" type="date" defaultValue={record?.expiresAt ?? ""} />
          </FormField>
          <FormField label="Estado" errors={errors("status")}>
            <Select name="status" defaultValue={record?.status ?? "APPROVED"}>
              {(Object.keys(RECORD_STATUS_LABELS) as TrainingRecordStatus[]).map((s) => (
                <option key={s} value={s}>
                  {RECORD_STATUS_LABELS[s]}
                </option>
              ))}
            </Select>
          </FormField>
          <FormField label="Calificación" errors={errors("grade")}>
            <Input name="grade" defaultValue={record?.grade ?? ""} maxLength={30} />
          </FormField>
          <FormField label="Observaciones" errors={errors("notes")} className="sm:col-span-2">
            <Textarea name="notes" defaultValue={record?.notes ?? ""} maxLength={2000} />
          </FormField>
        </CardBody>
      </Card>
      <FormActions cancelHref={`/brigade/people/${personId}`}>
        <Button type="submit" loading={pending} className="w-full sm:w-auto">
          {record ? "Guardar cambios" : "Registrar formación"}
        </Button>
      </FormActions>
    </form>
  );
}
