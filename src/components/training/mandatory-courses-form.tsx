"use client";

import { Button } from "@/components/ui/button";
import { FormField } from "@/components/ui/form-field";
import { Textarea } from "@/components/ui/input";
import { useActionForm } from "@/hooks/use-action-form";
import { saveMandatoryCoursesAction } from "@/server/actions/training.actions";

export function MandatoryCoursesForm({ courses, editable }: { courses: string[]; editable: boolean }) {
  const { onSubmit, pending, errors } = useActionForm(saveMandatoryCoursesAction);
  return (
    <form onSubmit={onSubmit} className="space-y-4">
      <FormField
        label="Cursos obligatorios (uno por línea)"
        errors={errors("courses")}
        hint="Un curso cuenta como cumplido si la persona tiene aprobado y vigente un curso cuyo nombre lo contenga (sin importar tildes ni mayúsculas). Ej.: «Primeros auxilios» cubre «Curso de primeros auxilios básicos»."
      >
        <Textarea name="courses" rows={8} defaultValue={courses.join("\n")} disabled={!editable} maxLength={5000} />
      </FormField>
      {editable && (
        <Button type="submit" loading={pending}>
          Guardar y recalcular
        </Button>
      )}
    </form>
  );
}
