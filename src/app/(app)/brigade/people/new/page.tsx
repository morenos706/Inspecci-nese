import { PageHeader } from "@/components/ui/page-header";
import { PersonForm } from "@/components/brigade/person-form";
import { requirePagePermission } from "@/server/auth/current-user";
import { canSeeSensitive, listLinkableUsers } from "@/server/services/people.service";
import { listProcessOptions } from "@/server/services/processes.service";
import { listSiteOptions } from "@/server/services/sites.service";

export const metadata = { title: "Nueva persona" };

export default async function NewPersonPage() {
  const user = await requirePagePermission("people.manage");
  const [sites, processes, users] = await Promise.all([listSiteOptions(), listProcessOptions(), listLinkableUsers()]);
  return (
    <>
      <PageHeader title="Nueva persona" back={{ href: "/brigade/people", label: "Personas" }} />
      <PersonForm sites={sites} processes={processes} users={users}
        sensitive={canSeeSensitive(user)} />
    </>
  );
}
