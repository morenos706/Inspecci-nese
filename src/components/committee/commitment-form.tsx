"use client";

import type { CommitmentStatus } from "@/generated/prisma/enums";
import { Button } from "@/components/ui/button";
import { Card, CardBody, CardHeader } from "@/components/ui/card";
import { FormField } from "@/components/ui/form-field";
import { Input, Select, Textarea } from "@/components/ui/input";
import { FormActions } from "@/components/forms/form-actions";
import { PersonPicker } from "@/components/brigade/person-picker";
import { useActionForm } from "@/hooks/use-action-form";
import { COMMITMENT_STATUS_LABELS } from "@/lib/committee";
import { saveCommitmentAction } from "@/server/actions/committee.actions";

export interface CommitmentFormValues {
  id: string;
  description: string;
  meetingId: string | null;
  responsible: { id: string; name: string } | null;
  responsibleName: string | null;
  dueDate: string | null;
  status: CommitmentStatus;
  progress: number;
  followUp: string | null;
  closedOn: string | null;
}

export function CommitmentForm({
  commitment,
  meetings,
  meetingId,
  back,
  returnToMeeting = false,
}: {
  commitment?: CommitmentFormValues;
  meetings: { id: string; label: string }[];
  meetingId?: string;
  back: string;
  returnToMeeting?: boolean;
}) {
  const { onSubmit, pending, errors } = useActionForm(saveCommitmentAction);
  return (
    <form onSubmit={onSubmit} className="space-y-6" noValidate>
      {commitment && <input type="hidden" name="id" value={commitment.id} />}
      {returnToMeeting && <input type="hidden" name="back" value="meeting" />}
      <Card>
        <CardHeader title="Compromiso" />
        <CardBody className="grid gap-4 sm:grid-cols-2">
          <FormField label="Compromiso / tarea" errors={errors("description")} required className="sm:col-span-2">
            <Textarea name="description" defaultValue={commitment?.description} maxLength={2000} rows={3} />
          </FormField>
          <FormField label="Responsable" errors={errors("responsibleId")} required hint="Busca a la persona por nombre o documento.">
            <PersonPicker name="responsibleId" initial={commitment?.responsible ?? undefined} invalid={Boolean(errors("responsibleId"))} />
          </FormField>
          <FormField label="O responsable externo" errors={errors("responsibleName")} hint="Solo si no está registrado como persona.">
            <Input name="responsibleName" defaultValue={commitment?.responsibleName ?? ""} maxLength={150} />
          </FormField>
          <FormField label="Reunión de origen" errors={errors("meetingId")}>
            <Select name="meetingId" defaultValue={commitment?.meetingId ?? meetingId ?? ""}>
              <option value="">— Sin reunión —</option>
              {meetings.map((m) => (
                <option key={m.id} value={m.id}>
                  {m.label}
                </option>
              ))}
            </Select>
          </FormField>
          <FormField label="Fecha límite" errors={errors("dueDate")}>
            <Input name="dueDate" type="date" defaultValue={commitment?.dueDate ?? ""} />
          </FormField>
          <FormField label="Estado" errors={errors("status")}>
            <Select name="status" defaultValue={commitment?.status ?? "PENDING"}>
              {(Object.keys(COMMITMENT_STATUS_LABELS) as CommitmentStatus[]).map((s) => (
                <option key={s} value={s}>
                  {COMMITMENT_STATUS_LABELS[s]}
                </option>
              ))}
            </Select>
          </FormField>
          <FormField label="Avance (%)" errors={errors("progress")} hint="Cumplido = 100 %.">
            <Input name="progress" type="number" min={0} max={100} step={5} inputMode="numeric" defaultValue={commitment?.progress ?? 0} />
          </FormField>
          <FormField label="Seguimiento" errors={errors("followUp")} className="sm:col-span-2">
            <Textarea name="followUp" defaultValue={commitment?.followUp ?? ""} maxLength={4000} rows={3} />
          </FormField>
          <FormField label="Fecha de cierre" errors={errors("closedOn")} hint="Si queda vacía al marcarlo cumplido, se usa la fecha de hoy.">
            <Input name="closedOn" type="date" defaultValue={commitment?.closedOn ?? ""} />
          </FormField>
        </CardBody>
      </Card>
      <FormActions cancelHref={back}>
        <Button type="submit" loading={pending} className="w-full sm:w-auto">
          {commitment ? "Guardar cambios" : "Registrar compromiso"}
        </Button>
      </FormActions>
    </form>
  );
}
