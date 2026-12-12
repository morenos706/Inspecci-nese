import { CheckCircle2, ClipboardList, Plus, TriangleAlert, Percent } from "lucide-react";
import { Badge } from "@/components/ui/badge";
import { ButtonLink } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { DataList } from "@/components/ui/data-list";
import { EmptyState } from "@/components/ui/empty-state";
import { FilterBar } from "@/components/ui/filter-bar";
import { PageHeader } from "@/components/ui/page-header";
import { Pagination } from "@/components/ui/pagination";
import { StatCard } from "@/components/ui/stat-card";
import { CommitteeTabs } from "@/components/committee/committee-tabs";
import { COMMITMENT_STATUS_LABELS, COMMITMENT_STATUS_TONES, isCommitmentOverdue } from "@/lib/committee";
import { env } from "@/lib/env";
import { expiryISO } from "@/lib/expiry";
import { formatDate, todayISO } from "@/lib/utils";
import { commitmentsQuerySchema } from "@/lib/validation/committee";
import { requirePagePermission } from "@/server/auth/current-user";
import { commitmentSummary, listCommitments } from "@/server/services/committee.service";

export const metadata = { title: "Compromisos del comité" };

export default async function CommitmentsPage({ searchParams }: PageProps<"/brigade/committee/commitments">) {
  const user = await requirePagePermission("committee.read", "committee.manage");
  const raw = await searchParams;
  const query = commitmentsQuerySchema.parse({ status: "OPEN", ...raw });
  const [result, summary] = await Promise.all([listCommitments(query), commitmentSummary()]);
  const canManage = user.permissions.has("committee.manage");
  const today = todayISO(new Date(), env.APP_TIMEZONE);

  return (
    <>
      <PageHeader
        title="Comité de emergencias"
        description="Compromisos y tareas: responsables, fechas límite y avance."
        actions={
          canManage && (
            <ButtonLink href="/brigade/committee/commitments/new">
              <Plus className="h-4 w-4" aria-hidden /> Registrar compromiso
            </ButtonLink>
          )
        }
      />
      <CommitteeTabs active="/brigade/committee/commitments" />
      <div className="mb-6 grid grid-cols-2 gap-3 lg:grid-cols-4">
        <StatCard label="Abiertos" value={summary.open} icon={ClipboardList} tone="neutral" href="/brigade/committee/commitments?status=OPEN" />
        <StatCard label="Vencidos" value={summary.overdue} icon={TriangleAlert} tone={summary.overdue ? "danger" : "success"} href="/brigade/committee/commitments?status=OVERDUE" />
        <StatCard label="Cumplidos" value={summary.done} icon={CheckCircle2} tone="success" href="/brigade/committee/commitments?status=DONE" />
        <StatCard label="Cumplimiento" value={summary.compliance === null ? "—" : `${summary.compliance} %`} icon={Percent} tone="neutral" />
      </div>
      <Card>
        <FilterBar
          q={query.q}
          placeholder="Buscar por compromiso o responsable"
          resetHref="/brigade/committee/commitments"
          selects={[
            {
              name: "status",
              label: "Estado",
              value: query.status,
              options: [
                { value: "OPEN", label: "Abiertos" },
                { value: "OVERDUE", label: "Vencidos" },
                ...(["PENDING", "IN_PROGRESS", "DONE", "CANCELLED"] as const).map((s) => ({ value: s, label: COMMITMENT_STATUS_LABELS[s] })),
              ],
            },
          ]}
        />
        <DataList
          caption="Compromisos"
          rows={result.items}
          rowKey={(c) => c.id}
          rowHref={(c) => `/brigade/committee/commitments/${c.id}`}
          empty={<EmptyState icon={ClipboardList} title="No hay compromisos" description="No hay compromisos con este filtro." />}
          columns={[
            {
              key: "description",
              header: "Compromiso",
              cell: (c) => (
                <span>
                  <span className="line-clamp-2">{c.description}</span>
                  {c.meeting && <span className="block text-xs font-normal text-subtle">{c.meeting.minutesNumber ?? `Reunión del ${formatDate(c.meeting.date)}`}</span>}
                </span>
              ),
            },
            {
              key: "responsible",
              header: "Responsable",
              cell: (c) => (c.responsible ? `${c.responsible.firstName} ${c.responsible.lastName}` : (c.responsibleName ?? "—")),
            },
            { key: "due", header: "Fecha límite", cell: (c) => formatDate(c.dueDate) },
            { key: "progress", header: "Avance", hideOnMobile: true, cell: (c) => `${c.progress} %` },
            {
              key: "status",
              header: "Estado",
              cell: (c) => (
                <span className="flex flex-wrap gap-1">
                  <Badge tone={COMMITMENT_STATUS_TONES[c.status]}>{COMMITMENT_STATUS_LABELS[c.status]}</Badge>
                  {isCommitmentOverdue({ status: c.status, dueDate: c.dueDate ? expiryISO(c.dueDate) : null }, today) && <Badge tone="danger">Vencido</Badge>}
                </span>
              ),
            },
          ]}
        />
        <Pagination page={result.page} pageCount={result.pageCount} total={result.total} basePath="/brigade/committee/commitments" searchParams={{ q: query.q, status: query.status }} />
      </Card>
    </>
  );
}
