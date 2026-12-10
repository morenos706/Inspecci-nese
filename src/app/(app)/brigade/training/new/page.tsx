import { PageHeader } from "@/components/ui/page-header";
import { SessionForm } from "@/components/training/session-form";
import { requirePagePermission } from "@/server/auth/current-user";
import { listSiteOptions } from "@/server/services/sites.service";

export const metadata = { title: "Programar capacitación" };

export default async function NewSessionPage() {
  await requirePagePermission("training.manage");
  const sites = await listSiteOptions();
  return (
    <>
      <PageHeader title="Programar capacitación" back={{ href: "/brigade/training", label: "Formación" }} />
      <SessionForm sites={sites} />
    </>
  );
}
