import { PageHeader } from "@/components/ui/page-header";
import { SessionForm } from "@/components/training/session-form";
import { expiryISO } from "@/lib/expiry";
import { requirePagePermission } from "@/server/auth/current-user";
import { orNotFound } from "@/server/page-helpers";
import { listSiteOptions } from "@/server/services/sites.service";
import { getSession } from "@/server/services/training.service";

export const metadata = { title: "Editar capacitación" };

export default async function EditSessionPage({ params }: PageProps<"/brigade/training/[id]/edit">) {
  await requirePagePermission("training.manage");
  const { id } = await params;
  const [session, sites] = await Promise.all([orNotFound(getSession(id)), listSiteOptions()]);
  return (
    <>
      <PageHeader title={session.name} back={{ href: `/brigade/training/${id}`, label: "Capacitación" }} />
      <SessionForm session={{ ...session, date: expiryISO(session.date) }} sites={sites} />
    </>
  );
}
