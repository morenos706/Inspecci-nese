import { notFound } from "next/navigation";
import { Trash2 } from "lucide-react";
import { ConfirmButton } from "@/components/ui/confirm-button";
import { PageHeader } from "@/components/ui/page-header";
import { RecordForm } from "@/components/training/record-form";
import { expiryISO } from "@/lib/expiry";
import { requirePagePermission } from "@/server/auth/current-user";
import { deleteRecordAction } from "@/server/actions/training.actions";
import { db } from "@/server/db";

export const metadata = { title: "Editar formación" };

export default async function EditRecordPage({ params }: PageProps<"/brigade/people/[id]/training/[recordId]">) {
  await requirePagePermission("training.manage");
  const { id, recordId } = await params;
  const record = await db.trainingRecord.findFirst({ where: { id: recordId, personId: id } });
  if (!record || record.sessionId) notFound();
  return (
    <>
      <PageHeader
        title={record.course}
        back={{ href: `/brigade/people/${id}`, label: "Ficha" }}
        actions={
          <ConfirmButton action={deleteRecordAction.bind(null, record.id)} title="Eliminar registro de formación" description="Se recalculará el estado de capacitación." confirmLabel="Eliminar">
            <Trash2 className="h-4 w-4" aria-hidden /> Eliminar
          </ConfirmButton>
        }
      />
      <RecordForm
        personId={id}
        record={{ ...record, date: record.date ? expiryISO(record.date) : null, expiresAt: record.expiresAt ? expiryISO(record.expiresAt) : null }}
      />
    </>
  );
}
