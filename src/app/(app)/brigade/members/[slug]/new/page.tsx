import { notFound } from "next/navigation";
import { PageHeader } from "@/components/ui/page-header";
import { MemberForm } from "@/components/brigade/member-form";
import { BRIGADE_ROLES, BRIGADE_ROLE_INFO } from "@/lib/brigade";
import { requirePagePermission } from "@/server/auth/current-user";
import { db } from "@/server/db";
import { substituteOptions } from "@/server/services/brigade.service";

export const metadata = { title: "Vincular a la brigada" };

export default async function NewMemberPage({ params, searchParams }: PageProps<"/brigade/members/[slug]/new">) {
  await requirePagePermission("brigade.manage");
  const { slug } = await params;
  const role = BRIGADE_ROLES.find((r) => BRIGADE_ROLE_INFO[r].slug === slug);
  if (!role) notFound();
  const personId = (await searchParams).person;
  const person =
    typeof personId === "string"
      ? await db.person.findFirst({ where: { id: personId, deletedAt: null }, select: { id: true, firstName: true, lastName: true } })
      : null;
  const subs = role === "EVAC_COORDINATOR" ? await substituteOptions() : [];
  const info = BRIGADE_ROLE_INFO[role];
  return (
    <>
      <PageHeader
        title={`Nuevo: ${info.label.toLowerCase()}`}
        back={person ? { href: `/brigade/people/${person.id}`, label: "Ficha" } : { href: `/brigade/members/${slug}`, label: info.plural }}
      />
      <MemberForm
        role={role}
        person={person ? { id: person.id, name: `${person.firstName} ${person.lastName}` } : undefined}
        substitutes={subs.map((s) => ({ id: s.id, label: `${s.person.firstName} ${s.person.lastName} (${s.code})` }))}
      />
    </>
  );
}
