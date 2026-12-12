"use client";

import { Trash2, UserPlus } from "lucide-react";
import { Button } from "@/components/ui/button";
import { ConfirmButton } from "@/components/ui/confirm-button";
import { PersonPicker } from "@/components/brigade/person-picker";
import { useActionForm } from "@/hooks/use-action-form";
import { addAttendeeAction, removeAttendeeAction, saveAttendanceAction } from "@/server/actions/committee.actions";

export interface AttendeeRow {
  id: string;
  personId: string;
  name: string;
  detail: string;
  attended: boolean | null;
}

/** Lista de chequeo de asistencia: se marca quién asistió y se guarda de una vez. */
export function AttendanceForm({ meetingId, attendees, editable }: { meetingId: string; attendees: AttendeeRow[]; editable: boolean }) {
  const { onSubmit, pending } = useActionForm(saveAttendanceAction);
  return (
    <form onSubmit={onSubmit} aria-label="Asistencia">
      <input type="hidden" name="meetingId" value={meetingId} />
      <ul className="divide-y divide-border">
        {attendees.map((a) => (
          <li key={a.id} className="flex items-center gap-3 px-4 py-2.5 sm:px-6">
            <input
              type="checkbox"
              name="attended"
              value={a.id}
              id={`att-${a.id}`}
              defaultChecked={a.attended === true}
              disabled={!editable}
              className="h-5 w-5 shrink-0 rounded border-border-strong accent-primary"
            />
            <label htmlFor={`att-${a.id}`} className="min-w-0 flex-1 cursor-pointer">
              <span className="block font-medium">{a.name}</span>
              {a.detail && <span className="block text-xs text-subtle">{a.detail}</span>}
            </label>
            {editable && (
              <ConfirmButton
                action={removeAttendeeAction.bind(null, a.id)}
                title="Retirar de la lista"
                description={`${a.name} dejará de aparecer en la lista de asistencia de esta reunión.`}
                confirmLabel="Retirar"
                variant="ghost"
                size="sm"
                ariaLabel={`Retirar a ${a.name}`}
              >
                <Trash2 className="h-4 w-4" aria-hidden />
              </ConfirmButton>
            )}
          </li>
        ))}
      </ul>
      {editable && attendees.length > 0 && (
        <div className="border-t border-border px-4 py-3 sm:px-6">
          <Button type="submit" variant="outline" loading={pending}>
            Guardar asistencia
          </Button>
        </div>
      )}
    </form>
  );
}

export function AddAttendeeForm({ meetingId }: { meetingId: string }) {
  const { onSubmit, pending, errors } = useActionForm(addAttendeeAction);
  return (
    <form onSubmit={onSubmit} className="flex flex-col gap-2">
      <input type="hidden" name="meetingId" value={meetingId} />
      <div className="flex-1">
        <PersonPicker name="personId" invalid={Boolean(errors("personId"))} />
        {errors("personId") && <p className="mt-1 text-sm text-danger">{errors("personId")![0]}</p>}
      </div>
      <Button type="submit" variant="outline" loading={pending}>
        <UserPlus className="h-4 w-4" aria-hidden /> Agregar asistente
      </Button>
    </form>
  );
}
