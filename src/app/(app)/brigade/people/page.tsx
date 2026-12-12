import { Contact, FileUp, Plus } from "lucide-react";
import { ActiveBadge, Badge } from "@/components/ui/badge";
import { ButtonLink } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { DataList } from "@/components/ui/data-list";
import { EmptyState } from "@/components/ui/empty-state";
import { FilterBar } from "@/components/ui/filter-bar";
import { PageHeader } from "@/components/ui/page-header";
import { Pagination } from "@/components/ui/pagination";
import { fullName, peopleQuerySchema } from "@/lib/validation/people";
import { requirePagePermission } from "@/server/auth/current-user";
import { canSeeSensitive, listPeople, maskDocument } from "@/server/services/people.service";
import { listProcessOptions } from "@/server/services/processes.service";
import { listSiteOptions } from "@/server/services/sites.service";

export const metadata = { title: "Personas" };

export default async function PeoplePage({ searchParams }: PageProps<"/brigade/people">) {
  const user = await requirePagePermission("people.read", "people.manage");
  const query = peopleQuerySchema.parse(await searchParams);
  const [result, sites, processes] = await Promise.all([listPeople(query), listSiteOptions(), listProcessOptions()]);
  const sensitive = canSeeSensitive(user);
  const canManage = user.permissions.has("people.manage");

  return (
    <>
      <PageHeader
        title="Personas"
        description="Ficha única de cada persona de la brigada, el comité y las novedades."
        actions={
          canManage && (
            <div className="flex flex-wrap gap-2">
              <ButtonLink href="/brigade/import" variant="outline">
                <FileUp className="h-4 w-4" aria-hidden /> Importar Excel
              </ButtonLink>
              <ButtonLink href="/brigade/people/new">
                <Plus className="h-4 w-4" aria-hidden /> Nueva persona
              </ButtonLink>
            </div>
          )
        }
      />
      <Card>
        <FilterBar
          q={query.q}
          placeholder="Buscar por nombre, documento, correo o cargo"
          resetHref="/brigade/people"
          selects={[
            { name: "site", label: "Sede", value: query.site, options: sites.map((s) => ({ value: s.id, label: s.name })) },
            { name: "process", label: "Área", value: query.process, options: processes.map((p) => ({ value: p.id, label: p.name })) },
            {
              name: "status",
              label: "Estado",
              value: query.status === "active" ? undefined : query.status,
              options: [
                { value: "inactive", label: "Inactivas" },
                { value: "all", label: "Todas" },
              ],
            },
            {
              name: "account",
              label: "Usuario",
              value: query.account,
              options: [
                { value: "with", label: "Con usuario" },
                { value: "without", label: "Sin usuario" },
              ],
            },
          ]}
        />
        <DataList
          caption="Personas"
          rows={result.items}
          rowKey={(p) => p.id}
          rowHref={(p) => `/brigade/people/${p.id}`}
          empty={
            <EmptyState
              icon={Contact}
              title="No hay personas"
              description="Registra a los brigadistas, coordinadores y miembros del comité."
              action={canManage && <ButtonLink href="/brigade/people/new">Nueva persona</ButtonLink>}
            />
          }
          columns={[
            {
              key: "name",
              header: "Nombre",
              cell: (p) => (
                <span>
                  {fullName(p)}
                  <span className="block text-xs font-normal text-subtle">{p.jobTitle ?? "—"}</span>
                </span>
              ),
            },
            {
              key: "doc",
              header: "Documento",
              hideOnMobile: true,
              cell: (p) => <span className="tabular-nums">{sensitive ? p.documentNumber : maskDocument(p.documentNumber)}</span>,
            },
            { key: "site", header: "Sede / área", cell: (p) => [p.site?.name, p.process?.name].filter(Boolean).join(" · ") || "—" },
            { key: "mobile", header: "Celular", hideOnMobile: true, cell: (p) => p.mobile ?? "—" },
            {
              key: "user",
              header: "Usuario",
              cell: (p) => (p.user ? <Badge tone={p.user.active ? "primary" : "neutral"}>{p.user.email}</Badge> : <Badge>Sin usuario</Badge>),
            },
            { key: "active", header: "Estado", cell: (p) => <ActiveBadge active={p.active} /> },
          ]}
        />
        <Pagination
          page={result.page}
          pageCount={result.pageCount}
          total={result.total}
          basePath="/brigade/people"
          searchParams={{ q: query.q, site: query.site, process: query.process, status: query.status, account: query.account }}
        />
      </Card>
    </>
  );
}
