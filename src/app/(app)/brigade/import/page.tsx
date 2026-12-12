import { PageHeader } from "@/components/ui/page-header";
import { ImportWizard } from "@/components/import/import-wizard";
import { requirePagePermission } from "@/server/auth/current-user";

export const metadata = { title: "Importar personas" };

export default async function BrigadeImportPage() {
  await requirePagePermission("people.manage");
  return (
    <>
      <PageHeader
        title="Importar personas e integrantes"
        description="Crea o actualiza la hoja de vida de las personas y vincúlalas a la brigada desde un archivo Excel."
        back={{ href: "/brigade", label: "Tablero de la brigada" }}
      />
      <ImportWizard
        endpoint="/api/brigade/import"
        templateHref="/api/brigade/import/template"
        templateDescription="Una fila por persona: datos personales y laborales, salud, tallas de dotación y roles en la brigada."
        templateHint="Las personas se identifican por documento: si ya existen, solo se actualizan las celdas con valor. Los roles nuevos reciben el siguiente código (BRG, CEV, CME)."
        doneHref="/brigade/people"
        doneLabel="Ver personas"
      />
    </>
  );
}
