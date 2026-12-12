import { PageHeader } from "@/components/ui/page-header";
import { DrillForm } from "@/components/drills/drill-form";
import { requirePagePermission } from "@/server/auth/current-user";
import { listSiteOptions } from "@/server/services/sites.service";

export const metadata = { title: "Programar simulacro" };

export default async function NewDrillPage() {
  await requirePagePermission("drills.manage");
  const sites = await listSiteOptions();
  return (
    <>
      <PageHeader title="Programar simulacro" back={{ href: "/brigade/drills", label: "Simulacros" }} />
      <DrillForm sites={sites} />
    </>
  );
}
