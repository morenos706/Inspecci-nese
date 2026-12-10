"use client";

import { Trash2, UserPlus } from "lucide-react";
import { Button } from "@/components/ui/button";
import { ConfirmButton } from "@/components/ui/confirm-button";
import { Input, Select } from "@/components/ui/input";
import { PersonPicker } from "@/components/brigade/person-picker";
import { useActionForm } from "@/hooks/use-action-form";
import { inviteAction, removeParticipantAction, updateParticipantAction } from "@/server/actions/training.actions";

const tri = (v: boolean | null) => (v === true ? "yes" : v === false ? "no" : "");

export function ParticipantRowForm({
  participant,
  sessionId,
  editable,
  removable,
}: {
  participant: { id: string; attended: boolean | null; approved: boolean | null; grade: string | null; name: string };
  sessionId: string;
  editable: boolean;
  removable: boolean;
}) {
  const { onSubmit, pending } = useActionForm(updateParticipantAction);
  return (
    <form onSubmit={onSubmit} className="flex flex-wrap items-center gap-2" aria-label={`Asistencia de ${participant.name}`}>
      <input type="hidden" name="participantId" value={participant.id} />
      <Select name="attended" defaultValue={tri(participant.attended)} disabled={!editable} aria-label="Asistió" className="h-9 w-32">
        <option value="">Asistencia…</option>
        <option value="yes">Asistió</option>
        <option value="no">No asistió</option>
      </Select>
      <Select name="approved" defaultValue={tri(participant.approved)} disabled={!editable} aria-label="Resultado" className="h-9 w-32">
        <option value="">Resultado…</option>
        <option value="yes">Aprobó</option>
        <option value="no">Reprobó</option>
      </Select>
      <Input name="grade" defaultValue={participant.grade ?? ""} disabled={!editable} placeholder="Nota" aria-label="Calificación" className="h-9 w-20" maxLength={30} />
      {editable && (
        <Button type="submit" size="sm" variant="outline" loading={pending}>
          Guardar
        </Button>
      )}
      {removable && (
        <ConfirmButton
          action={removeParticipantAction.bind(null, participant.id, sessionId)}
          title="Retirar de la convocatoria"
          description={`${participant.name} dejará de estar convocado(a) a esta capacitación.`}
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

export function InviteForm({ sessionId }: { sessionId: string }) {
  const { onSubmit, pending, errors } = useActionForm(inviteAction);
  return (
    <form onSubmit={onSubmit} className="flex flex-col gap-2 sm:flex-row sm:items-start">
      <input type="hidden" name="sessionId" value={sessionId} />
      <div className="flex-1">
        <PersonPicker name="personId" invalid={Boolean(errors("personId"))} />
        {errors("personId") && <p className="mt-1 text-sm text-danger">{errors("personId")![0]}</p>}
      </div>
      <Button type="submit" loading={pending}>
        <UserPlus className="h-4 w-4" aria-hidden /> Convocar
      </Button>
    </form>
  );
}
