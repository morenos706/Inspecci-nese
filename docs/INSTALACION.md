# Instalación en el servidor de la empresa

Guía para el equipo de TI. Instala la plataforma **Sistema de Gestión de Amenazas - SST ·
Prebel** (inspecciones, novedades, Plan Navidad y brigada) en un servidor propio (físico o virtual), sin depender de ninguna
nube. Tiempo estimado: **1 hora** con el servidor listo.

> Versión 1.0.0 · verificada instalando este mismo paquete con Docker: base de
> datos, migraciones, cuenta única de Super Administrador, HTTPS con certificado
> propio, correo, carga masiva, fotos, respaldo y restauración.
>
> Resumen técnico: aplicación web en **TypeScript** (Next.js 16 sobre Node.js 22),
> base de datos **PostgreSQL 16**, empaquetada en **4 contenedores Docker**.
> Todo el software es de código abierto, sin licencias.

---

## 1. Cómo está armado

```
 Celulares y computadores (navegador / app instalable)
            │ HTTPS 443
            ▼
 ┌──────────────────────── servidor ────────────────────────┐
 │  caddy      → proxy HTTPS (certificado)                  │
 │  app        → aplicación Next.js (Node.js 22), puerto 3000│
 │  postgres   → base de datos PostgreSQL 16                 │
 │  migrate    → se ejecuta al arrancar: crea/actualiza la   │
 │               base de datos y la cuenta de Super Admin    │
 │  Volúmenes: pgdata (base de datos) · uploads (fotos)      │
 └───────────────────────────────────────────────────────────┘
            │ SMTP 587 (salida)
            ▼
     Servidor de correo de la empresa (notificaciones)
```

- **Datos**: la base de datos y las fotos quedan en el propio servidor (volúmenes
  Docker `pgdata` y `uploads`). Opcional: fotos en un almacenamiento S3 propio
  (MinIO, NetApp, etc.).
- **Tareas automáticas**: la aplicación revisa cada hora vencimientos,
  recordatorios y envía los correos pendientes. No requiere cron.

## 2. Requisitos

