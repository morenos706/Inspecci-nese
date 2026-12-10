import { PageHeader } from "@/components/ui/page-header";
import { RecordForm } from "@/components/training/record-form";
import { fullName } from "@/lib/validation/people";
import { requirePagePermission } from "@/server/auth/current-user";
import { orNotFound } from "@/server/page-helpers";
import { getPerson } from "@/server/services/people.service";

export const metadata = { title: "Registrar formación" };

export default async function NewRecordPage({ params }: PageProps<"/brigade/people/[id]/training/new">) {
  await requirePagePermission("training.manage");
  const { id } = await params;
  const person = await orNotFound(getPerson(id));
  return (
    <>
      <PageHeader title="Registrar formación" description={fullName(person)} back={{ href: `/brigade/people/${id}`, label: "Ficha" }} />
      <RecordForm personId={id} />
    </>
  );
}
