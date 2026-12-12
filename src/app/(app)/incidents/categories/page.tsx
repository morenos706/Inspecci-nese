import { Card, CardBody, CardHeader } from "@/components/ui/card";
import { PageHeader } from "@/components/ui/page-header";
import { CategoryForm } from "@/components/incidents/category-form";
import { IncidentTabs } from "@/components/incidents/incident-tabs";
import { requirePagePermission } from "@/server/auth/current-user";
import { listCategories } from "@/server/services/incidents.service";

export const metadata = { title: "Tipos de novedad" };

export default async function IncidentCategoriesPage() {
  await requirePagePermission("incidents.manage");
  const categories = await listCategories();
  return (
    <>
      <PageHeader title="Novedades" description="Tipos de novedad que se ofrecen al registrar. Los inactivos conservan su historial." />
      <IncidentTabs active="/incidents/categories" canManage />
      <Card className="mb-6">
        <CardHeader title="Nuevo tipo" />
        <CardBody>
          <CategoryForm />
        </CardBody>
      </Card>
      <Card>
        <CardHeader title="Tipos registrados" description={`${categories.length} tipos`} />
        <ul className="divide-y divide-border">
          {categories.map((c) => (
            <li key={c.id} className="space-y-1 px-4 py-4">
              <CategoryForm category={c} />
              <p className="text-xs text-subtle">
                {c._count.incidents} {c._count.incidents === 1 ? "novedad" : "novedades"}
              </p>
            </li>
          ))}
        </ul>
      </Card>
    </>
  );
}
