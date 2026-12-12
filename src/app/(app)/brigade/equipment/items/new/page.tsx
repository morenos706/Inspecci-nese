import { PageHeader } from "@/components/ui/page-header";
import { ItemForm } from "@/components/equipment/item-form";
import { requirePagePermission } from "@/server/auth/current-user";

export const metadata = { title: "Agregar elemento de dotación" };

export default async function NewItemPage() {
  await requirePagePermission("equipment.manage");
  return (
    <>
      <PageHeader title="Agregar elemento de dotación" back={{ href: "/brigade/equipment", label: "Dotación" }} />
      <ItemForm />
    </>
  );
}
