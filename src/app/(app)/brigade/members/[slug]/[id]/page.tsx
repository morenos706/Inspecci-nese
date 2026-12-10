import { notFound } from "next/navigation";
import { PageHeader } from "@/components/ui/page-header";
import { MemberForm } from "@/components/brigade/member-form";
import { BRIGADE_ROLE_INFO } from "@/lib/brigade";
import { expiryISO } from "@/lib/expiry";
import { requirePagePermission } from "@/server/auth/current-user";
import { orNotFound } from "@/server/page-helpers";
import { getMember, substituteOptions } from "@/server/services/brigade.service";

export const metadata = { title: "Editar integrante" };

export default async function EditMemberPage({ params }: PageProps<"/brigade/members/[slug]/[id]">) {
  await requirePagePermission("brigade.manage");
  const { slug, id } = await params;
  const member = await orNotFound(getMember(id));
  const info = BRIGADE_ROLE_INFO[member.role];
  if (info.slug !== slug) notFound();
  const subs = member.role === "EVAC_COORDINATOR" ? await substituteOptions(member.id) : [];
  const name = `${member.person.firstName} ${member.person.lastName}`;
  return (
    <>
      <PageHeader title={`${name} · ${member.code}`} back={{ href: `/brigade/people/${member.personId}`, label: "Ficha" }} />
      <MemberForm
        role={member.role}
        person={{ id: member.personId, name }}
        member={{
          ...member,
          statusDate: member.statusDate ? expiryISO(member.statusDate) : null,
          joinedAt: member.joinedAt ? expiryISO(member.joinedAt) : null,
        }}
        substitutes={subs.map((s) => ({ id: s.id, label: `${s.person.firstName} ${s.person.lastName} (${s.code})` }))}
      />
    </>
  );
}
