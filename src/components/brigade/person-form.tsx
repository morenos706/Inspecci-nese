"use client";

import { useState } from "react";
import { Button } from "@/components/ui/button";
import { Card, CardBody, CardHeader } from "@/components/ui/card";
import { Checkbox } from "@/components/ui/checkbox";
import { FormField } from "@/components/ui/form-field";
import { Input, Select, Textarea } from "@/components/ui/input";
import { FormActions } from "@/components/forms/form-actions";
import { useActionForm } from "@/hooks/use-action-form";
import { OPTIONS } from "@/lib/brigade";
import { DOCUMENT_TYPES, DOCUMENT_TYPE_LABELS } from "@/lib/validation/people";
import { savePersonAction } from "@/server/actions/people.actions";

export interface PersonFormValues {
  id: string;
  documentType: string | null;
  documentNumber: string;
  firstName: string;
  lastName: string;
  birthDate: string | null;
  corporateEmail: string | null;
  personalEmail: string | null;
  mobile: string | null;
  extension: string | null;
  company: string | null;
  siteId: string | null;
  processId: string | null;
  department: string | null;
  jobTitle: string | null;
  bossName: string | null;
  hireDate: string | null;
  contractType: string | null;
  employmentStatus: string | null;
  bloodType: string | null;
  eps: string | null;
  arl: string | null;
  emergencyContact: string | null;
  emergencyPhone: string | null;
  medicalRestrictions: string | null;
  shirtSize: string | null;
  pantsSize: string | null;
  bootSize: string | null;
  jacketSize: string | null;
  vestSize: string | null;
  helmetSize: string | null;
  gloveSize: string | null;
  userId: string | null;
  active: boolean;
  notes: string | null;
}

type Option = { id: string; name: string };

/** Lista de opciones fija que también conserva un valor antiguo fuera de la lista (datos migrados). */
export function OptionSelect({
  name,
  options,
  value,
  emptyLabel = "—",
  className,
  disabled,
  ariaLabel,
}: {
  name: string;
  options: readonly string[];
  value?: string | null;
  emptyLabel?: string;
  className?: string;
  disabled?: boolean;
  ariaLabel?: string;
}) {
  const extra = value && !options.includes(value) ? [value] : [];
  return (
    <Select name={name} defaultValue={value ?? ""} className={className} disabled={disabled} aria-label={ariaLabel}>
      <option value="">{emptyLabel}</option>
      {[...extra, ...options].map((o) => (
        <option key={o} value={o}>
          {o}
        </option>
      ))}
    </Select>
  );
}

