"use client";

import { useId, useRef } from "react";
import { Ban } from "lucide-react";
import { Button } from "@/components/ui/button";
import { FormField } from "@/components/ui/form-field";
import { Textarea } from "@/components/ui/input";
import { useActionForm } from "@/hooks/use-action-form";
import { voidIncidentAction } from "@/server/actions/incidents.actions";

/** Anular una novedad exige un motivo, que queda en la auditoría. */
export function VoidIncident({ id, code }: { id: string; code: string }) {
  const dialogRef = useRef<HTMLDialogElement>(null);
  const titleId = useId();
  const { onSubmit, pending, errors } = useActionForm(voidIncidentAction, { onSuccess: () => dialogRef.current?.close() });
  return (
    <>
      <Button variant="outline" onClick={() => dialogRef.current?.showModal()}>
        <Ban className="h-4 w-4" aria-hidden /> Anular
      </Button>
      <dialog ref={dialogRef} aria-labelledby={titleId} className="m-auto w-[calc(100%-2rem)] max-w-md rounded-xl bg-surface p-0 shadow-xl">
        <form onSubmit={onSubmit} noValidate>
          <input type="hidden" name="id" value={id} />
          <div className="space-y-3 p-5">
            <h2 id={titleId} className="text-lg font-semibold">
              Anular {code}
            </h2>
            <p className="text-sm text-muted">La novedad deja de contar en los indicadores. Las firmas se conservan y puede restaurarse.</p>
            <FormField label="Motivo" errors={errors("reason")} required>
              <Textarea name="reason" rows={3} maxLength={255} />
            </FormField>
          </div>
          <div className="flex flex-col-reverse gap-2 border-t border-border bg-surface-muted p-4 sm:flex-row sm:justify-end">
            <Button variant="outline" onClick={() => dialogRef.current?.close()} disabled={pending}>
              Cancelar
            </Button>
            <Button type="submit" variant="danger" loading={pending}>
              Anular novedad
            </Button>
          </div>
        </form>
      </dialog>
    </>
  );
}
