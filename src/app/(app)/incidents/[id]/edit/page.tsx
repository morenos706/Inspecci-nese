import { redirect } from "next/navigation";
import { PageHeader } from "@/components/ui/page-header";
import { IncidentForm } from "@/components/incidents/incident-form";
import { env } from "@/lib/env";
import { incidentCode } from "@/lib/incidents";
import { localDateTimeInput } from "@/lib/utils";
import { requirePagePermission } from "@/server/auth/current-user";
import { orNotFound } from "@/server/page-helpers";
import { getIncident, incidentFormOptions } from "@/server/services/incidents.service";

export const metadata = { title: "Editar novedad" };

export default async function EditIncidentPage({ params }: PageProps<"/incidents/[id]/edit">) {
  const user = await requirePagePermission("incidents.create", "incidents.manage");
  const { id } = await params;
  const n = await orNotFound(getIncident(id, user));
  if (!n.canEdit || n.voided) redirect(`/incidents/${id}`);
  const options = await incidentFormOptions(n);
  const signed = n.signatures.some((s) => s.validity === "VALID");
  return (
    <>
      <PageHeader
        title={`Editar ${incidentCode(n.number)}`}
        description={signed ? "Atención: al cambiar el contenido, las firmas vigentes quedarán marcadas como «Requiere nueva firma»." : undefined}
        back={{ href: `/incidents/${id}`, label: incidentCode(n.number) }}
      />
      <IncidentForm
        incident={{ ...n, occurredAt: localDateTimeInput(n.occurredAt, env.APP_TIMEZONE) }}
        options={options}
        now={localDateTimeInput(new Date(), env.APP_TIMEZONE)}
        defaultResponsibleId={n.responsibleId}
        back={`/incidents/${id}`}
      />
    </>
  );
}
