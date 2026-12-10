"use client";

import type { TrainingSessionStatus } from "@/generated/prisma/enums";
import { Button } from "@/components/ui/button";
import { Card, CardBody, CardHeader } from "@/components/ui/card";
import { Checkbox } from "@/components/ui/checkbox";
import { FormField } from "@/components/ui/form-field";
import { Input, Select, Textarea } from "@/components/ui/input";
import { FormActions } from "@/components/forms/form-actions";
import { OptionSelect } from "@/components/brigade/person-form";
import { useActionForm } from "@/hooks/use-action-form";
import { SESSION_STATUS_LABELS, TRAINING_OPTIONS } from "@/lib/training";
import { saveSessionAction } from "@/server/actions/training.actions";

export interface SessionFormValues {
  id: string;
  name: string;
  topic: string | null;
  modality: string | null;
  audience: string | null;
  date: string;
  time: string | null;
  durationHours: number | null;
  siteId: string | null;
  place: string | null;
  instructor: string | null;
  institution: string | null;
  validityMonths: number | null;
  inAnnualPlan: boolean;
  status: TrainingSessionStatus;
  evaluation: string | null;
  notes: string | null;
}

export function SessionForm({ session, sites }: { session?: SessionFormValues; sites: { id: string; name: string }[] }) {
  const { onSubmit, pending, errors } = useActionForm(saveSessionAction);
  const closed = session?.status === "DONE";
  const statuses: TrainingSessionStatus[] = closed ? ["DONE"] : ["PROGRAMMED", "RESCHEDULED", "CANCELLED"];
  return (
    <form onSubmit={onSubmit} className="space-y-6" noValidate>
      {session && <input type="hidden" name="id" value={session.id} />}
      <Card>
        <CardHeader title="Datos de la capacitación" />
        <CardBody className="grid gap-4 sm:grid-cols-2">
          <FormField label="Nombre de la capacitación" errors={errors("name")} required className="sm:col-span-2">
            <Input name="name" defaultValue={session?.name} maxLength={150} placeholder="Ej.: Primeros auxilios básicos" />
          </FormField>
          <FormField label="Tema" errors={errors("topic")} className="sm:col-span-2">
            <Input name="topic" defaultValue={session?.topic ?? ""} maxLength={200} />
          </FormField>
          <FormField label="Modalidad" errors={errors("modality")}>
            <OptionSelect name="modality" options={TRAINING_OPTIONS.modality} value={session?.modality ?? "Teórico-práctica"} />
          </FormField>
          <FormField label="Dirigida a" errors={errors("audience")}>
            <OptionSelect name="audience" options={TRAINING_OPTIONS.audience} value={session?.audience ?? "Brigadistas"} />
          </FormField>
          <FormField label="Fecha" errors={errors("date")} required>
            <Input name="date" type="date" defaultValue={session?.date ?? ""} />
          </FormField>
          <FormField label="Hora" errors={errors("time")}>
            <Input name="time" type="time" defaultValue={session?.time ?? ""} />
          </FormField>
          <FormField label="Duración (horas)" errors={errors("durationHours")}>
            <Input name="durationHours" type="number" min={0} step={0.5} inputMode="decimal" defaultValue={session?.durationHours ?? ""} />
          </FormField>
          <FormField label="Sede" errors={errors("siteId")}>
            <Select name="siteId" defaultValue={session?.siteId ?? ""}>
              <option value="">—</option>
              {sites.map((s) => (
                <option key={s.id} value={s.id}>
                  {s.name}
                </option>
              ))}
            </Select>
          </FormField>
          <FormField label="Lugar" errors={errors("place")}>
            <Input name="place" defaultValue={session?.place ?? ""} maxLength={150} />
          </FormField>
          <FormField label="Instructor" errors={errors("instructor")}>
            <Input name="instructor" defaultValue={session?.instructor ?? ""} maxLength={120} />
          </FormField>
          <FormField label="Institución capacitadora" errors={errors("institution")}>
            <Input name="institution" defaultValue={session?.institution ?? ""} maxLength={150} />
          </FormField>
          <FormField label="Vigencia del certificado (meses)" errors={errors("validityMonths")} hint="Vacío = no vence. Ej.: 12.">
            <Input name="validityMonths" type="number" min={0} inputMode="numeric" defaultValue={session?.validityMonths ?? ""} />
          </FormField>
          {closed && <input type="hidden" name="status" value="DONE" />}
          <FormField label="Estado" errors={errors("status")} hint={closed ? "Cerrada: los registros de formación ya se generaron." : "Para marcarla como realizada usa «Cerrar capacitación»."}>
            <Select name={closed ? undefined : "status"} defaultValue={session?.status ?? "PROGRAMMED"} disabled={closed}>
              {statuses.map((s) => (
                <option key={s} value={s}>
                  {SESSION_STATUS_LABELS[s]}
                </option>
              ))}
            </Select>
          </FormField>
          <div className="sm:col-span-2">
            <Checkbox name="inAnnualPlan" defaultChecked={session?.inAnnualPlan ?? true} label="Hace parte del plan anual de capacitación" />
          </div>
        </CardBody>
      </Card>
      <Card>
        <CardHeader title="Resultados" />
        <CardBody className="grid gap-4">
          <FormField label="Evaluación / resultados" errors={errors("evaluation")}>
            <Textarea name="evaluation" defaultValue={session?.evaluation ?? ""} maxLength={4000} />
          </FormField>
          <FormField label="Observaciones" errors={errors("notes")}>
            <Textarea name="notes" defaultValue={session?.notes ?? ""} maxLength={2000} />
          </FormField>
        </CardBody>
      </Card>
      <FormActions cancelHref={session ? `/brigade/training/${session.id}` : "/brigade/training"}>
        <Button type="submit" loading={pending} className="w-full sm:w-auto">
          {session ? "Guardar cambios" : "Programar capacitación"}
        </Button>
      </FormActions>
    </form>
  );
}
