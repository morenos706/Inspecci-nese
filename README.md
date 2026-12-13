# Sistema de Gestión de Amenazas - SST · Prebel

Plataforma web y app instalable en el celular (PWA) de Seguridad y Salud en el
Trabajo (SST) y la Brigada de
Emergencias: inspecciones de equipos, novedades, Plan Navidad y gestión de la
brigada, con un solo usuario y una sola base de datos.

- **En producción:** https://inspecciones-emergencia.vercel.app
- **Stack:** Next.js 16 · React 19 · TypeScript · Tailwind 4 · Prisma 7 ·
  PostgreSQL 16 · Zod 4 · Vitest

## Módulos

| Módulo | Qué incluye |
|---|---|
| **Inspecciones** | Inventario de equipos (extintores, botiquines, camillas…) por sede y zona, cuestionarios configurables, inspección desde el celular con fotos, QR, vencimientos, hallazgos, planes de acción con evidencias, revisión e indicadores |
| **Novedades** | Registro con consecutivo, prioridad y responsable; firma en pantalla sellada (fecha, ubicación, huella), historial y constancia PDF |
| **Plan Navidad** | Avistamientos y capturas de globos con fotos, entregas de turno firmadas, tablero, Excel e informe PDF |
| **Brigada** | Brigadistas, coordinadores y comité con hoja de vida; formación, simulacros, actas y compromisos, dotación, alertas y carga masiva de personas |
| **Transversal** | Roles y permisos por módulo validados en el servidor, auditoría, notificaciones (campana y correo), reportes PDF/Excel, carga masiva desde Excel y **modo sin conexión** para el trabajo de campo |

## Instalación

| Quiero… | Guía |
|---|---|
| Probar o desarrollar en mi computador | [Instalación local](#instalación-local) (abajo) |
| Instalar en un servidor de la empresa (TI) | [`docs/INSTALACION.md`](docs/INSTALACION.md) |
| Publicar en la nube (Vercel o AWS) y ponerlo en marcha | [`docs/DESPLIEGUE.md`](docs/DESPLIEGUE.md) |

### Instalación local

**Requisitos:** Node.js 22 (mínimo 20.9), Git y Docker Desktop. Sin Docker
sirve cualquier PostgreSQL 14+ propio.

```bash
git clone https://github.com/morenos706/Inspecci-nese.git
cd Inspecci-nese
git checkout claude/emergency-inspections-app-3yxq4p

npm install                 # dependencias; genera el cliente Prisma
cp .env.example .env        # en Windows: copy .env.example .env
docker compose up -d        # PostgreSQL (5432) y Mailpit, correo de prueba (8025)
npm run db:deploy           # crea las tablas
npm run db:seed             # permisos, roles, formato de inspección y Super Administrador
npm run dev                 # http://localhost:3000
```

- **Ingreso:** con `SEED_ADMIN_EMAIL` / `SEED_DEFAULT_PASSWORD` de `.env`. El
  sistema pide cambiar la clave en el primer ingreso.
- **Datos de prueba:** pon `SEED_DEMO=true` en `.env` antes de
  `npm run db:seed`. Crea usuarios de demostración (clave `Cambiar123*`) y
  datos de ejemplo; ver [`docs/PRUEBAS.md`](docs/PRUEBAS.md).
- **Correos:** se ven en Mailpit, http://localhost:8025. Sin Docker, deja
  `SMTP_HOST=` vacío y se imprimen en la consola.
- **Fotos:** se guardan en la carpeta `.storage/`.
- **Desde el celular** (misma red Wi-Fi): `npm run dev -- -H 0.0.0.0` y abre
  `http://IP-DEL-COMPUTADOR:3000`. La cámara y el modo sin conexión necesitan
  HTTPS; pruébalos en un servidor publicado.

## Comandos

| Comando | Para qué |
|---|---|
| `npm run dev` | Servidor de desarrollo |
| `npm run build` / `npm start` | Compilar y ejecutar en modo producción |
| `npm run lint` · `npm run typecheck` · `npm test` | Revisión de código, tipos y pruebas unitarias |
| `npm run db:migrate` | Crear o aplicar migraciones en desarrollo |
| `npm run db:deploy` | Aplicar migraciones (servidor) |
| `npm run db:seed` | Sincronizar permisos y roles, cargar el formato de inspección de Prebel (tipos que falten) y crear el Super Administrador |
| `npm run db:studio` | Explorar los datos |
| `npm run db:reset` | Reiniciar la base de datos **local** (borra todo) |

Antes de cada commit: `npm run lint && npm run typecheck && npm test && npm run build`.

## Estructura del repositorio

```
├── src/
│   ├── app/              Páginas (App Router) y rutas /api
│   ├── components/       Componentes de interfaz por módulo
│   ├── server/           Acciones, servicios de negocio, autenticación, correo, reportes, archivos
│   ├── lib/              Código compartido: permisos, validaciones, fechas, modo sin conexión
│   └── emails/           Plantillas de correo
├── prisma/               Esquema de la base de datos, migraciones y seed
├── public/               Íconos, marca y service worker (sw.js)
├── tests/                Pruebas unitarias (Vitest)
├── docs/                 Documentación (ver la tabla de abajo)
├── deploy/               Instalación en servidor: Docker Compose, Caddy (HTTPS), certificados, plantilla de variables
├── scripts/              Respaldo, restauración, paquete de entrega e instalación sin internet
├── docker-compose.yml    Servicios de apoyo para desarrollo local (PostgreSQL y Mailpit)
├── Dockerfile            Imagen de producción
├── vercel.json           Configuración de Vercel (build y tarea diaria)
└── .env.example          Variables de entorno de desarrollo
```

## Documentación

| Documento | Contenido |
|---|---|
| [`docs/INSTALACION.md`](docs/INSTALACION.md) | Instalación en el servidor de la empresa (guía para TI) |
| [`docs/DESPLIEGUE.md`](docs/DESPLIEGUE.md) | Publicación en la nube, operación y puesta en marcha en la empresa |
| [`docs/FUNCIONALIDADES.md`](docs/FUNCIONALIDADES.md) | Detalle de funciones del módulo Inspecciones |
| [`docs/PRUEBAS.md`](docs/PRUEBAS.md) | Recorridos de prueba por módulo y usuarios de demostración |
| [`docs/ARQUITECTURA.md`](docs/ARQUITECTURA.md) | Arquitectura, capas, permisos, decisiones técnicas |
| [`docs/SEGURIDAD.md`](docs/SEGURIDAD.md) | Claves, RLS de la base de datos y controles de seguridad |
| [`docs/MODELO-DATOS.md`](docs/MODELO-DATOS.md) | Base de datos: diagrama y tablas |
| [`docs/INTEGRACION.md`](docs/INTEGRACION.md) | Plan y avance de la unión con SIGBE y la Bitácora |

## Problemas frecuentes

| Síntoma | Solución |
|---|---|
| `Configuración de entorno inválida` al arrancar | Falta una variable en `.env` (ver `.env.example`) |
| `Cannot find module '@/generated/prisma/client'` | `npm run db:generate` |
| `P1001 Can't reach database server` | PostgreSQL no está arriba: `docker compose up -d` |
| No llegan los correos | Revisa Mailpit (http://localhost:8025) o deja `SMTP_HOST=` vacío para verlos en la consola |
| «Demasiados intentos» al iniciar sesión | Límite de 5 intentos cada 15 min; en desarrollo reinicia el servidor |
| Las fotos no suben | Revisa `STORAGE_DRIVER` y el tamaño máximo `UPLOAD_MAX_MB` |
