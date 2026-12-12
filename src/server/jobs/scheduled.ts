import "server-only";
import { generateBrigadeAlerts } from "@/server/services/brigade-alerts.service";
import { generateExpiryFindings } from "@/server/services/expiry-automation.service";
import { dispatchPendingEmails } from "@/server/services/notifications.service";
import { generateReminders } from "@/server/services/reminders.service";
import { recomputeAllTraining } from "@/server/services/training.service";

/**
 * Tareas programadas del sistema. Son idempotentes: se pueden ejecutar desde
 * el programador interno, desde un cron externo o manualmente sin duplicar.
 */
export async function runScheduledJobs() {
  const started = Date.now();
  const expiry = await generateExpiryFindings();
  const reminders = await generateReminders();
  // Los certificados vencen con el paso del tiempo: se recalcula el estado de capacitación.
  const training = await recomputeAllTraining();
  // Alertas de la brigada (después de recalcular la formación, que alimenta el resumen semanal).
  const brigade = await generateBrigadeAlerts();
  const emails = await dispatchPendingEmails();
  return {
    expiry,
    reminders,
    training,
    brigade,
    emails,
    ms: Date.now() - started,
  };
}

/** Envío frecuente de correos pendientes (cada minuto en el programador interno). */
export async function runEmailDispatch() {
  return dispatchPendingEmails();
}
