import { z } from "zod";
import { XmasEquipmentCheck, XmasKind, XmasShift } from "@/generated/prisma/enums";
import { XMAS_BALLOON_STATES, XMAS_CAPTURE_STATES, XMAS_DIRECTIONS, XMAS_MAX_PHOTOS, XMAS_RAIN, XMAS_TRAJECTORIES, XMAS_WIND } from "@/lib/christmas";
import { zId } from "@/lib/validation/form";

const keys = <T extends Record<string, string>>(o: T) => Object.keys(o) as [keyof T & string, ...(keyof T & string)[]];
const name = (label: string) =>
  z
    .string({ error: `Escribe el nombre de ${label}` })
    .transform((v) => v.trim().replace(/\s+/g, " "))
    .pipe(z.string().min(3, `Escribe el nombre de ${label}`).max(120, "Máximo 120 caracteres"));
const optText = (max: number) =>
  z
    .string()
    .trim()
    .max(max, `Máximo ${max} caracteres`)
    .optional()
    .transform((v) => v || undefined);
const optEnum = <T extends Record<string, string>>(o: T) =>
  z
    .union([z.enum(keys(o)), z.literal("")])
    .optional()
    .transform((v) => v || undefined);
const localDateTime = z.string().regex(/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}$/, "Ingresa una fecha y hora válidas");
const location = {
  latitude: z.coerce.number().min(-90).max(90).optional(),
  longitude: z.coerce.number().min(-180).max(180).optional(),
  accuracy: z.coerce.number().min(0).max(1_000_000).optional(),
};
const clientId = z
  .string()
  .regex(/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i, "Identificador no válido")
  .transform((v) => v.toLowerCase())
  .optional();
const post = z
  .string({ error: "Escribe el puesto de observación" })
  .transform((v) => v.trim().replace(/\s+/g, " "))
  .pipe(z.string().min(2, "Escribe el puesto de observación").max(150, "Máximo 150 caracteres"));

/** Avistamiento o captura de globo. Las fotos llegan como data URL (JPEG/PNG/WebP, ya reducidas en el teléfono). */
export const xmasRecordSchema = z
  .object({
    kind: z.enum(XmasKind),
    siteId: z.string().min(1, "Selecciona la sede").max(64),
    occurredAt: z.union([localDateTime, z.literal("")]).optional(),
    post,
    reporterName: name("quien reporta"),
    direction: optEnum(XMAS_DIRECTIONS),
    quantity: z.coerce.number().int("Cantidad entera").min(1, "Cantidad entre 1 y 500").max(500, "Cantidad entre 1 y 500").default(1),
    balloonState: optEnum(XMAS_BALLOON_STATES),
    trajectory: optEnum(XMAS_TRAJECTORIES),
    captureState: optEnum(XMAS_CAPTURE_STATES),
    landingPlace: optText(200),
    fireStarted: z.boolean().default(false),
    actionTaken: optText(500),
    observations: optText(2000),
    photos: z
      .array(
        z
          .string()
          .max(3_000_000, "La foto es demasiado grande")
          .regex(/^data:image\/(jpeg|png|webp);base64,[A-Za-z0-9+/=]+$/, "Foto no válida"),
      )
      .max(XMAS_MAX_PHOTOS, `Máximo ${XMAS_MAX_PHOTOS} fotos`)
      .default([]),
    clientId,
    offline: z.boolean().default(false),
    ...location,
  })
  .superRefine((d, ctx) => {
    const need = (path: string, message: string) => ctx.addIssue({ code: "custom", path: [path], message });
    if (d.kind === "SIGHTING") {
      if (!d.direction) need("direction", "Selecciona la dirección");
      if (!d.balloonState) need("balloonState", "Selecciona el estado del globo");
      if (!d.trajectory) need("trajectory", "Selecciona la trayectoria");
    } else {
      if (!d.captureState) need("captureState", "Selecciona el estado del globo capturado");
      if ((d.landingPlace ?? "").length < 2) need("landingPlace", "Indica dónde cayó o se capturó el globo");
      if (d.photos.length < 1) need("photos", "La captura requiere al menos una foto");
    }
  });
export type XmasRecordInput = z.infer<typeof xmasRecordSchema>;

const stroke = (who: string) =>
  z
    .string({ error: `Falta la firma de ${who}` })
    .max(400_000, "La firma es demasiado grande")
    .regex(/^data:image\/png;base64,[A-Za-z0-9+/=]+$/, `Falta la firma de ${who}`);
const check = z.enum(XmasEquipmentCheck, { error: "Selecciona una opción" });

/** Entrega de turno con las firmas de quien entrega y quien recibe. */
export const xmasHandoverSchema = z
  .object({
    siteId: z.string().min(1, "Selecciona la sede").max(64),
    post,
    deliverName: name("quien entrega"),
    receiverName: name("quien recibe"),
    companion: optText(120),
    wind: z.enum(keys(XMAS_WIND), { error: "Selecciona una opción" }),
    rain: z.enum(keys(XMAS_RAIN), { error: "Selecciona una opción" }),
    extinguisher: check,
    radio: check,
    flashlight: check,
    notes: optText(3000),
    deliverStroke: stroke("quien entrega"),
    receiverStroke: stroke("quien recibe"),
    // Solo la coordinación: entrega atrasada de un turno de los últimos días
    shiftDate: z
      .union([z.string().regex(/^\d{4}-\d{2}-\d{2}$/, "Fecha no válida"), z.literal("")])
      .optional()
      .transform((v) => v || undefined),
    shift: z
      .union([z.enum(XmasShift), z.literal("")])
      .optional()
      .transform((v) => v || undefined),
    // Firmada sin señal: hora real de la firma en el teléfono
    signedAt: z.union([localDateTime, z.literal("")]).optional(),
    clientId,
    offline: z.boolean().default(false),
    ...location,
  })
  .superRefine((d, ctx) => {
    if (d.receiverName.toLowerCase() === d.deliverName.toLowerCase())
      ctx.addIssue({ code: "custom", path: ["receiverName"], message: "Quien recibe debe ser una persona distinta" });
    if (d.companion && d.companion.length < 3)
      ctx.addIssue({ code: "custom", path: ["companion"], message: "Escribe el nombre completo del acompañante" });
    const issue = [d.extinguisher, d.radio, d.flashlight].includes("ISSUE");
    if (issue && (d.notes ?? "").length < 5) ctx.addIssue({ code: "custom", path: ["notes"], message: "Describe la novedad de los equipos" });
  });
export type XmasHandoverInput = z.infer<typeof xmasHandoverSchema>;

export const xmasVoidSchema = z.object({
  id: zId,
  reason: z.string().trim().min(1, "El motivo es obligatorio").max(255, "Máximo 255 caracteres"),
});

const isoDate = z
  .string()
  .regex(/^\d{4}-\d{2}-\d{2}$/)
  .optional()
  .catch(undefined);
export const xmasQuerySchema = z.object({
  q: z.string().trim().max(100).optional().catch(undefined),
  page: z.coerce.number().int().min(1).max(10_000).catch(1).default(1),
  from: isoDate,
  to: isoDate,
  site: z.string().max(64).optional().catch(undefined),
  shift: z.enum(XmasShift).optional().catch(undefined),
  kind: z.enum(XmasKind).optional().catch(undefined),
  voided: z.literal("1").optional().catch(undefined),
});
export type XmasQuery = z.infer<typeof xmasQuerySchema>;
