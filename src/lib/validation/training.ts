import { z } from "zod";
import { TrainingRecordStatus, TrainingSessionStatus } from "@/generated/prisma/enums";
import { zCheckbox, zId, zOptionalText, zRequiredText } from "@/lib/validation/form";

const zDay = z.string().regex(/^\d{4}-\d{2}-\d{2}$/, "Fecha inválida");
const zNum = (max: number) => z.coerce.number({ error: "Debe ser un número" }).min(0, "No puede ser negativo").max(max).optional();

export const sessionSchema = z.object({
  id: zId.optional(),
  name: zRequiredText("El nombre de la capacitación", 150),
  topic: zOptionalText(200),
  modality: zOptionalText(40),
  audience: zOptionalText(40),
  date: zDay,
  time: z
    .string()
    .regex(/^\d{2}:\d{2}$/, "Hora inválida")
    .optional(),
  durationHours: zNum(500),
  siteId: zId.optional(),
  place: zOptionalText(150),
  instructor: zOptionalText(120),
  institution: zOptionalText(150),
  validityMonths: z.coerce.number({ error: "Debe ser un número" }).int("Meses enteros").min(0).max(240).optional(),
  inAnnualPlan: zCheckbox,
  status: z.enum(TrainingSessionStatus).default("PROGRAMMED"),
  evaluation: zOptionalText(4000),
  notes: zOptionalText(2000),
});
export type SessionInput = z.infer<typeof sessionSchema>;

export const recordSchema = z.object({
  id: zId.optional(),
  personId: zId,
  course: zRequiredText("El curso", 150),
  topic: zOptionalText(200),
  date: zDay.optional(),
  hours: zNum(1000),
  institution: zOptionalText(150),
  expiresAt: zDay.optional(),
  status: z.enum(TrainingRecordStatus).default("APPROVED"),
  grade: zOptionalText(30),
  notes: zOptionalText(2000),
});
export type RecordInput = z.infer<typeof recordSchema>;

export const participantSchema = z.object({
  participantId: zId,
  attended: z.enum(["", "yes", "no"]).optional(),
  approved: z.enum(["", "yes", "no"]).optional(),
  grade: zOptionalText(30),
});

export const sessionsQuerySchema = z.object({
  q: z.string().trim().max(100).optional().catch(undefined),
  page: z.coerce.number().int().min(1).max(10_000).catch(1).default(1),
  year: z.coerce.number().int().min(2000).max(2100).optional().catch(undefined),
  status: z.enum(TrainingSessionStatus).optional().catch(undefined),
  audience: z.string().max(40).optional().catch(undefined),
});
export type SessionsQuery = z.infer<typeof sessionsQuerySchema>;
