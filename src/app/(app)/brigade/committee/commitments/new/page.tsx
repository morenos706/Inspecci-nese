import { PageHeader } from "@/components/ui/page-header";
import { CommitmentForm } from "@/components/committee/commitment-form";
import { requirePagePermission } from "@/server/auth/current-user";
import { meetingOptions } from "@/server/services/committee.service";

export const metadata = { title: "Registrar compromiso" };

export default async function NewCommitmentPage({ searchParams }: PageProps<"/brigade/committee/commitments/new">) {
  await requirePagePermission("committee.manage");
  const sp = await searchParams;
  const meetings = await meetingOptions();
  const meetingId = typeof sp.meeting === "string" && meetings.some((m) => m.id === sp.meeting) ? sp.meeting : undefined;
  const back = meetingId ? `/brigade/committee/${meetingId}` : "/brigade/committee/commitments";
  return (
    <>
      <PageHeader title="Registrar compromiso" back={{ href: back, label: meetingId ? "Reunión" : "Compromisos" }} />
      <CommitmentForm meetings={meetings} meetingId={meetingId} back={back} returnToMeeting={Boolean(meetingId)} />
    </>
  );
}
