import { z } from "zod";
import { IncidentSignatureType, IncidentStatus, LocationStatus, Priority } from "@/generated/prisma/enums";
import { zId, zOptionalText, zRequiredText } from "@/lib/validation/form";

/** Novedad: mismas validaciones que la Bitácora. */
export const incidentSchema = z
  .object({
    id: zId.optional(),
    occurredAt: z.string().regex(/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}$/, "Ingresa una fecha y hora válidas"),
    siteId: zId.optional(),
    processId: zId,
    categoryId: zId,
    description: z
      .string()
      .trim()
      .min(10, "La descripción debe tener al menos 10 caracteres")
      .max(5000, "La descripción no puede superar 5000 caracteres"),
    priority: z.enum(Priority).default("MEDIUM"),
    responsibleId: zId,
    status: z.enum(IncidentStatus).default("PENDING"),
    actionsTaken: zOptionalText(5000),
    observations: zOptionalText(5000),
    // Registro sin conexión: UUID del teléfono (idempotencia) y marca de envío diferido.
    clientId: z.string().uuid().optional(),
    offline: z.preprocess((v) => v === true || v === "true", z.boolean()).default(false),
  })
  .superRefine((d, ctx) => {
    if (d.status === "SOLVED" && (d.actionsTaken ?? "").length < 5) {
      ctx.addIssue({ code: "custom", path: ["actionsTaken"], message: "Describe las acciones realizadas para marcarla como solucionada" });
    }
  });
export type IncidentInput = z.infer<typeof incidentSchema>;

export const voidSchema = z.object({
  id: zId,
  reason: zRequiredText("El motivo de la anulación", 255),
});

export const signatureSchema = z.object({
  incidentId: zId,
  type: z.enum(IncidentSignatureType),
  stroke: z
    .string()
    .max(400_000, "La firma es demasiado grande")
    .regex(/^data:image\/png;base64,[A-Za-z0-9+/=]+$/, "Dibuja la firma en el recuadro"),
  locationStatus: z.enum(LocationStatus).default("UNAVAILABLE"),
  latitude: z.coerce.number().min(-90).max(90).optional(),
  longitude: z.coerce.number().min(-180).max(180).optional(),
  accuracy: z.coerce.number().min(0).max(1_000_000).optional(),
});
export type SignatureInput = z.infer<typeof signatureSchema>;

export const categorySchema = z.object({
  id: zId.optional(),
  name: zRequiredText("El nombre", 100),
  description: zOptionalText(255),
  active: z
    .union([z.literal("on"), z.literal("true"), z.literal("false"), z.boolean()])
    .optional()
    .transform((v) => v === true || v === "on" || v === "true"),
});
export type CategoryInput = z.infer<typeof categorySchema>;

export const incidentsQuerySchema = z.object({
  q: z.string().trim().max(100).optional().catch(undefined),
  page: z.coerce.number().int().min(1).max(10_000).catch(1).default(1),
  status: z.enum(["PENDING", "IN_PROGRESS", "SOLVED", "OPEN", "VOIDED"]).optional().catch(undefined),
  priority: z.enum(Priority).optional().catch(undefined),
  category: z.string().max(64).optional().catch(undefined),
  process: z.string().max(64).optional().catch(undefined),
  site: z.string().max(64).optional().catch(undefined),
  mine: z.literal("1").optional().catch(undefined),
  from: z.string().regex(/^\d{4}-\d{2}-\d{2}$/).optional().catch(undefined),
  to: z.string().regex(/^\d{4}-\d{2}-\d{2}$/).optional().catch(undefined),
});
export type IncidentsQuery = z.infer<typeof incidentsQuerySchema>;
