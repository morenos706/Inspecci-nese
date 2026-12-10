import Link from "next/link";
import { Pencil } from "lucide-react";
import { ActiveBadge, Badge } from "@/components/ui/badge";
import { ButtonLink } from "@/components/ui/button";
import { Card, CardBody, CardHeader } from "@/components/ui/card";
import { PageHeader } from "@/components/ui/page-header";
import { formatDate, formatDateTime } from "@/lib/utils";
import { DOCUMENT_TYPE_LABELS, fullName } from "@/lib/validation/people";
import { requirePagePermission } from "@/server/auth/current-user";
import { orNotFound } from "@/server/page-helpers";
import { canSeeSensitive, getPerson, maskDocument } from "@/server/services/people.service";

export const metadata = { title: "Persona" };

function Field({ label, value }: { label: string; value: React.ReactNode }) {
  return (
    <div>
      <dt className="text-xs text-subtle">{label}</dt>
      <dd className="font-medium">{value || "—"}</dd>
    </div>
  );
}

export default async function PersonPage({ params }: PageProps<"/brigade/people/[id]">) {
  const user = await requirePagePermission("people.read", "people.manage");
  const { id } = await params;
  const p = await orNotFound(getPerson(id));
  const sensitive = canSeeSensitive(user);
  const hidden = <span className="text-subtle">Restringido</span>;
  const docType = p.documentType ? (DOCUMENT_TYPE_LABELS[p.documentType as keyof typeof DOCUMENT_TYPE_LABELS] ?? p.documentType) : null;

  return (
    <>
      <PageHeader
        title={fullName(p)}
        description={[p.jobTitle, p.process?.name, p.site?.name].filter(Boolean).join(" · ") || undefined}
        back={{ href: "/brigade/people", label: "Personas" }}
        actions={
          user.permissions.has("people.manage") && (
            <ButtonLink href={`/brigade/people/${p.id}/edit`} variant="outline">
              <Pencil className="h-4 w-4" aria-hidden /> Editar
            </ButtonLink>
          )
        }
      />
      <div className="grid gap-6 lg:grid-cols-3">
        <Card className="lg:col-span-2">
          <CardHeader title="Datos" />
          <CardBody>
            <dl className="grid gap-4 text-sm sm:grid-cols-2">
              <Field label="Documento" value={`${docType ? `${docType} ` : ""}${sensitive ? p.documentNumber : maskDocument(p.documentNumber)}`} />
              <Field label="Fecha de nacimiento" value={sensitive ? formatDate(p.birthDate) : hidden} />
              <Field label="Correo corporativo" value={p.corporateEmail} />
              <Field label="Correo personal" value={sensitive ? p.personalEmail : hidden} />
              <Field label="Celular" value={p.mobile} />
              <Field label="Extensión" value={p.extension} />
              <Field label="Sede" value={p.site?.name} />
              <Field label="Área / proceso" value={p.process?.name} />
              <Field label="Cargo" value={p.jobTitle} />
              <Field label="Departamento" value={p.department} />
              <Field label="Empresa" value={p.company} />
              <Field label="Jefe inmediato" value={p.bossName} />
              <Field label="Fecha de ingreso" value={formatDate(p.hireDate)} />
              <Field label="Tipo de contrato" value={p.contractType} />
            </dl>
            {p.notes && <p className="mt-4 whitespace-pre-line border-t border-border pt-4 text-sm text-muted">{p.notes}</p>}
          </CardBody>
        </Card>
        <div className="space-y-6">
          <Card>
            <CardHeader title="Estado y acceso" />
            <CardBody className="space-y-3 text-sm">
              <ActiveBadge active={p.active} />
              {p.user ? (
                <p>
                  Usuario:{" "}
                  {user.permissions.has("users.manage") ? (
                    <Link href={`/admin/users/${p.user.id}`} className="font-medium text-primary hover:underline">
                      {p.user.email}
                    </Link>
                  ) : (
                    <span className="font-medium">{p.user.email}</span>
                  )}{" "}
                  {!p.user.active && <Badge>inactivo</Badge>}
                </p>
              ) : (
                <p className="text-muted">Sin usuario: no ingresa al sistema.</p>
              )}
              <p className="text-xs text-subtle">
                Registrada {formatDateTime(p.createdAt)}
                {p.createdBy ? ` por ${p.createdBy.name}` : ""} · Actualizada {formatDateTime(p.updatedAt)}
              </p>
            </CardBody>
          </Card>
          <Card>
            <CardHeader title="Brigada" description="Roles en la brigada, formación, dotación y simulacros." />
            <CardBody className="text-sm text-muted">Disponible en la siguiente etapa de la integración (módulo Brigada).</CardBody>
          </Card>
        </div>
      </div>
    </>
  );
}
