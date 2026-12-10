import { z } from "zod";
import { zCheckbox, zId, zOptionalText, zRequiredText } from "@/lib/validation/form";

export const DOCUMENT_TYPES = ["CC", "CE", "TI", "PA", "PPT"] as const;
export const DOCUMENT_TYPE_LABELS: Record<(typeof DOCUMENT_TYPES)[number], string> = {
  CC: "Cédula de ciudadanía",
  CE: "Cédula de extranjería",
  TI: "Tarjeta de identidad",
  PA: "Pasaporte",
  PPT: "Permiso de protección temporal",
};

const zDay = z
  .string()
  .regex(/^\d{4}-\d{2}-\d{2}$/, "Fecha inválida")
  .optional();

const zOptionalEmail = z
  .string()
  .trim()
  .toLowerCase()
  .pipe(z.email("Correo electrónico inválido").max(254))
  .optional();

const zPhone = z
  .string()
  .trim()
  .max(30)
  .regex(/^[0-9+()\s-]*$/, "Teléfono inválido")
  .optional();

/** Ficha de persona (módulo Brigada). El documento es la llave natural: único en la organización. */
export const personSchema = z.object({
  id: zId.optional(),
  documentType: z.enum(DOCUMENT_TYPES).optional(),
  documentNumber: zRequiredText("El número de documento", 20)
    .transform((v) => v.replace(/[.\s]/g, "").toUpperCase())
    .pipe(z.string().regex(/^[A-Z0-9-]{3,20}$/, "Documento inválido: solo letras y números")),
  firstName: zRequiredText("Los nombres", 80),
  lastName: zRequiredText("Los apellidos", 80),
  birthDate: zDay,
  corporateEmail: zOptionalEmail,
  personalEmail: zOptionalEmail,
  mobile: zPhone,
  extension: zOptionalText(10),
  company: zOptionalText(120),
  siteId: zId.optional(),
  processId: zId.optional(),
  department: zOptionalText(120),
  jobTitle: zOptionalText(120),
  bossName: zOptionalText(120),
  hireDate: zDay,
  contractType: zOptionalText(60),
  employmentStatus: zOptionalText(30),
  userId: zId.optional(),
  active: zCheckbox,
  notes: zOptionalText(2000),
  // Hoja de vida: salud y contacto de emergencia
  bloodType: zOptionalText(5),
  eps: zOptionalText(80),
  arl: zOptionalText(80),
  emergencyContact: zOptionalText(120),
  emergencyPhone: zPhone,
  medicalRestrictions: zOptionalText(1000),
  // Tallas de dotación
  shirtSize: zOptionalText(10),
  pantsSize: zOptionalText(10),
  bootSize: zOptionalText(10),
  jacketSize: zOptionalText(10),
  vestSize: zOptionalText(10),
  helmetSize: zOptionalText(10),
  gloveSize: zOptionalText(10),
});

/**
 * Datos sensibles: solo los ve (y los edita) quien tiene people.read.sensitive.
 * Para los demás se muestran enmascarados y se conservan al guardar.
 */
export const SENSITIVE_PERSON_FIELDS = [
  "documentNumber",
  "birthDate",
  "personalEmail",
  "bloodType",
  "emergencyContact",
  "emergencyPhone",
  "medicalRestrictions",
] as const;

export type PersonInput = z.infer<typeof personSchema>;

export const peopleQuerySchema = z.object({
  q: z.string().trim().max(100).optional().catch(undefined),
  page: z.coerce.number().int().min(1).max(10_000).catch(1).default(1),
  site: z.string().max(64).optional().catch(undefined),
  process: z.string().max(64).optional().catch(undefined),
  status: z.enum(["active", "inactive", "all"]).catch("active").default("active"),
  account: z.enum(["with", "without"]).optional().catch(undefined),
});

export type PeopleQuery = z.infer<typeof peopleQuerySchema>;

/** Nombre para mostrar: "Nombres Apellidos". */
export const fullName = (p: { firstName: string; lastName: string }) => `${p.firstName} ${p.lastName}`.trim();
