import { NotebookPen, Plus } from "lucide-react";
import { Badge } from "@/components/ui/badge";
import { ButtonLink } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { DataList } from "@/components/ui/data-list";
import { EmptyState } from "@/components/ui/empty-state";
import { FilterBar } from "@/components/ui/filter-bar";
import { PageHeader } from "@/components/ui/page-header";
import { Pagination } from "@/components/ui/pagination";
import { CommitteeTabs } from "@/components/committee/committee-tabs";
import { formatDate, formatNumber } from "@/lib/utils";
import { meetingsQuerySchema } from "@/lib/validation/committee";
import { requirePagePermission } from "@/server/auth/current-user";
import { listMeetings } from "@/server/services/committee.service";

export const metadata = { title: "Comité de emergencias" };

export default async function MeetingsPage({ searchParams }: PageProps<"/brigade/committee">) {
  const user = await requirePagePermission("committee.read", "committee.manage");
  const query = meetingsQuerySchema.parse(await searchParams);
  const result = await listMeetings(query);
  const canManage = user.permissions.has("committee.manage");
  const thisYear = new Date().getFullYear();

  return (
    <>
      <PageHeader
        title="Comité de emergencias"
        description="Reuniones del comité, actas, asistencia y compromisos."
        actions={
          canManage && (
            <ButtonLink href="/brigade/committee/new">
              <Plus className="h-4 w-4" aria-hidden /> Registrar reunión
            </ButtonLink>
          )
        }
      />
      <CommitteeTabs active="/brigade/committee" />
      <Card>
        <FilterBar
          q={query.q}
          placeholder="Buscar por tema, número de acta o conclusiones"
          resetHref="/brigade/committee"
          selects={[
            {
              name: "year",
              label: "Año",
              value: query.year ? String(query.year) : undefined,
              options: [thisYear, thisYear - 1, thisYear - 2].map((y) => ({ value: String(y), label: String(y) })),
            },
          ]}
        />
        <DataList
          caption="Reuniones del comité"
          rows={result.items}
          rowKey={(m) => m.id}
          rowHref={(m) => `/brigade/committee/${m.id}`}
          empty={
            <EmptyState
              icon={NotebookPen}
              title="No hay reuniones registradas"
              description="Registra la primera reunión del comité y su acta."
              action={canManage && <ButtonLink href="/brigade/committee/new">Registrar reunión</ButtonLink>}
            />
          }
          columns={[
            {
              key: "topic",
              header: "Reunión",
              cell: (m) => (
                <span>
                  {m.topic}
                  <span className="block text-xs font-normal text-subtle">
                    {m.minutesNumber ?? formatNumber(m.number)} · {m.type}
                  </span>
                </span>
              ),
            },
            { key: "date", header: "Fecha", cell: (m) => `${formatDate(m.date)}${m.time ? ` ${m.time}` : ""}` },
            { key: "place", header: "Lugar", hideOnMobile: true, cell: (m) => m.place ?? "—" },
            { key: "att", header: "Asistencia", cell: (m) => `${m.attendees.length} de ${m._count.attendees}` },
            {
              key: "commitments",
              header: "Compromisos",
              cell: (m) =>
                m._count.commitments ? (
                  <span className="flex flex-wrap gap-1">
                    <Badge>{m._count.commitments}</Badge>
                    {m.commitments.length > 0 && <Badge tone="warning">{m.commitments.length} abiertos</Badge>}
                  </span>
                ) : (
                  "—"
                ),
            },
          ]}
        />
        <Pagination
          page={result.page}
          pageCount={result.pageCount}
          total={result.total}
          basePath="/brigade/committee"
          searchParams={{ q: query.q, year: query.year ? String(query.year) : undefined }}
        />
      </Card>
    </>
  );
}
