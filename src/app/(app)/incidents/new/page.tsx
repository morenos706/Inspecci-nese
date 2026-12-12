import { PageHeader } from "@/components/ui/page-header";
import { IncidentForm } from "@/components/incidents/incident-form";
import { env } from "@/lib/env";
import { localDateTimeInput } from "@/lib/utils";
import { requirePagePermission } from "@/server/auth/current-user";
import { incidentFormOptions } from "@/server/services/incidents.service";

export const metadata = { title: "Registrar novedad" };

export default async function NewIncidentPage() {
  const user = await requirePagePermission("incidents.create", "incidents.manage");
  const options = await incidentFormOptions();
  return (
    <>
      <PageHeader
        title="Registrar novedad"
        description="Después de guardar firmarás el reporte en pantalla."
        back={{ href: "/incidents", label: "Novedades" }}
      />
      <IncidentForm options={options} now={localDateTimeInput(new Date(), env.APP_TIMEZONE)} defaultResponsibleId={user.id} back="/incidents" />
    </>
  );
}
