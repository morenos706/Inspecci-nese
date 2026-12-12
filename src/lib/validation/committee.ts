import { z } from "zod";
import { CommitmentStatus } from "@/generated/prisma/enums";
import { zId, zOptionalText, zRequiredText } from "@/lib/validation/form";

const zDay = z.string().regex(/^\d{4}-\d{2}-\d{2}$/, "Fecha inválida");

export const meetingSchema = z.object({
  id: zId.optional(),
  date: zDay,
  time: z
    .string()
    .regex(/^\d{2}:\d{2}$/, "Hora inválida")
    .optional(),
  type: z.enum(["Ordinaria", "Extraordinaria"]).default("Ordinaria"),
  topic: zRequiredText("El tema", 200),
  place: zOptionalText(150),
  minutesNumber: zOptionalText(40),
  attendeesText: zOptionalText(2000),
  agenda: zOptionalText(8000),
  conclusions: zOptionalText(8000),
});
export type MeetingInput = z.infer<typeof meetingSchema>;

export const commitmentSchema = z
  .object({
    id: zId.optional(),
    description: zRequiredText("El compromiso", 2000),
    meetingId: zId.optional(),
    responsibleId: zId.optional(),
    responsibleName: zOptionalText(150),
    dueDate: zDay.optional(),
    status: z.enum(CommitmentStatus).default("PENDING"),
    progress: z.coerce.number({ error: "Debe ser un número" }).int("Número entero").min(0, "Mínimo 0").max(100, "Máximo 100").default(0),
    followUp: zOptionalText(4000),
    closedOn: zDay.optional(),
  })
  .refine((c) => c.responsibleId || c.responsibleName, { path: ["responsibleId"], message: "Indica el responsable" });
export type CommitmentInput = z.infer<typeof commitmentSchema>;

export const meetingsQuerySchema = z.object({
  q: z.string().trim().max(100).optional().catch(undefined),
  page: z.coerce.number().int().min(1).max(10_000).catch(1).default(1),
  year: z.coerce.number().int().min(2000).max(2100).optional().catch(undefined),
});
export type MeetingsQuery = z.infer<typeof meetingsQuerySchema>;

export const commitmentsQuerySchema = z.object({
  q: z.string().trim().max(100).optional().catch(undefined),
  page: z.coerce.number().int().min(1).max(10_000).catch(1).default(1),
  status: z.enum([...Object.values(CommitmentStatus), "OPEN", "OVERDUE"] as const).optional().catch(undefined),
});
export type CommitmentsQuery = z.infer<typeof commitmentsQuerySchema>;
