import { PageHeader } from "@/components/ui/page-header";
import { MeetingForm } from "@/components/committee/meeting-form";
import { env } from "@/lib/env";
import { expiryISO } from "@/lib/expiry";
import { todayISO } from "@/lib/utils";
import { requirePagePermission } from "@/server/auth/current-user";
import { orNotFound } from "@/server/page-helpers";
import { getMeeting } from "@/server/services/committee.service";

export const metadata = { title: "Editar reunión" };

export default async function EditMeetingPage({ params }: PageProps<"/brigade/committee/[id]/edit">) {
  await requirePagePermission("committee.manage");
  const { id } = await params;
  const m = await orNotFound(getMeeting(id));
  return (
    <>
      <PageHeader title={m.topic} back={{ href: `/brigade/committee/${id}`, label: "Reunión" }} />
      <MeetingForm meeting={{ ...m, date: expiryISO(m.date) }} today={todayISO(new Date(), env.APP_TIMEZONE)} />
    </>
  );
}
