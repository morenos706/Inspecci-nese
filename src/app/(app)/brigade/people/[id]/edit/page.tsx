import { PageHeader } from "@/components/ui/page-header";
import { PersonForm } from "@/components/brigade/person-form";
import { expiryISO } from "@/lib/expiry";
import { fullName } from "@/lib/validation/people";
import { requirePagePermission } from "@/server/auth/current-user";
import { orNotFound } from "@/server/page-helpers";
import { canSeeSensitive, getPerson, listLinkableUsers } from "@/server/services/people.service";
import { listProcessOptions } from "@/server/services/processes.service";
import { listSiteOptions } from "@/server/services/sites.service";

export const metadata = { title: "Editar persona" };

export default async function EditPersonPage({ params }: PageProps<"/brigade/people/[id]/edit">) {
  const user = await requirePagePermission("people.manage");
  const { id } = await params;
  const person = await orNotFound(getPerson(id));
  const [sites, processes, users] = await Promise.all([listSiteOptions(), listProcessOptions(), listLinkableUsers(id)]);
  return (
    <>
      <PageHeader title={fullName(person)} back={{ href: `/brigade/people/${id}`, label: "Ficha" }} />
      <PersonForm
        person={{
          ...person,
          birthDate: person.birthDate ? expiryISO(person.birthDate) : null,
          hireDate: person.hireDate ? expiryISO(person.hireDate) : null,
        }}
        sites={sites}
        processes={processes}
        users={users}
        sensitive={canSeeSensitive(user)}
      />
    </>
  );
}
