import { z } from "zod";
import { DrillStatus } from "@/generated/prisma/enums";
import { zCheckbox, zId, zOptionalText, zRequiredText } from "@/lib/validation/form";

const zDay = z.string().regex(/^\d{4}-\d{2}-\d{2}$/, "Fecha inválida");
const zNum = (max: number) => z.coerce.number({ error: "Debe ser un número" }).min(0, "No puede ser negativo").max(max).optional();

export const drillSchema = z.object({
  id: zId.optional(),
  name: zRequiredText("El nombre de la actividad", 150),
  activityType: zRequiredText("El tipo de actividad", 60),
  threat: zOptionalText(60),
  date: zDay,
  time: z
    .string()
    .regex(/^\d{2}:\d{2}$/, "Hora inválida")
    .optional(),
  siteId: zId.optional(),
  scope: zOptionalText(300),
  objective: zOptionalText(2000),
  responsibles: zOptionalText(300),
  inAnnualPlan: zCheckbox,
  status: z.enum(DrillStatus).default("PROGRAMMED"),
  evacuatedCount: z.coerce.number({ error: "Debe ser un número" }).int("Número entero").min(0).max(1_000_000).optional(),
  responseMinutes: zNum(10_000),
  evacuationMinutes: zNum(10_000),
  results: zOptionalText(4000),
  findings: zOptionalText(4000),
  improvements: zOptionalText(4000),
  finalReport: zOptionalText(8000),
});
export type DrillInput = z.infer<typeof drillSchema>;

export const drillParticipantSchema = z.object({
  participantId: zId,
  role: zOptionalText(60),
  attended: z.enum(["", "yes", "no"]).optional(),
  performance: zOptionalText(60),
  notes: zOptionalText(500),
});

export const drillsQuerySchema = z.object({
  q: z.string().trim().max(100).optional().catch(undefined),
  page: z.coerce.number().int().min(1).max(10_000).catch(1).default(1),
  year: z.coerce.number().int().min(2000).max(2100).optional().catch(undefined),
  status: z.enum(DrillStatus).optional().catch(undefined),
  activityType: z.string().max(60).optional().catch(undefined),
  siteId: z.string().max(64).optional().catch(undefined),
});
export type DrillsQuery = z.infer<typeof drillsQuerySchema>;
