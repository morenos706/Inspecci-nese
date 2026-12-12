/**
 * Simulacros y actividades de emergencia: etiquetas y opciones (mismas de SIGBE
 * para que los datos migrados coincidan).
 */
import type { DrillStatus } from "@/generated/prisma/enums";
import type { BadgeTone } from "@/components/ui/badge";

export const DRILL_STATUS_LABELS: Record<DrillStatus, string> = {
  PROGRAMMED: "Programado",
  DONE: "Realizado",
  CANCELLED: "Cancelado",
  RESCHEDULED: "Reprogramado",
};
export const DRILL_STATUS_TONES: Record<DrillStatus, BadgeTone> = {
  PROGRAMMED: "info",
  DONE: "success",
  CANCELLED: "neutral",
  RESCHEDULED: "warning",
};

export const DRILL_OPTIONS = {
  activityType: ["Simulacro", "Simulación de escritorio", "Entrenamiento", "Práctica de campo", "Actividad de emergencia", "Otra"],
  threat: [
    "Sismo",
    "Incendio",
    "Inundación",
    "Explosión",
    "Fuga de gas",
    "Derrame químico",
    "Amenaza de bomba",
    "Atención de lesionado",
    "Evacuación general",
    "Multiamenaza",
    "Otra",
  ],
  role: ["Líder del simulacro", "Evacuación", "Primeros auxilios", "Control de incendios", "Comunicaciones", "Observador / evaluador", "Participante"],
  performance: ["Excelente", "Bueno", "Aceptable", "Por mejorar"],
} as const;

/** Porcentaje entero o null si no hay base. */
export function percent(part: number, total: number): number | null {
  return total > 0 ? Math.round((part / total) * 100) : null;
}

/** Promedio de los valores presentes (null si no hay ninguno), con un decimal. */
export function average(values: (number | null | undefined)[]): number | null {
  const v = values.filter((x): x is number => typeof x === "number" && Number.isFinite(x));
  return v.length ? Math.round((v.reduce((a, b) => a + b, 0) / v.length) * 10) / 10 : null;
}
