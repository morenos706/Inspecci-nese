import { PageHeader } from "@/components/ui/page-header";
import { DeliveryForm } from "@/components/equipment/delivery-form";
import { requirePagePermission } from "@/server/auth/current-user";
import { itemOptions, suggestedSizes } from "@/server/services/equipment.service";
import { getPerson } from "@/server/services/people.service";

export const metadata = { title: "Registrar entrega de dotación" };

export default async function NewDeliveryPage({ searchParams }: PageProps<"/brigade/equipment/deliveries/new">) {
  await requirePagePermission("equipment.manage");
  const sp = await searchParams;
  const personId = typeof sp.person === "string" ? sp.person : undefined;
  const person = personId ? await getPerson(personId).catch(() => null) : null;
  const [items, sizes] = await Promise.all([itemOptions(), person ? suggestedSizes(person.id) : Promise.resolve(undefined)]);
  const back = person ? `/brigade/people/${person.id}` : "/brigade/equipment/deliveries";
  return (
    <>
      <PageHeader title="Registrar entrega de dotación" back={{ href: back, label: person ? "Hoja de vida" : "Entregas" }} />
      <DeliveryForm
        person={person ? { id: person.id, name: `${person.firstName} ${person.lastName}` } : undefined}
        sizes={sizes}
        items={items}
        back={back}
        returnToPerson={Boolean(person)}
      />
    </>
  );
}
