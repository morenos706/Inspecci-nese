import { notFound } from "next/navigation";
import { FileSpreadsheet, FileText, Plus, ShieldPlus } from "lucide-react";
import { Badge } from "@/components/ui/badge";
import { ButtonLink } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { DataList } from "@/components/ui/data-list";
import { EmptyState } from "@/components/ui/empty-state";
import { FilterBar } from "@/components/ui/filter-bar";
import { PageHeader } from "@/components/ui/page-header";
import { Pagination } from "@/components/ui/pagination";
import {
  BRIGADE_ROLES,
  BRIGADE_ROLE_INFO,
  MEMBER_STATUSES,
  MEMBER_STATUS_LABELS,
  MEMBER_STATUS_TONES,
  TRAINING_STATUS_LABELS,
  TRAINING_STATUS_TONES,
  type TrainingStatus,
} from "@/lib/brigade";
import { membersQuerySchema } from "@/lib/validation/brigade";
import { requirePagePermission } from "@/server/auth/current-user";
import { listMembers, memberFilterValues } from "@/server/services/brigade.service";
import { listSiteOptions } from "@/server/services/sites.service";

export const metadata = { title: "Brigada" };

export default async function MembersPage({ params, searchParams }: PageProps<"/brigade/members/[slug]">) {
  const user = await requirePagePermission("brigade.read", "brigade.manage");
  const { slug } = await params;
  const role = BRIGADE_ROLES.find((r) => BRIGADE_ROLE_INFO[r].slug === slug);
  if (!role) notFound();
  const info = BRIGADE_ROLE_INFO[role];
  const query = membersQuerySchema.parse(await searchParams);
  const [result, sites, typeValues] = await Promise.all([listMembers(role, query), listSiteOptions(), memberFilterValues(role)]);
  const canManage = user.permissions.has("brigade.manage");
  const typeLabel = role === "BRIGADIER" ? "Tipo de brigada" : role === "COMMITTEE" ? "Rol en el comité" : "Edificio";

  return (
    <>
      <PageHeader
        title={info.plural}
        description={
          role === "BRIGADIER"
            ? "Integrantes de la brigada de emergencias con su hoja de vida, formación y dotación."
            : role === "EVAC_COORDINATOR"
              ? "Responsables de la evacuación por área, edificio y piso."
              : "Integrantes del comité de emergencias y su rol."
        }
        actions={
          <div className="flex flex-wrap gap-2">
            <ButtonLink href={`/api/reports/brigade?format=xlsx&role=${role}`} variant="outline" prefetch={false}>
              <FileSpreadsheet className="h-4 w-4" aria-hidden /> Excel
            </ButtonLink>
            <ButtonLink href={`/api/reports/brigade?format=pdf&role=${role}`} variant="outline" prefetch={false}>
              <FileText className="h-4 w-4" aria-hidden /> PDF
            </ButtonLink>
            {canManage && (
              <ButtonLink href={`/brigade/members/${slug}/new`}>
                <Plus className="h-4 w-4" aria-hidden /> Nuevo
              </ButtonLink>
            )}
          </div>
        }
      />
      <Card>
        <FilterBar
          q={query.q}
          placeholder="Buscar por nombre, documento o código"
          resetHref={`/brigade/members/${slug}`}
          selects={[
            { name: "site", label: "Sede", value: query.site, options: sites.map((s) => ({ value: s.id, label: s.name })) },
            { name: "type", label: typeLabel, value: query.type, options: typeValues.map((v) => ({ value: v, label: v })) },
            {
              name: "status",
              label: "Estado",
              value: query.status === "ACTIVE" ? undefined : query.status,
              options: [...MEMBER_STATUSES.filter((s) => s !== "ACTIVE").map((s) => ({ value: s, label: MEMBER_STATUS_LABELS[s] })), { value: "all", label: "Todos" }],
            },
            ...(role !== "COMMITTEE"
              ? [
                  {
                    name: "training",
                    label: "Capacitación",
                    value: query.training,
                    options: (Object.keys(TRAINING_STATUS_LABELS) as TrainingStatus[]).map((t) => ({ value: t, label: TRAINING_STATUS_LABELS[t] })),
                  },
                ]
              : []),
          ]}
        />
        <DataList
          caption={info.plural}
          rows={result.items}
          rowKey={(m) => m.id}
          rowHref={(m) => `/brigade/people/${m.person.id}`}
          empty={
            <EmptyState
              icon={ShieldPlus}
              title={`No hay ${info.plural.toLowerCase()}`}
              description="Vincula personas registradas a la brigada."
              action={canManage && <ButtonLink href={`/brigade/members/${slug}/new`}>Nuevo</ButtonLink>}
            />
          }
          columns={[
            {
              key: "name",
              header: "Nombre",
              cell: (m) => (
                <span>
                  {m.person.firstName} {m.person.lastName}
                  <span className="block text-xs font-normal text-subtle">
                    {m.code} · {m.person.jobTitle ?? "—"}
                  </span>
                </span>
              ),
            },
            {
              key: "detail",
              header: role === "BRIGADIER" ? "Brigada" : role === "COMMITTEE" ? "Rol" : "Asignación",
              cell: (m) =>
                role === "BRIGADIER"
                  ? [m.brigadeType, m.trainingLevel].filter(Boolean).join(" · ") || "—"
                  : role === "COMMITTEE"
                    ? (m.committeeRole ?? "—")
                    : [m.assignedArea, m.building, m.floor && `Piso ${m.floor}`].filter(Boolean).join(" · ") || "—",
            },
            { key: "site", header: "Sede / área", hideOnMobile: true, cell: (m) => [m.person.site?.name, m.person.process?.name].filter(Boolean).join(" · ") || "—" },
            { key: "mobile", header: "Celular", hideOnMobile: true, cell: (m) => m.person.mobile ?? "—" },
            ...(role !== "COMMITTEE"
              ? [
                  {
                    key: "training",
                    header: "Capacitación",
                    cell: (m: (typeof result.items)[number]) =>
                      m.trainingStatus ? (
                        <Badge tone={TRAINING_STATUS_TONES[m.trainingStatus as TrainingStatus]}>{TRAINING_STATUS_LABELS[m.trainingStatus as TrainingStatus]}</Badge>
                      ) : (
                        "—"
                      ),
                  },
                ]
              : []),
            { key: "status", header: "Estado", cell: (m) => <Badge tone={MEMBER_STATUS_TONES[m.status]}>{MEMBER_STATUS_LABELS[m.status]}</Badge> },
          ]}
        />
        <Pagination
          page={result.page}
          pageCount={result.pageCount}
          total={result.total}
          basePath={`/brigade/members/${slug}`}
          searchParams={{ q: query.q, site: query.site, type: query.type, status: query.status, training: query.training }}
        />
      </Card>
    </>
  );
}