| Recurso | Mínimo | Recomendado |
|---|---|---|
| Sistema operativo | Linux x86-64: Ubuntu Server 22.04/24.04 LTS, RHEL / Rocky / AlmaLinux 9 o Debian 12 | Ubuntu Server 24.04 LTS |
| CPU / RAM | 2 vCPU / 4 GB | 4 vCPU / 8 GB |
| Disco | 40 GB | 100 GB SSD (fotos: ~5 GB por año con 800 equipos) |
| Software | Docker Engine 24+ con el plugin Docker Compose v2 | — |
| Red (entrada) | 443/TCP (y 80/TCP si se usa Let's Encrypt) desde la red de los usuarios | — |
| Red (salida) | SMTP (587) hacia el servidor de correo | Durante la instalación: `registry-1.docker.io` (imágenes) y `registry.npmjs.org` (dependencias), o usar la instalación sin internet (§9) |
| Nombre y certificado | Un nombre DNS (ej.: `inspecciones.empresa.com`) y certificado HTTPS válido | — |

> **Servidores Windows**: crear una máquina virtual Linux (Hyper-V o VMware) y
> seguir esta guía dentro de ella.
>
> **HTTPS es obligatorio**: sin un certificado válido los celulares no permiten
> usar la cámara (escaneo de QR y fotos). Ver §5.

## 3. Instalar Docker (una sola vez)

**Ubuntu / Debian**

```bash
sudo apt-get update && sudo apt-get install -y ca-certificates curl unzip
curl -fsSL https://get.docker.com | sudo sh
sudo usermod -aG docker $USER && newgrp docker
sudo systemctl enable --now docker
docker compose version     # debe mostrar v2.x o superior
```

**RHEL / Rocky / AlmaLinux 9**

```bash
sudo dnf -y install dnf-plugins-core unzip
sudo dnf config-manager --add-repo https://download.docker.com/linux/rhel/docker-ce.repo
sudo dnf -y install docker-ce docker-ce-cli containerd.io docker-compose-plugin
sudo systemctl enable --now docker
sudo usermod -aG docker $USER && newgrp docker
```

## 4. Copiar y configurar

```bash
sudo mkdir -p /opt/inspecciones && sudo chown $USER /opt/inspecciones
cd /opt/inspecciones
unzip ~/inspecciones-emergencia-1.0.0.zip
mv inspecciones-emergencia-1.0.0/* inspecciones-emergencia-1.0.0/.[!.]* . && rmdir inspecciones-emergencia-1.0.0
cp deploy/.env.production.example deploy/.env.production
ln -sf .env.production deploy/.env   # docker compose lee las variables de deploy/.env
chmod 600 deploy/.env.production
nano deploy/.env.production
```

Todo lo propio del servidor vive en la carpeta `deploy/`: los archivos de
Docker Compose, la configuración de Caddy (HTTPS), la carpeta `certs/` y las
variables. Los comandos de esta guía se ejecutan siempre desde la carpeta del
proyecto (`/opt/inspecciones`).

Valores que **se deben** definir en `deploy/.env.production`:

| Variable | Qué poner |
|---|---|
| `DOMAIN` | Nombre DNS del sistema, sin https (ej.: `inspecciones.empresa.com`) |
| `APP_URL` | La dirección completa: `https://inspecciones.empresa.com` |
| `POSTGRES_PASSWORD` | Secreto generado: `openssl rand -hex 24` |
| `AUTH_SECRET` | Secreto generado: `openssl rand -hex 32` |
| `SMTP_HOST`, `SMTP_PORT`, `SMTP_SECURE`, `SMTP_USER`, `SMTP_PASSWORD`, `MAIL_FROM` | Servidor de correo de la empresa (ver tabla abajo) |
| `SEED_ADMIN_EMAIL` | Correo de la **cuenta general de Super Administrador** |
| `SEED_DEFAULT_PASSWORD` | Clave temporal de esa cuenta (sin espacios ni `#`); se cambia en el primer ingreso |
| `APP_TIMEZONE`, `NEXT_PUBLIC_APP_TIMEZONE` | Zona horaria (por defecto `America/Bogota`) |

Correo (notificaciones):

| Proveedor | `SMTP_HOST` | `SMTP_PORT` | `SMTP_SECURE` | Notas |
|---|---|---|---|---|
| Microsoft 365 | `smtp.office365.com` | 587 | false | La cuenta debe tener habilitado "SMTP autenticado" |
| Google Workspace / Gmail | `smtp.gmail.com` | 587 | false | Usar **contraseña de aplicación** (requiere verificación en 2 pasos) |
| Relay interno (Exchange, Postfix) | nombre del servidor | 25 o 587 | false | `SMTP_USER` vacío si el relay no pide autenticación |

## 5. Elegir cómo se publica el HTTPS

Elija **una** de las tres opciones. El comando de arranque cambia según la opción.

| Opción | Cuándo usarla | Comando (`COMPOSE`) |
|---|---|---|
| **A. Certificado automático** (Let's Encrypt) | El nombre DNS es público y el servidor recibe tráfico de internet en los puertos 80 y 443 | `docker compose -f deploy/docker-compose.prod.yml` |
| **B. Certificado de la empresa** | Servidor interno; TI tiene un certificado (CA pública o CA corporativa instalada en los equipos) | `docker compose -f deploy/docker-compose.prod.yml -f deploy/docker-compose.certificado.yml` |
| **C. Proxy existente de la empresa** | Ya existe un proxy/balanceador con HTTPS (IIS ARR, nginx, Apache, F5, FortiGate…) | `docker compose -f deploy/docker-compose.prod.yml -f deploy/docker-compose.proxy-externo.yml` |

**Opción B**: copie el certificado en la carpeta `deploy/certs/` (instrucciones en
`deploy/certs/LEEME.txt`): `certificado.crt` (sitio + intermedios, PEM) y
`certificado.key` (llave PEM sin contraseña). Para `.pfx`:

```bash
openssl pkcs12 -in archivo.pfx -clcerts -nokeys -out deploy/certs/certificado.crt
openssl pkcs12 -in archivo.pfx -nocerts -nodes  -out deploy/certs/certificado.key
chmod 600 deploy/certs/certificado.key
```

**Opción C**: la aplicación queda en HTTP en el puerto `3000` (cambiable con
`APP_PORT`; con `APP_BIND=127.0.0.1` solo escucha localmente). El proxy de la
empresa debe terminar HTTPS y reenviar a `http://SERVIDOR:3000` conservando el
encabezado `Host` (o enviando `X-Forwarded-Host`) y enviando
`X-Forwarded-Proto: https`. Límite de subida recomendado: 15 MB. Ejemplo nginx:

```nginx
location / {
    proxy_pass http://10.0.0.20:3000;
    proxy_set_header Host $host;
    proxy_set_header X-Forwarded-Proto https;
    proxy_set_header X-Forwarded-For $proxy_add_x_forwarded_for;
    client_max_body_size 15m;
}
```

Restrinja con el firewall el acceso al puerto 3000 para que solo lo alcance el proxy.
Si antes se usó la opción A o B, detenga Caddy una vez: `docker compose -f deploy/docker-compose.prod.yml stop caddy`.

## 6. Arrancar

```bash
cd /opt/inspecciones
COMPOSE="docker compose -f deploy/docker-compose.prod.yml"   # o la variante B / C de la tabla anterior
$COMPOSE up -d --build          # la primera vez tarda 5–10 minutos (construye la aplicación)
$COMPOSE ps                     # postgres, app y caddy en "running"; migrate en "exited (0)"
$COMPOSE logs migrate | tail -5 # "Cuenta general de Super Administrador creada: …"
curl -k https://inspecciones.empresa.com/api/health     # {"status":"ok"}
```

Los contenedores se reinician solos si el servidor se reinicia (`restart: unless-stopped`).

## 7. Primer ingreso y puesta en marcha

1. Abra `https://inspecciones.empresa.com` e ingrese con `SEED_ADMIN_EMAIL` y
   `SEED_DEFAULT_PASSWORD`. El sistema pide cambiar la contraseña.
   La instalación queda **limpia**: sin datos de prueba y con **una sola cuenta**,
   la del Super Administrador.
2. **Mi cuenta → Correo del sistema → Enviar correo de prueba**: confirma que
   las notificaciones salen (si falla, muestra la causa exacta).
3. **Administración → Correos**: nombre de la empresa, colores, logo y textos de
   los correos.
4. **Carga masiva**: descargue la plantilla Excel (*Configuración → Carga
   masiva → Descargar plantilla*), llénela con sedes, procesos, **usuarios**,
   tipos de equipo con sus preguntas, zonas e inventario y súbala; la vista
   previa muestra los errores por fila antes de aplicar. Los usuarios nuevos
   reciben un correo para definir su contraseña. Las personas de la brigada
   tienen su propia carga masiva en *Brigada → Personas → Importar desde Excel*.
5. **Inventario → Etiquetas QR**: imprima y pegue las etiquetas.
6. En los celulares: abrir la dirección y **Agregar a pantalla de inicio**.

## 8. Operación

**Respaldos (obligatorio)**: base de datos + fotos, conserva 30 días.

```bash
sh scripts/respaldo.sh                     # manual
crontab -e                                 # diario a las 2:00 a. m.:
0 2 * * * cd /opt/inspecciones && mkdir -p backups && sh scripts/respaldo.sh >> backups/respaldo.log 2>&1
```

Copie la carpeta `backups/` al sistema de respaldo de la empresa (otro servidor
o almacenamiento). Restaurar: `sh scripts/restaurar.sh backups/db-….dump backups/fotos-….tgz`.

**Actualizar a una versión nueva**: reemplace los archivos del proyecto por los
del nuevo paquete **conservando** `deploy/.env.production`, `deploy/.env`,
`deploy/certs/` y `backups/`, y ejecute:

```bash
sh scripts/respaldo.sh
$COMPOSE up -d --build      # las migraciones de base de datos se aplican solas
```

**Si la instalación es anterior a la carpeta `deploy/`** (con `COMPOSE` definido como en §6) (los archivos
`docker-compose.prod.yml`, `.env.production` y `certs/` estaban en la raíz del
proyecto), haga esto una sola vez antes de arrancar la versión nueva, para
conservar la base de datos y las fotos:

```bash
cd /opt/inspecciones
docker compose -f docker-compose.prod.yml down    # con la versión ANTERIOR, antes de reemplazar los archivos
# … reemplace los archivos por los del paquete nuevo …
mv .env.production deploy/.env.production && rm -f .env && ln -sf .env.production deploy/.env
mv certs/certificado.* deploy/certs/ 2>/dev/null || true
docker volume ls | grep pgdata                    # p. ej. "inspecciones_pgdata" → el prefijo es "inspecciones"
echo "COMPOSE_PROJECT_NAME=inspecciones" >> deploy/.env.production   # solo si el prefijo NO es "inspecciones"; ponga el que vio
$COMPOSE up -d --build
```

El nombre del proyecto define los nombres de los volúmenes. Antes salía del
nombre de la carpeta; ahora es fijo (`inspecciones`). Si el prefijo que muestra
`docker volume ls` es otro, la línea `COMPOSE_PROJECT_NAME` con ese prefijo
hace que la versión nueva use los mismos volúmenes y no cree una base vacía.

**Comandos útiles**

| Para | Comando |
|---|---|
| Ver estado | `$COMPOSE ps` |
| Ver registros | `$COMPOSE logs -f app` (correo: `$COMPOSE logs app \| grep -i mail`) |
| Reiniciar | `$COMPOSE restart app` |
| Aplicar cambios de `deploy/.env.production` | `$COMPOSE up -d --force-recreate app` |
| Detener / iniciar | `$COMPOSE stop` / `$COMPOSE start` |
| Monitoreo | `GET /api/health` → `{"status":"ok"}` |
| Borrar solo los datos de operación (conserva usuarios) | ver `scripts/reset-datos.sql` |

## 9. Instalación sin internet

Si el servidor no tiene salida a internet:

1. En un equipo con internet y Docker, dentro de la carpeta del proyecto:
   `cp deploy/.env.production.example deploy/.env.production && ln -sf .env.production deploy/.env && sh scripts/exportar-imagenes.sh`
   → genera `dist/imagenes-inspecciones.tar`.
2. Copie la carpeta del proyecto y ese archivo al servidor, configure
   `deploy/.env.production` (§4) y ejecute:

```bash
docker load -i dist/imagenes-inspecciones.tar
$COMPOSE up -d --no-build
```

## 10. Seguridad (lista de verificación)

- [ ] `deploy/.env.production` con permisos `600` y secretos generados (nunca los de ejemplo).
- [ ] Firewall: solo 443 (y 80 si opción A) abiertos a los usuarios; SSH solo desde la red de TI.
- [ ] La base de datos **no** se publica: PostgreSQL solo es accesible dentro de Docker.
- [ ] RLS activo en todas las tablas (lo aplica `migrate` al arrancar; ver [`SEGURIDAD.md`](SEGURIDAD.md)).
- [ ] Respaldos diarios copiados fuera del servidor y restauración probada.
- [ ] Actualizaciones del sistema operativo y de Docker al día.
- [ ] La cuenta de Super Administrador cambió su clave temporal; cada persona usa su propio usuario.

Controles incluidos en la aplicación: contraseñas cifradas (bcrypt), sesiones
revocables con vencimiento, bloqueo por intentos fallidos, roles y permisos
validados en el servidor, auditoría de cambios, archivos validados por su
contenido y servidos solo a usuarios autorizados, encabezados de seguridad
(CSP, HSTS).

## 11. Solución de problemas

| Síntoma | Causa y solución |
|---|---|
| `required variable … is missing a value` | Falta el acceso directo: `ln -sf .env.production deploy/.env` |
| `429 Too Many Requests` al descargar imágenes | Límite de descargas anónimas de Docker Hub: inicie sesión (`docker login`) o use el espejo de la empresa |
| `Configuración de entorno inválida` en `logs app` | Falta o está mal una variable de `deploy/.env.production` |
| El sitio no abre con HTTPS (opción A) | El DNS debe apuntar al servidor y los puertos 80/443 estar abiertos desde internet; ver `$COMPOSE logs caddy` |
| El navegador marca el certificado como no seguro (opción B) | El `.crt` debe incluir los intermedios y la CA debe estar instalada en los equipos/celulares |
| Error 403 al guardar o subir archivos (opción C) | El proxy no conserva `Host` / no envía `X-Forwarded-Host` |
| La cámara no abre en el celular | Requiere HTTPS válido y permitir la cámara en el navegador |
| No llegan los correos | *Mi cuenta → Enviar correo de prueba* muestra la causa (clave, puerto, relay) |
| Olvidé la clave del Super Administrador | En la pantalla de ingreso: *¿Olvidaste tu contraseña?* (requiere el correo configurado) o, desde otro administrador, *Usuarios → Restablecer contraseña* |

---

Documentación relacionada: [`README.md`](../README.md) (módulos e instalación
local), [`ARQUITECTURA.md`](ARQUITECTURA.md) (arquitectura y decisiones
técnicas), [`DESPLIEGUE.md`](DESPLIEGUE.md) (publicación en la nube y puesta
en marcha).
