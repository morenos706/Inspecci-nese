import { PageHeader } from "@/components/ui/page-header";
import { DrillForm } from "@/components/drills/drill-form";
import { expiryISO } from "@/lib/expiry";
import { requirePagePermission } from "@/server/auth/current-user";
import { orNotFound } from "@/server/page-helpers";
import { getDrill } from "@/server/services/drills.service";
import { listSiteOptions } from "@/server/services/sites.service";

export const metadata = { title: "Editar simulacro" };

export default async function EditDrillPage({ params }: PageProps<"/brigade/drills/[id]/edit">) {
  await requirePagePermission("drills.manage");
  const { id } = await params;
  const [drill, sites] = await Promise.all([orNotFound(getDrill(id)), listSiteOptions()]);
  return (
    <>
      <PageHeader title={drill.name} back={{ href: `/brigade/drills/${id}`, label: "Simulacro" }} />
      <DrillForm drill={{ ...drill, date: expiryISO(drill.date) }} sites={sites} />
    </>
  );
}
