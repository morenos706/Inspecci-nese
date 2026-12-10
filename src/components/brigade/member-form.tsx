"use client";

import { useState } from "react";
import type { BrigadeRole, MemberStatus } from "@/generated/prisma/enums";
import { Button } from "@/components/ui/button";
import { Card, CardBody, CardHeader } from "@/components/ui/card";
import { FormField } from "@/components/ui/form-field";
import { Input, Select, Textarea } from "@/components/ui/input";
import { FormActions } from "@/components/forms/form-actions";
import { OptionSelect } from "@/components/brigade/person-form";
import { PersonPicker } from "@/components/brigade/person-picker";
import { useActionForm } from "@/hooks/use-action-form";
import { BRIGADE_ROLE_INFO, MEMBER_STATUSES, MEMBER_STATUS_LABELS, OPTIONS } from "@/lib/brigade";
import { saveMemberAction } from "@/server/actions/brigade.actions";

export interface MemberFormValues {
  id: string;
  code: string;
  status: MemberStatus;
  statusDate: string | null;
  statusReason: string | null;
  joinedAt: string | null;
  notes: string | null;
  brigadeType: string | null;
  specialty: string | null;
  trainingLevel: string | null;
  assignedArea: string | null;
  responsibilityZone: string | null;
  building: string | null;
  floor: string | null;
  meetingPoint: string | null;
  evacuationRoute: string | null;
  peopleInCharge: number | null;
  substituteId: string | null;
  substituteName: string | null;
  committeeRole: string | null;
  responsibilities: string | null;
}

