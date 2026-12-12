"use client";

import { Trash2, UserPlus, UsersRound } from "lucide-react";
import type { BrigadeRole } from "@/generated/prisma/enums";
import { Button } from "@/components/ui/button";
import { Checkbox } from "@/components/ui/checkbox";
import { ConfirmButton } from "@/components/ui/confirm-button";
import { Input, Select } from "@/components/ui/input";
import { OptionSelect } from "@/components/brigade/person-form";
import { PersonPicker } from "@/components/brigade/person-picker";
import { useActionForm } from "@/hooks/use-action-form";
import { BRIGADE_ROLE_INFO, BRIGADE_ROLES } from "@/lib/brigade";
import { DRILL_OPTIONS } from "@/lib/drills";
import {
  inviteDrillAction,
  inviteGroupsAction,
  removeDrillParticipantAction,
  updateDrillParticipantAction,
} from "@/server/actions/drills.actions";

const tri = (v: boolean | null) => (v === true ? "yes" : v === false ? "no" : "");

export function DrillParticipantRowForm({
  participant,
  drillId,
  editable,
  removable,
}: {
  participant: { id: string; role: string | null; attended: boolean | null; performance: string | null; notes: string | null; name: string };
  drillId: string;
  editable: boolean;
  removable: boolean;
}) {
  const { onSubmit, pending } = useActionForm(updateDrillParticipantAction);
  return (
    <form onSubmit={onSubmit} className="flex flex-wrap items-center gap-2" aria-label={`Participación de ${participant.name}`}>
      <input type="hidden" name="participantId" value={participant.id} />
      <OptionSelect name="role" options={DRILL_OPTIONS.role} value={participant.role} emptyLabel="Rol…" ariaLabel="Rol" className="h-9 w-44" disabled={!editable} />
      <Select name="attended" defaultValue={tri(participant.attended)} disabled={!editable} aria-label="Asistió" className="h-9 w-36">
        <option value="">Asistencia…</option>
        <option value="yes">Asistió</option>
        <option value="no">No asistió</option>
      </Select>
      <OptionSelect
        name="performance"
        options={DRILL_OPTIONS.performance}
        value={participant.performance}
        emptyLabel="Desempeño…"
        ariaLabel="Desempeño"
        className="h-9 w-40"
        disabled={!editable}
      />
      <Input name="notes" defaultValue={participant.notes ?? ""} disabled={!editable} placeholder="Observación" aria-label="Observación" className="h-9 min-w-40 flex-1" maxLength={500} />
      {editable && (
        <Button type="submit" size="sm" variant="outline" loading={pending}>
          Guardar
        </Button>
      )}
      {removable && (
        <ConfirmButton
          action={removeDrillParticipantAction.bind(null, participant.id, drillId)}
          title="Retirar de la convocatoria"
          description={`${participant.name} dejará de estar convocado(a) a este simulacro.`}
          confirmLabel="Retirar"
          variant="ghost"
          size="sm"
          ariaLabel={`Retirar a ${participant.name}`}
        >
          <Trash2 className="h-4 w-4" aria-hidden />
        </ConfirmButton>
      )}
    </form>
  );
}

export function InviteDrillForm({ drillId }: { drillId: string }) {
  const { onSubmit, pending, errors } = useActionForm(inviteDrillAction);
  return (
    <form onSubmit={onSubmit} className="flex flex-col gap-2 sm:flex-row sm:items-start">
      <input type="hidden" name="drillId" value={drillId} />
      <div className="flex-1">
        <PersonPicker name="personId" invalid={Boolean(errors("personId"))} />
        {errors("personId") && <p className="mt-1 text-sm text-danger">{errors("personId")![0]}</p>}
      </div>
      <OptionSelect name="role" options={DRILL_OPTIONS.role} emptyLabel="Rol (opcional)" ariaLabel="Rol en el simulacro" className="sm:w-48" />
      <Button type="submit" loading={pending}>
        <UserPlus className="h-4 w-4" aria-hidden /> Convocar
      </Button>
    </form>
  );
}

export function InviteGroupsForm({ drillId, siteName }: { drillId: string; siteName: string | null }) {
  const { onSubmit, pending, errors } = useActionForm(inviteGroupsAction);
  const defaults: BrigadeRole[] = ["BRIGADIER", "EVAC_COORDINATOR"];
  return (
    <form onSubmit={onSubmit} className="rounded-lg border border-border p-3" aria-label="Convocar grupos">
      <input type="hidden" name="drillId" value={drillId} />
      <p className="text-sm font-medium">Convocar grupos completos{siteName ? ` de ${siteName}` : ""}</p>
      <div className="mt-1 flex flex-wrap items-center gap-1">
        {BRIGADE_ROLES.map((r) => (
          <Checkbox key={r} name="roles" value={r} defaultChecked={defaults.includes(r)} label={BRIGADE_ROLE_INFO[r].plural} />
        ))}
        <Button type="submit" size="sm" variant="outline" loading={pending}>
          <UsersRound className="h-4 w-4" aria-hidden /> Convocar grupos
        </Button>
      </div>
      {errors("roles") && <p className="mt-1 text-sm text-danger">{errors("roles")![0]}</p>}
    </form>
  );
}
