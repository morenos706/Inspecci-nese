/**
 * Seguridad a nivel de fila (RLS) de PostgreSQL.
 *
 * La aplicación es la única que debe leer y escribir las tablas: toda
 * autorización por usuario (permisos, alcance por proceso, propietario) se
 * valida en el servidor (`requirePermission`, servicios). RLS es la defensa
 * en profundidad de la base de datos: cualquier otro rol de PostgreSQL (una
 * credencial filtrada de solo lectura, una herramienta de reportes, una API
 * expuesta por error) no ve ni modifica ninguna fila.
 *
 * Para cada tabla del esquema:
 *  - ENABLE + FORCE ROW LEVEL SECURITY (FORCE la aplica también al dueño de la tabla).
 *  - Política `app_access` solo para el rol con el que corre la aplicación
 *    (el mismo DATABASE_URL de migraciones, seed y servidor).
 *  - Sin políticas para nadie más → acceso denegado por defecto.
 *
 * Idempotente y en una sola transacción: solo altera lo que falta, así una
 * tabla nueva de una migración futura queda protegida en el siguiente seed
 * (que corre en cada despliegue). Los superusuarios de PostgreSQL siempre
 * omiten RLS (comportamiento de PostgreSQL).
 */
import type { PrismaClient } from "../src/generated/prisma/client";

export const APP_POLICY = "app_access";
const EXCLUDED = new Set(["_prisma_migrations"]);

type TableState = { table: string; rls: boolean; forced: boolean; policy: boolean };

export async function rlsStatus(db: PrismaClient): Promise<TableState[]> {
  const rows = await db.$queryRaw<TableState[]>`
    SELECT c.relname AS "table",
           c.relrowsecurity AS "rls",
           c.relforcerowsecurity AS "forced",
           EXISTS (
             SELECT 1 FROM pg_policy p
             WHERE p.polrelid = c.oid
               AND p.polname = ${APP_POLICY}
               AND p.polcmd = '*'
               AND p.polpermissive
               AND p.polroles = ARRAY[(SELECT oid FROM pg_roles WHERE rolname = current_user)]::oid[]
           ) AS "policy"
    FROM pg_class c
    JOIN pg_namespace n ON n.oid = c.relnamespace
    WHERE n.nspname = current_schema() AND c.relkind IN ('r', 'p')
    ORDER BY c.relname`;
  return rows.filter((r) => !EXCLUDED.has(r.table));
}

const ident = (name: string) => `"${name.replace(/"/g, '""')}"`;

export async function ensureRowLevelSecurity(db: PrismaClient) {
  const tables = await rlsStatus(db);
  const pending = tables.filter((t) => !t.rls || !t.forced || !t.policy);
  if (pending.length) {
    await db.$transaction(async (tx) => {
      for (const t of pending) {
        const name = ident(t.table);
        // Primero la política: con FORCE activo y sin política la aplicación quedaría sin acceso.
        if (!t.policy) {
          await tx.$executeRawUnsafe(`DROP POLICY IF EXISTS ${APP_POLICY} ON ${name}`);
          await tx.$executeRawUnsafe(`CREATE POLICY ${APP_POLICY} ON ${name} AS PERMISSIVE FOR ALL TO CURRENT_USER USING (true) WITH CHECK (true)`);
        }
        if (!t.rls) await tx.$executeRawUnsafe(`ALTER TABLE ${name} ENABLE ROW LEVEL SECURITY`);
        if (!t.forced) await tx.$executeRawUnsafe(`ALTER TABLE ${name} FORCE ROW LEVEL SECURITY`);
      }
    });
  }
  const after = await rlsStatus(db);
  const missing = after.filter((t) => !t.rls || !t.forced || !t.policy).map((t) => t.table);
  if (missing.length) throw new Error(`RLS incompleto en: ${missing.join(", ")}`);
  console.log(`✔ RLS activo en ${after.length} tablas (${pending.length} actualizadas); solo el rol de la aplicación tiene acceso`);
}