export function MemberForm({
  role,
  person,
  member,
  substitutes,
}: {
  role: BrigadeRole;
  person?: { id: string; name: string };
  member?: MemberFormValues;
  substitutes: { id: string; label: string }[];
}) {
  const { onSubmit, pending, errors } = useActionForm(saveMemberAction);
  const [status, setStatus] = useState<MemberStatus>(member?.status ?? "ACTIVE");
  const info = BRIGADE_ROLE_INFO[role];
  const joinedLabel = role === "BRIGADIER" ? "Fecha de vinculación a la brigada" : "Fecha de designación";

  return (
    <form onSubmit={onSubmit} className="space-y-6" noValidate>
      {member && <input type="hidden" name="id" value={member.id} />}
      <input type="hidden" name="role" value={role} />

      <Card>
        <CardHeader title={info.label} description={member ? `Código ${member.code}` : "El código se asigna al guardar."} />
        <CardBody className="grid gap-4 sm:grid-cols-2">
          <FormField label="Persona" errors={errors("personId")} required className="sm:col-span-2">
            {member || person ? (
              <>
                <input type="hidden" name="personId" value={person!.id} />
                <Input value={person!.name} disabled readOnly />
              </>
            ) : (
              <PersonPicker name="personId" invalid={Boolean(errors("personId"))} />
            )}
          </FormField>

          {role === "BRIGADIER" && (
            <>
              <FormField label="Tipo de brigada" errors={errors("brigadeType")}>
                <OptionSelect name="brigadeType" options={OPTIONS.brigadeType} value={member?.brigadeType ?? "Integral"} />
              </FormField>
              <FormField label="Función o especialidad" errors={errors("specialty")}>
                <Input name="specialty" defaultValue={member?.specialty ?? ""} maxLength={120} />
              </FormField>
              <FormField label="Nivel de formación" errors={errors("trainingLevel")}>
                <OptionSelect name="trainingLevel" options={OPTIONS.trainingLevel} value={member?.trainingLevel} />
              </FormField>
            </>
          )}

          {role === "EVAC_COORDINATOR" && (
            <>
              <FormField label="Área asignada" errors={errors("assignedArea")}>
                <Input name="assignedArea" defaultValue={member?.assignedArea ?? ""} maxLength={120} />
              </FormField>
              <FormField label="Zona de responsabilidad" errors={errors("responsibilityZone")}>
                <Input name="responsibilityZone" defaultValue={member?.responsibilityZone ?? ""} maxLength={120} />
              </FormField>
              <FormField label="Edificio / bloque" errors={errors("building")}>
                <Input name="building" defaultValue={member?.building ?? ""} maxLength={80} />
              </FormField>
              <FormField label="Piso" errors={errors("floor")}>
                <Input name="floor" defaultValue={member?.floor ?? ""} maxLength={30} />
              </FormField>
              <FormField label="Punto de encuentro" errors={errors("meetingPoint")}>
                <Input name="meetingPoint" defaultValue={member?.meetingPoint ?? ""} maxLength={120} />
              </FormField>
              <FormField label="Ruta de evacuación asignada" errors={errors("evacuationRoute")}>
                <Input name="evacuationRoute" defaultValue={member?.evacuationRoute ?? ""} maxLength={200} />
              </FormField>
              <FormField label="Personas bajo su responsabilidad" errors={errors("peopleInCharge")}>
                <Input name="peopleInCharge" type="number" min={0} inputMode="numeric" defaultValue={member?.peopleInCharge ?? ""} />
              </FormField>
              <FormField label="Suplente (coordinador)" errors={errors("substituteId")}>
                <Select name="substituteId" defaultValue={member?.substituteId ?? ""}>
                  <option value="">—</option>
                  {substitutes.map((s) => (
                    <option key={s.id} value={s.id}>
                      {s.label}
                    </option>
                  ))}
                </Select>
              </FormField>
              <FormField label="Suplente (nombre, si no está registrado)" errors={errors("substituteName")}>
                <Input name="substituteName" defaultValue={member?.substituteName ?? ""} maxLength={120} />
              </FormField>
            </>
          )}

          {role === "COMMITTEE" && (
            <>
              <FormField label="Rol dentro del comité" errors={errors("committeeRole")} required>
                <OptionSelect name="committeeRole" options={OPTIONS.committeeRole} value={member?.committeeRole ?? "Miembro"} />
              </FormField>
              <FormField label="Responsabilidades" errors={errors("responsibilities")} className="sm:col-span-2">
                <Textarea name="responsibilities" defaultValue={member?.responsibilities ?? ""} maxLength={2000} />
              </FormField>
            </>
          )}

          <FormField label={joinedLabel} errors={errors("joinedAt")}>
            <Input name="joinedAt" type="date" defaultValue={member?.joinedAt ?? ""} />
          </FormField>
        </CardBody>
      </Card>

      <Card>
        <CardHeader title="Estado" />
        <CardBody className="grid gap-4 sm:grid-cols-2">
          <FormField label="Estado" errors={errors("status")} required>
            <Select name="status" value={status} onChange={(e) => setStatus(e.target.value as MemberStatus)}>
              {MEMBER_STATUSES.map((s) => (
                <option key={s} value={s}>
                  {MEMBER_STATUS_LABELS[s]}
                </option>
              ))}
            </Select>
          </FormField>
          {status !== "ACTIVE" && (
            <>
              <FormField label="Fecha del cambio de estado" errors={errors("statusDate")} hint="Vacía = hoy.">
                <Input name="statusDate" type="date" defaultValue={member?.statusDate ?? ""} />
              </FormField>
              <FormField label="Motivo de inactivación / retiro / suspensión" errors={errors("statusReason")} required className="sm:col-span-2">
                <Input name="statusReason" defaultValue={member?.statusReason ?? ""} maxLength={300} />
              </FormField>
            </>
          )}
          <FormField label="Observaciones" errors={errors("notes")} className="sm:col-span-2">
            <Textarea name="notes" defaultValue={member?.notes ?? ""} maxLength={2000} />
          </FormField>
        </CardBody>
      </Card>

      <FormActions cancelHref={person ? `/brigade/people/${person.id}` : `/brigade/members/${info.slug}`}>
        <Button type="submit" loading={pending} className="w-full sm:w-auto">
          {member ? "Guardar cambios" : `Registrar ${info.label.toLowerCase()}`}
        </Button>
      </FormActions>
    </form>
  );
}
