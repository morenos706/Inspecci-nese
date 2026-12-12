"use client";

import type { DrillStatus } from "@/generated/prisma/enums";
import { Button } from "@/components/ui/button";
import { Card, CardBody, CardHeader } from "@/components/ui/card";
import { Checkbox } from "@/components/ui/checkbox";
import { FormField } from "@/components/ui/form-field";
import { Input, Select, Textarea } from "@/components/ui/input";
import { FormActions } from "@/components/forms/form-actions";
import { OptionSelect } from "@/components/brigade/person-form";
import { useActionForm } from "@/hooks/use-action-form";
import { DRILL_OPTIONS, DRILL_STATUS_LABELS } from "@/lib/drills";
import { saveDrillAction } from "@/server/actions/drills.actions";

export interface DrillFormValues {
  id: string;
  name: string;
  activityType: string;
  threat: string | null;
  date: string;
  time: string | null;
  siteId: string | null;
  scope: string | null;
  objective: string | null;
  responsibles: string | null;
  inAnnualPlan: boolean;
  status: DrillStatus;
  evacuatedCount: number | null;
  responseMinutes: number | null;
  evacuationMinutes: number | null;
  results: string | null;
  findings: string | null;
  improvements: string | null;
  finalReport: string | null;
}

export function DrillForm({ drill, sites }: { drill?: DrillFormValues; sites: { id: string; name: string }[] }) {
  const { onSubmit, pending, errors } = useActionForm(saveDrillAction);
  const closed = drill?.status === "DONE";
  const statuses: DrillStatus[] = closed ? ["DONE"] : ["PROGRAMMED", "RESCHEDULED", "CANCELLED"];
  return (
    <form onSubmit={onSubmit} className="space-y-6" noValidate>
      {drill && <input type="hidden" name="id" value={drill.id} />}
      <Card>
        <CardHeader title="Planeación" />
        <CardBody className="grid gap-4 sm:grid-cols-2">
          <FormField label="Nombre de la actividad" errors={errors("name")} required className="sm:col-span-2">
            <Input name="name" defaultValue={drill?.name} maxLength={150} placeholder="Ej.: Simulacro de evacuación por sismo" />
          </FormField>
          <FormField label="Tipo de actividad" errors={errors("activityType")} required>
            <OptionSelect name="activityType" options={DRILL_OPTIONS.activityType} value={drill?.activityType ?? "Simulacro"} />
          </FormField>
          <FormField label="Escenario / amenaza" errors={errors("threat")}>
            <OptionSelect name="threat" options={DRILL_OPTIONS.threat} value={drill?.threat} />
          </FormField>
          <FormField label="Fecha" errors={errors("date")} required>
            <Input name="date" type="date" defaultValue={drill?.date ?? ""} />
          </FormField>
          <FormField label="Hora" errors={errors("time")}>
            <Input name="time" type="time" defaultValue={drill?.time ?? ""} />
          </FormField>
          <FormField label="Sede" errors={errors("siteId")}>
            <Select name="siteId" defaultValue={drill?.siteId ?? ""}>
              <option value="">—</option>
              {sites.map((s) => (
                <option key={s.id} value={s.id}>
                  {s.name}
                </option>
              ))}
            </Select>
          </FormField>
          <FormField label="Alcance" errors={errors("scope")} hint="Áreas, pisos o edificios que participan.">
            <Input name="scope" defaultValue={drill?.scope ?? ""} maxLength={300} />
          </FormField>
          <FormField label="Objetivo" errors={errors("objective")} className="sm:col-span-2">
            <Textarea name="objective" defaultValue={drill?.objective ?? ""} maxLength={2000} />
          </FormField>
          <FormField label="Responsables" errors={errors("responsibles")}>
            <Input name="responsibles" defaultValue={drill?.responsibles ?? ""} maxLength={300} />
          </FormField>
          {closed && <input type="hidden" name="status" value="DONE" />}
          <FormField label="Estado" errors={errors("status")} hint={closed ? "Realizado: los resultados se pueden seguir completando." : "Para marcarlo como realizado usa «Cerrar simulacro»."}>
            <Select name={closed ? undefined : "status"} defaultValue={drill?.status ?? "PROGRAMMED"} disabled={closed}>
              {statuses.map((s) => (
                <option key={s} value={s}>
                  {DRILL_STATUS_LABELS[s]}
                </option>
              ))}
            </Select>
          </FormField>
          <div className="sm:col-span-2">
            <Checkbox name="inAnnualPlan" defaultChecked={drill?.inAnnualPlan ?? true} label="Hace parte del plan anual de simulacros" />
          </div>
        </CardBody>
      </Card>
      <Card>
        <CardHeader title="Resultados e informe" description="Se completa después de realizar la actividad." />
        <CardBody className="grid gap-4 sm:grid-cols-3">
          <FormField label="Personas evacuadas" errors={errors("evacuatedCount")} hint="Incluye participantes externos.">
            <Input name="evacuatedCount" type="number" min={0} inputMode="numeric" defaultValue={drill?.evacuatedCount ?? ""} />
          </FormField>
          <FormField label="Tiempo de respuesta (min)" errors={errors("responseMinutes")}>
            <Input name="responseMinutes" type="number" min={0} step={0.1} inputMode="decimal" defaultValue={drill?.responseMinutes ?? ""} />
          </FormField>
          <FormField label="Tiempo total de evacuación (min)" errors={errors("evacuationMinutes")}>
            <Input name="evacuationMinutes" type="number" min={0} step={0.1} inputMode="decimal" defaultValue={drill?.evacuationMinutes ?? ""} />
          </FormField>
          <FormField label="Resultados" errors={errors("results")} className="sm:col-span-3">
            <Textarea name="results" defaultValue={drill?.results ?? ""} maxLength={4000} />
          </FormField>
          <FormField label="Hallazgos" errors={errors("findings")} className="sm:col-span-3">
            <Textarea name="findings" defaultValue={drill?.findings ?? ""} maxLength={4000} />
          </FormField>
          <FormField label="Acciones de mejora" errors={errors("improvements")} className="sm:col-span-3">
            <Textarea name="improvements" defaultValue={drill?.improvements ?? ""} maxLength={4000} />
          </FormField>
          <FormField label="Informe final / conclusiones" errors={errors("finalReport")} className="sm:col-span-3">
            <Textarea name="finalReport" defaultValue={drill?.finalReport ?? ""} maxLength={8000} rows={5} />
          </FormField>
        </CardBody>
      </Card>
      <FormActions cancelHref={drill ? `/brigade/drills/${drill.id}` : "/brigade/drills"}>
        <Button type="submit" loading={pending} className="w-full sm:w-auto">
          {drill ? "Guardar cambios" : "Programar simulacro"}
        </Button>
      </FormActions>
    </form>
  );
}
