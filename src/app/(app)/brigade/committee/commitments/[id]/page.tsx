import Link from "next/link";
import { Trash2 } from "lucide-react";
import { Badge } from "@/components/ui/badge";
import { Card, CardBody, CardHeader } from "@/components/ui/card";
import { ConfirmButton } from "@/components/ui/confirm-button";
import { PageHeader } from "@/components/ui/page-header";
import { CommitmentForm } from "@/components/committee/commitment-form";
import { COMMITMENT_STATUS_LABELS, COMMITMENT_STATUS_TONES, isCommitmentOverdue } from "@/lib/committee";
import { env } from "@/lib/env";
import { expiryISO } from "@/lib/expiry";
import { formatDate, formatNumber, todayISO } from "@/lib/utils";
import { requirePagePermission } from "@/server/auth/current-user";
import { deleteCommitmentAction } from "@/server/actions/committee.actions";
import { orNotFound } from "@/server/page-helpers";
import { getCommitment, meetingOptions } from "@/server/services/committee.service";

export const metadata = { title: "Compromiso" };

export default async function CommitmentPage({ params }: PageProps<"/brigade/committee/commitments/[id]">) {
  const user = await requirePagePermission("committee.read", "committee.manage");
  const { id } = await params;
  const c = await orNotFound(getCommitment(id));
  const canManage = user.permissions.has("committee.manage");
  const dueISO = c.dueDate ? expiryISO(c.dueDate) : null;
  const overdue = isCommitmentOverdue({ status: c.status, dueDate: dueISO }, todayISO(new Date(), env.APP_TIMEZONE));
  const responsible = c.responsible ? `${c.responsible.firstName} ${c.responsible.lastName}` : c.responsibleName;
  const header = (
    <PageHeader
      title={`Compromiso ${formatNumber(c.number, 4)}`}
      description={c.meeting ? `${c.meeting.minutesNumber ?? "Reunión"} · ${c.meeting.topic}` : "Sin reunión de origen"}
      back={{ href: "/brigade/committee/commitments", label: "Compromisos" }}
      actions={
        canManage && (
          <ConfirmButton
            action={deleteCommitmentAction.bind(null, c.id)}
            title="Eliminar compromiso"
            description="El compromiso se eliminará definitivamente."
            confirmLabel="Eliminar"
            variant="ghost"
            ariaLabel="Eliminar compromiso"
          >
            <Trash2 className="h-4 w-4" aria-hidden /> Eliminar
          </ConfirmButton>
        )
      }
    />
  );

  if (!canManage) {
    return (
      <>
        {header}
        <Card>
          <CardHeader title="Compromiso" />
          <CardBody className="space-y-2 text-sm">
            <p className="whitespace-pre-line text-base">{c.description}</p>
            <p className="flex gap-1">
              <Badge tone={COMMITMENT_STATUS_TONES[c.status]}>{COMMITMENT_STATUS_LABELS[c.status]}</Badge>
              {overdue && <Badge tone="danger">Vencido</Badge>}
            </p>
            <p>
              Responsable:{" "}
              {c.responsible ? (
                <Link href={`/brigade/people/${c.responsible.id}`} className="hover:underline">
                  {responsible}
                </Link>
              ) : (
                (responsible ?? "—")
              )}
            </p>
            <p>Fecha límite: {formatDate(c.dueDate)}</p>
            <p>Avance: {c.progress} %</p>
            {c.closedOn && <p>Cerrado el {formatDate(c.closedOn)}</p>}
            {c.followUp && <p className="whitespace-pre-line border-t border-border pt-2">{c.followUp}</p>}
          </CardBody>
        </Card>
      </>
    );
  }

  const meetings = await meetingOptions();
  return (
    <>
      {header}
      <CommitmentForm
        commitment={{
          id: c.id,
          description: c.description,
          meetingId: c.meetingId,
          responsible: c.responsible ? { id: c.responsible.id, name: responsible ?? "" } : null,
          responsibleName: c.responsibleName,
          dueDate: dueISO,
          status: c.status,
          progress: c.progress,
          followUp: c.followUp,
          closedOn: c.closedOn ? expiryISO(c.closedOn) : null,
        }}
        meetings={meetings}
        back="/brigade/committee/commitments"
      />
    </>
  );
}