export function PersonForm({
  person,
  sites,
  processes,
  users,
  sensitive,
}: {
  sensitive: boolean;
  person?: PersonFormValues;
  sites: Option[];
  processes: Option[];
  users: { id: string; name: string; email: string }[];
}) {
  const { onSubmit, pending, errors } = useActionForm(savePersonAction);
  const [corporateEmail, setCorporateEmail] = useState(person?.corporateEmail ?? "");
  const [userId, setUserId] = useState(person?.userId ?? "");
  // Sugerencia: si hay un usuario con el mismo correo corporativo, se ofrece enlazarlo.
  const suggested = !userId && corporateEmail ? users.find((u) => u.email === corporateEmail.trim().toLowerCase()) : undefined;

  return (
    <form onSubmit={onSubmit} className="space-y-6" noValidate>
      {person && <input type="hidden" name="id" value={person.id} />}

      <Card>
        <CardHeader title="Identificación" />
        <CardBody className="grid gap-4 sm:grid-cols-2">
          <FormField label="Nombres" errors={errors("firstName")} required>
            <Input name="firstName" defaultValue={person?.firstName} maxLength={80} autoComplete="off" />
          </FormField>
          <FormField label="Apellidos" errors={errors("lastName")} required>
            <Input name="lastName" defaultValue={person?.lastName} maxLength={80} autoComplete="off" />
          </FormField>
          <FormField label="Tipo de documento" errors={errors("documentType")}>
            <Select name="documentType" defaultValue={person?.documentType ?? "CC"}>
              <option value="">—</option>
              {DOCUMENT_TYPES.map((t) => (
                <option key={t} value={t}>
                  {DOCUMENT_TYPE_LABELS[t]}
                </option>
              ))}
            </Select>
          </FormField>
          {sensitive || !person ? (
            <FormField label="Número de documento" errors={errors("documentNumber")} hint="Único: no se puede repetir." required>
              <Input name="documentNumber" defaultValue={person?.documentNumber} maxLength={20} inputMode="numeric" autoComplete="off" />
            </FormField>
          ) : (
            <FormField label="Número de documento" hint="Dato sensible: no tienes permiso para verlo ni cambiarlo.">
              <Input value="••••••" disabled readOnly />
            </FormField>
          )}
          {(sensitive || !person) && (
            <FormField label="Fecha de nacimiento" errors={errors("birthDate")}>
              <Input name="birthDate" type="date" defaultValue={person?.birthDate ?? ""} />
            </FormField>
          )}
        </CardBody>
      </Card>

      <Card>
        <CardHeader title="Contacto" />
        <CardBody className="grid gap-4 sm:grid-cols-2">
          <FormField label="Correo corporativo" errors={errors("corporateEmail")}>
            <Input
              name="corporateEmail"
              type="email"
              inputMode="email"
              value={corporateEmail}
              onChange={(e) => setCorporateEmail(e.target.value)}
              autoComplete="off"
            />
          </FormField>
          {(sensitive || !person) && (
            <FormField label="Correo personal" errors={errors("personalEmail")}>
              <Input name="personalEmail" type="email" inputMode="email" defaultValue={person?.personalEmail ?? ""} autoComplete="off" />
            </FormField>
          )}
          <FormField label="Celular" errors={errors("mobile")}>
            <Input name="mobile" type="tel" inputMode="tel" defaultValue={person?.mobile ?? ""} maxLength={30} />
          </FormField>
          <FormField label="Extensión" errors={errors("extension")}>
            <Input name="extension" defaultValue={person?.extension ?? ""} maxLength={10} inputMode="numeric" />
          </FormField>
        </CardBody>
      </Card>

      <Card>
        <CardHeader title="Información laboral" />
        <CardBody className="grid gap-4 sm:grid-cols-2">
          <FormField label="Sede" errors={errors("siteId")}>
            <Select name="siteId" defaultValue={person?.siteId ?? ""}>
              <option value="">—</option>
              {sites.map((s) => (
                <option key={s.id} value={s.id}>
                  {s.name}
                </option>
              ))}
            </Select>
          </FormField>
          <FormField label="Área / proceso" errors={errors("processId")}>
            <Select name="processId" defaultValue={person?.processId ?? ""}>
              <option value="">—</option>
              {processes.map((p) => (
                <option key={p.id} value={p.id}>
                  {p.name}
                </option>
              ))}
            </Select>
          </FormField>
          <FormField label="Cargo" errors={errors("jobTitle")}>
            <Input name="jobTitle" defaultValue={person?.jobTitle ?? ""} maxLength={120} />
          </FormField>
          <FormField label="Departamento" errors={errors("department")}>
            <Input name="department" defaultValue={person?.department ?? ""} maxLength={120} />
          </FormField>
          <FormField label="Empresa" errors={errors("company")} hint="Para contratistas o empresas del grupo.">
            <Input name="company" defaultValue={person?.company ?? ""} maxLength={120} />
          </FormField>
          <FormField label="Jefe inmediato" errors={errors("bossName")}>
            <Input name="bossName" defaultValue={person?.bossName ?? ""} maxLength={120} />
          </FormField>
          <FormField label="Fecha de ingreso" errors={errors("hireDate")}>
            <Input name="hireDate" type="date" defaultValue={person?.hireDate ?? ""} />
          </FormField>
          <FormField label="Tipo de contrato" errors={errors("contractType")}>
            <OptionSelect name="contractType" options={OPTIONS.contractType} value={person?.contractType} />
          </FormField>
          <FormField label="Estado laboral" errors={errors("employmentStatus")}>
            <OptionSelect name="employmentStatus" options={OPTIONS.employmentStatus} value={person?.employmentStatus ?? "Activo"} />
          </FormField>
        </CardBody>
      </Card>

      <Card>
        <CardHeader title="Salud y contacto de emergencia" description="Para atender a la persona en una emergencia." />
        <CardBody className="grid gap-4 sm:grid-cols-2">
          <FormField label="EPS" errors={errors("eps")}>
            <Input name="eps" defaultValue={person?.eps ?? ""} maxLength={80} />
          </FormField>
          <FormField label="ARL" errors={errors("arl")}>
            <Input name="arl" defaultValue={person?.arl ?? ""} maxLength={80} />
          </FormField>
          {sensitive || !person ? (
            <>
              <FormField label="Grupo sanguíneo (RH)" errors={errors("bloodType")}>
                <OptionSelect name="bloodType" options={OPTIONS.bloodType} value={person?.bloodType} />
              </FormField>
              <FormField label="Contacto de emergencia" errors={errors("emergencyContact")}>
                <Input name="emergencyContact" defaultValue={person?.emergencyContact ?? ""} maxLength={120} placeholder="Nombre y parentesco" />
              </FormField>
              <FormField label="Teléfono de emergencia" errors={errors("emergencyPhone")}>
                <Input name="emergencyPhone" type="tel" inputMode="tel" defaultValue={person?.emergencyPhone ?? ""} maxLength={30} />
              </FormField>
              <FormField label="Restricciones / recomendaciones médicas" errors={errors("medicalRestrictions")} className="sm:col-span-2">
                <Textarea name="medicalRestrictions" defaultValue={person?.medicalRestrictions ?? ""} maxLength={1000} />
              </FormField>
            </>
          ) : (
            <p className="text-sm text-subtle sm:col-span-2">
              Grupo sanguíneo, contacto de emergencia y restricciones médicas son datos sensibles: no tienes permiso para verlos.
            </p>
          )}
        </CardBody>
      </Card>

      <Card>
        <CardHeader title="Tallas de dotación" />
        <CardBody className="grid grid-cols-2 gap-4 sm:grid-cols-4">
          <FormField label="Camiseta" errors={errors("shirtSize")}>
            <OptionSelect name="shirtSize" options={OPTIONS.shirtSize} value={person?.shirtSize} />
          </FormField>
          <FormField label="Pantalón" errors={errors("pantsSize")}>
            <OptionSelect name="pantsSize" options={OPTIONS.pantsSize} value={person?.pantsSize} />
          </FormField>
          <FormField label="Botas" errors={errors("bootSize")}>
            <OptionSelect name="bootSize" options={OPTIONS.bootSize} value={person?.bootSize} />
          </FormField>
          <FormField label="Chaqueta" errors={errors("jacketSize")}>
            <OptionSelect name="jacketSize" options={OPTIONS.shirtSize} value={person?.jacketSize} />
          </FormField>
          <FormField label="Chaleco" errors={errors("vestSize")}>
            <OptionSelect name="vestSize" options={OPTIONS.shirtSize} value={person?.vestSize} />
          </FormField>
          <FormField label="Casco" errors={errors("helmetSize")}>
            <OptionSelect name="helmetSize" options={OPTIONS.helmetSize} value={person?.helmetSize} />
          </FormField>
          <FormField label="Guantes" errors={errors("gloveSize")}>
            <OptionSelect name="gloveSize" options={OPTIONS.gloveSize} value={person?.gloveSize} />
          </FormField>
        </CardBody>
      </Card>

      <Card>
        <CardHeader
          title="Acceso al sistema"
          description="Enlaza la persona con su usuario para que vea sus inspecciones, formación y novedades. Una persona sin usuario puede registrarse igual (por ejemplo, brigadistas que no ingresan)."
        />
        <CardBody className="space-y-3">
          <FormField label="Usuario" errors={errors("userId")}>
            <Select name="userId" value={userId} onChange={(e) => setUserId(e.target.value)}>
              <option value="">Sin usuario</option>
              {users.map((u) => (
                <option key={u.id} value={u.id}>
                  {u.name} — {u.email}
                </option>
              ))}
            </Select>
          </FormField>
          {suggested && (
            <p className="text-sm text-muted">
              Hay un usuario con ese correo: <strong>{suggested.name}</strong>.{" "}
              <button type="button" className="font-medium text-primary underline" onClick={() => setUserId(suggested.id)}>
                Enlazarlo
              </button>
            </p>
          )}
        </CardBody>
      </Card>

      <Card>
        <CardBody className="space-y-4">
          <FormField label="Observaciones" errors={errors("notes")}>
            <Textarea name="notes" defaultValue={person?.notes ?? ""} maxLength={2000} />
          </FormField>
          <Checkbox
            name="active"
            defaultChecked={person?.active ?? true}
            label="Persona activa"
            description="Las personas inactivas (retiradas) conservan su historial pero no se ofrecen en las listas."
          />
        </CardBody>
      </Card>

      <FormActions cancelHref={person ? `/brigade/people/${person.id}` : "/brigade/people"}>
        <Button type="submit" loading={pending} className="w-full sm:w-auto">
          {person ? "Guardar cambios" : "Registrar persona"}
        </Button>
      </FormActions>
    </form>
  );
}
