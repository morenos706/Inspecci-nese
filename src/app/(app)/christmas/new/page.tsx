import { PageHeader } from "@/components/ui/page-header";
import { RecordForm } from "@/components/christmas/record-form";
import { requirePagePermission } from "@/server/auth/current-user";
import { xmasFormOptions } from "@/server/services/christmas.service";

export const metadata = { title: "Registrar avistamiento o captura" };

export default async function NewXmasRecordPage({ searchParams }: PageProps<"/christmas/new">) {
  await requirePagePermission("christmas.register", "christmas.manage");
  const sp = await searchParams;
  const options = await xmasFormOptions();
  return (
    <>
      <PageHeader
        title="Plan Navidad"
        description="Registra cada globo que veas o captures. Puedes registrar varios seguidos."
        back={{ href: "/christmas", label: "Tablero" }}
      />
      <RecordForm
        initialKind={sp.kind === "CAPTURE" ? "CAPTURE" : "SIGHTING"}
        sites={options.sites}
        posts={options.posts}
        names={options.names}
        now={options.now}
        minDateTime={options.minRecordDateTime}
      />
    </>
  );
}
