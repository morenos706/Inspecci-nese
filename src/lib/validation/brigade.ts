import { z } from "zod";
import { BrigadeRole, MemberStatus } from "@/generated/prisma/enums";
import { zId, zOptionalText } from "@/lib/validation/form";

const zDay = z
  .string()
  .regex(/^\d{4}-\d{2}-\d{2}$/, "Fecha inválida")
  .optional();

/** Integrante de la brigada (un registro por persona y rol). */
export const memberSchema = z
  .object({
    id: zId.optional(),
    personId: zId,
    role: z.enum(BrigadeRole),
    status: z.enum(MemberStatus).default("ACTIVE"),
    statusDate: zDay,
    statusReason: zOptionalText(300),
    joinedAt: zDay,
    notes: zOptionalText(2000),
    brigadeType: zOptionalText(80),
    specialty: zOptionalText(120),
    trainingLevel: zOptionalText(40),
    assignedArea: zOptionalText(120),
    responsibilityZone: zOptionalText(120),
    building: zOptionalText(80),
    floor: zOptionalText(30),
    meetingPoint: zOptionalText(120),
    evacuationRoute: zOptionalText(200),
    peopleInCharge: z.coerce.number({ error: "Debe ser un número" }).int("Debe ser un número entero").min(0).max(100_000).optional(),
    substituteId: zId.optional(),
    substituteName: zOptionalText(120),
    committeeRole: zOptionalText(80),
    responsibilities: zOptionalText(2000),
  })
  .superRefine((d, ctx) => {
    if (d.role === "COMMITTEE" && !d.committeeRole) {
      ctx.addIssue({ code: "custom", path: ["committeeRole"], message: "Indica el rol dentro del comité" });
    }
    if (d.status !== "ACTIVE" && !d.statusReason) {
      ctx.addIssue({ code: "custom", path: ["statusReason"], message: "Indica el motivo del cambio de estado" });
    }
    if (d.substituteId && d.substituteId === d.id) {
      ctx.addIssue({ code: "custom", path: ["substituteId"], message: "El suplente no puede ser el mismo coordinador" });
    }
  });

export type MemberInput = z.infer<typeof memberSchema>;

export const membersQuerySchema = z.object({
  q: z.string().trim().max(100).optional().catch(undefined),
  page: z.coerce.number().int().min(1).max(10_000).catch(1).default(1),
  status: z.enum(["ACTIVE", "INACTIVE", "RETIRED", "SUSPENDED", "all"]).catch("ACTIVE").default("ACTIVE"),
  site: z.string().max(64).optional().catch(undefined),
  type: z.string().max(80).optional().catch(undefined),
  training: z.enum(["PENDING", "IN_PROGRESS", "COMPLETE", "EXPIRED"]).optional().catch(undefined),
});
export type MembersQuery = z.infer<typeof membersQuerySchema>;
