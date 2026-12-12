# Seguridad

Controles del sistema y reglas para mantener protegidas las claves.

## Claves y secretos

| Secreto | Dónde vive | Nunca |
|---|---|---|
| `DATABASE_URL` (usuario y clave de la base de datos) | Vercel → *Settings → Environment Variables* (cifrada) o `deploy/.env.production` en el servidor (permisos `600`) | En el repositorio, en el navegador, en correos o chats |
| `AUTH_SECRET`, `SIGNATURE_SECRET`, `CRON_SECRET` | Igual que arriba | Reutilizarlos entre ambientes |
| `SMTP_PASSWORD`, `BLOB_READ_WRITE_TOKEN`, `S3_*` | Igual que arriba | — |

- `.gitignore` excluye todos los `.env*` salvo las plantillas de ejemplo, y
  `.dockerignore` impide que entren a la imagen de Docker.
- Solo las variables `NEXT_PUBLIC_*` llegan al navegador; la única es la zona
  horaria. Las claves solo se leen en el servidor (`src/lib/env.ts` lleva
  `server-only`).
- En producción la app no arranca con el `AUTH_SECRET` de ejemplo.
- Los registros y los mensajes de error no muestran claves ni detalles de la
  base de datos: el usuario ve «Ocurrió un error inesperado» y el detalle
  queda solo en el registro del servidor.
- Revisión de diciembre de 2026: el historial de git de este repositorio no
  contiene claves reales.

**Si una clave se filtra**: cámbiela de inmediato en el proveedor (la clave de
la base de datos en Prisma Postgres o en PostgreSQL), actualícela en Vercel o
en `deploy/.env.production` y vuelva a desplegar. Cambiar `AUTH_SECRET` cierra
todas las sesiones. **No cambie `SIGNATURE_SECRET`** sin respaldo: las firmas
existentes aparecerían como alteradas.

## Base de datos: seguridad a nivel de fila (RLS)

Todas las tablas tienen **RLS activo y forzado** (`prisma/rls.ts`, se aplica
en cada despliegue con el seed):

- Solo el rol de PostgreSQL con el que corre la aplicación tiene una política
  de acceso (`app_access`).
- Cualquier otro rol —una credencial de solo lectura filtrada, una herramienta
  de reportes, una API expuesta por error— **no ve ni modifica ninguna fila**,
  aunque tenga permisos `GRANT` sobre las tablas.
- Las tablas nuevas de migraciones futuras quedan protegidas en el siguiente
  despliegue. El seed falla si alguna tabla queda sin RLS.
- Los superusuarios de PostgreSQL siempre omiten RLS (así funciona
  PostgreSQL). En el servidor propio con Docker la base de datos no se publica
  fuera de Docker.

La autorización por usuario (qué puede ver cada rol, alcance por proceso,
responsable) la valida el servidor en cada página y acción
(`requirePagePermission`, `requirePermission`, servicios). Ocultar un botón
nunca es el control.

Comprobar el estado:

```sql
SELECT relname, relrowsecurity, relforcerowsecurity
FROM pg_class c JOIN pg_namespace n ON n.oid = c.relnamespace
WHERE n.nspname = 'public' AND relkind = 'r' ORDER BY relname;
```

## Controles de la aplicación

- Contraseñas con bcrypt; sesiones en base de datos, revocables y con
  vencimiento; cookie `httpOnly`, `Secure` y `SameSite=Lax`.
- Bloqueo de la cuenta tras 10 intentos fallidos (15 min) y límite de intentos
  por correo e IP.
- Protección contra solicitudes de otros sitios (verificación de origen en las
  API y Server Actions).
- Encabezados: CSP, HSTS, `X-Frame-Options: DENY`, `nosniff`,
  `Referrer-Policy`, `Permissions-Policy`.
- Archivos: tipo validado por su contenido, almacenamiento privado y descarga
  solo con permiso sobre el registro.
- Firmas de novedades y entregas de turno selladas (HMAC): cualquier cambio
  posterior se detecta.
- Auditoría de cambios con usuario, IP y fecha.
- Tarea programada (`/api/cron/run`) protegida con `CRON_SECRET` y comparación
  en tiempo constante.

## Dependencias

Revisar con `npm audit --omit=dev` antes de cada versión. Diciembre de 2026:
Next.js 16.5.1 y Prisma 7.10.1 (corrigen fallas críticas de ejecución remota
de código y SSRF de versiones anteriores). Quedan 5 avisos moderados en
librerías internas de `exceljs` para **escribir** archivos Excel (`glob` en
`archiver`), sin datos del usuario de por medio y sin versión corregida de
`exceljs`.

## Recomendaciones en Vercel

- Mantener `DATABASE_URL` y las demás claves solo en el ambiente
  **Production**. Hoy también están en *Preview* y *Development*: quien ejecute
  `vercel env pull` en su computador recibe la clave de la base de datos de
  producción. Las vistas previas automáticas desde GitHub están desactivadas.
- Dar acceso al equipo de Vercel solo a quien lo necesite y con verificación
  en dos pasos.
- El plan Hobby es para uso personal; para la operación de la empresa, plan
  Pro o el servidor propio.
