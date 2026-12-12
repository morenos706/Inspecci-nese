import { PageHeader } from "@/components/ui/page-header";
import { MeetingForm } from "@/components/committee/meeting-form";
import { env } from "@/lib/env";
import { todayISO } from "@/lib/utils";
import { requirePagePermission } from "@/server/auth/current-user";
import { suggestMinutesNumber } from "@/server/services/committee.service";

export const metadata = { title: "Registrar reunión" };

export default async function NewMeetingPage() {
  await requirePagePermission("committee.manage");
  const today = todayISO(new Date(), env.APP_TIMEZONE);
  const suggested = await suggestMinutesNumber(today);
  return (
    <>
      <PageHeader title="Registrar reunión del comité" back={{ href: "/brigade/committee", label: "Comité" }} />
      <MeetingForm suggestedNumber={suggested} today={today} />
    </>
  );
}
