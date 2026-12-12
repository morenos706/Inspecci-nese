# Integración: plataforma única de Brigada y Emergencias

Tres aplicaciones de la Brigada de Emergencias de Prebel pasan a ser **una sola
plataforma** (un usuario, una clave, una base de datos), sobre la base de
**Inspecciones** (Next.js + TypeScript + PostgreSQL/Prisma).

| Aplicación actual | Repositorio | Tecnología | Pasa a ser |
|---|---|---|---|
| Inspecciones de emergencia | `Inspecci-nese` | Next.js, Prisma, PostgreSQL | Módulo **Inspecciones** (base) |
| SIGBE (`brigada-client`) | `Brigada` | React + Express, Supabase | Módulo **Brigada** |
| Bitácora (`brigada-novedades`) | `Bitacora` | PHP, MySQL/Supabase | Módulo **Novedades** |

## Por qué Inspecciones es la base

Ya resuelve lo transversal: roles y permisos por módulo validados en el
servidor, auditoría, notificaciones (campana + correo con plantillas),
reportes PDF/Excel, carga masiva, QR, PWA, despliegue en Vercel y paquete de
instalación para TI. Las otras dos se reescriben como módulos (no se pueden
"pegar": PHP y Express son otras tecnologías).

## Datos compartidos (una sola fuente)

| Concepto | Inspecciones | SIGBE | Bitácora | Plataforma |
|---|---|---|---|---|
| Usuarios y acceso | `users` + roles/permisos | `usuarios` + `roles` (permisos por módulo) | `usuarios` (administrador/operativo + módulos) | `users` + roles con permisos por módulo |
| Personas de la brigada | usuarios | `brigadistas`, `coordinadores`, `comite` (con hoja de vida) | `personal` (globeros) | **`people`** (una ficha por persona, enlazable a un usuario) + roles en la brigada |
| Sedes | `sites` | texto libre | texto libre | `sites` |
| Áreas | `zones` / `processes` | texto libre | `unidades` | `zones` (físicas) y `processes` (organizacionales) |
| Archivos | `evidences` (S3/Blob/disco) | `documentos` (Supabase Storage) | `archivos` (en la BD) | `evidences` generalizado |
| Auditoría | `audit_logs` | `auditoria` | `historial_novedades` | `audit_logs` |
| Notificaciones | `notifications` | `notificaciones` | — | `notifications` |

## Módulos

**Brigada (SIGBE)**: personas (brigadistas, coordinadores de evacuación,
comité) con hoja de vida (salud, tallas, contacto de emergencia), formación
(sesiones, participantes, vencimientos de certificados), simulacros y
participantes, comité (reuniones, actas, compromisos), dotación (inventario,
movimientos, entregas), cumpleaños, importación desde Excel.

**Novedades (Bitácora)**: novedades con consecutivo, prioridad, responsable,
estado e historial; firma en pantalla (reporte, cierre, aprobación) con fecha,
ubicación, IP y huella; Plan Navidad (avistamientos, capturas con fotos,
entregas de turno firmadas); registro sin conexión con sincronización.

**Conexiones nuevas** al estar juntas:
- Una novedad de "equipo de emergencia en mal estado" crea un hallazgo con plan de acción.
- Los brigadistas de la ficha de personas son los mismos que inspeccionan.
- Formación vencida o dotación pendiente generan notificaciones como los vencimientos de equipos.
- Tablero único: inspecciones, novedades, simulacros y formación por sede.

## Etapas

| Etapa | Alcance | Estimado |
|---|---|---|
| 1. Base común ✅ | Menú por módulos, permisos por módulo, personas, identidad Prebel | 1 semana |
| 2. Brigada | Personas y hojas de vida, formación, simulacros, comité, dotación, importación | 2–3 semanas |
| 3. Novedades | Novedades con firma, historial, Plan Navidad, modo sin conexión | 2–3 semanas |
| 4. Migración y cierre | Paso de datos reales de SIGBE y Bitácora, conexiones entre módulos, tablero único, retiro de las apps antiguas | 1 semana |

Las aplicaciones actuales siguen funcionando hasta que cada módulo esté
probado y sus datos migrados.

## Avance

**Etapa 1 — Base común (completada)**
- Identidad Prebel (manual de marca v1): Azul `#40637D`, Gris `#55606B`,
  Blanco Prebel `#E3DED8`; Roboto (títulos) y Work Sans (textos); logo y
  símbolo; ícono de la app instalable; nombre «Brigada y Emergencias».
- Menú agrupado por módulo: Inspecciones · Brigada · Configuración · Administración.
- Ficha única de **Personas** (`people`): documento único (normalizado),
  datos de contacto y laborales, sede y área compartidas con Inspecciones,
  enlace opcional a un usuario (sugerido por correo), auditoría de cambios.
- Permisos del módulo Brigada: `people.read`, `people.read.sensitive`
  (documento, fecha de nacimiento y contacto personal enmascarados sin él) y
  `people.manage`.

**Etapa 2 — Brigada (en curso)**
- 2a ✅ Integrantes: brigadistas (BRG-), coordinadores de evacuación (CEV-) y
  comité (CME-) vinculados a la ficha de la persona; datos propios de cada rol
  (tipo de brigada, especialidad, área/edificio/piso, punto de encuentro,
  suplente, rol en el comité), estado con fecha y motivo, hoja de vida con
  salud, contacto de emergencia (sensibles) y tallas. Roles nuevos:
  Coordinador de brigada y Coordinador de evacuación.
- 2b ✅ Formación: capacitaciones programadas (consecutivo, público, vigencia
  del certificado, plan anual), convocatoria individual o de todos los
  pendientes, asistencia y resultado, cierre que genera los registros de
  formación con vencimiento; corrección posterior al cierre; cursos externos
  en la hoja de vida; cursos obligatorios configurables que calculan el
  estado de capacitación (Pendiente / En curso / Completa / Vencida) y la
  próxima fecha; recálculo diario; indicadores del plan anual.
- 2c ✅ Simulacros: simulacros y actividades de emergencia (tipo, escenario,
  alcance, objetivo, plan anual), convocatoria individual o por grupos
  (brigadistas, coordinadores, comité) de la sede, rol, asistencia y
  desempeño de cada participante, cierre (solo en o después de la fecha),
  resultados (personas evacuadas, tiempos de respuesta y evacuación,
  hallazgos, acciones de mejora, informe final), evidencias (fotos y PDF),
  informe PDF con firmas, participación en la hoja de vida e indicadores del
  plan anual. Permisos `drills.read` / `drills.manage`; los roles existentes
  los reciben automáticamente al desplegar (lotes de permisos del seed).
- 2d ✅ Comité: reuniones con número de acta consecutivo (ACTA-AAAA-NNN,
  único), tipo, lugar, desarrollo y conclusiones; los integrantes activos del
  comité quedan convocados al registrar la reunión, la asistencia se marca en
  lista de chequeo y se pueden agregar invitados; acta en PDF con quórum,
  asistencia, compromisos y firmas. Compromisos con responsable (persona o
  externo), reunión de origen, fecha límite, estado, avance y seguimiento
  (cumplido = 100 % con fecha de cierre; vencido si sigue abierto después de
  la fecha límite), resumen de abiertos / vencidos / cumplimiento y
  compromisos en la hoja de vida. Permisos `committee.read` / `committee.manage`.
- 2e ✅ Dotación: inventario por elemento y talla con existencia inicial,
  stock mínimo, ubicación y proveedor; kárdex (ingresos, entregas, ajustes y
  bajas) con descuento atómico que nunca deja existencias negativas; entregas
  a integrantes (pendiente / entregado / cancelado) que descuentan del
  elemento de la misma categoría y talla y se revierten al cambiar o
  eliminar; generación de pendientes por kit para un grupo y sede con la
  talla de cada hoja de vida (omite duplicados salvo reposición);
  consolidado de tallas, pedido sugerido y alertas de stock mínimo; dotación
  en la hoja de vida (completa / parcial / pendiente). Permisos
  `equipment.read` / `equipment.manage`.
- 2f ✅ Alertas, tablero, importación y reportes: alertas programadas en el
  job (`generateBrigadeAlerts`, idempotentes por `dedupeKey`): cumpleaños a
  7 días (coordinadores) y saludo el mismo día, certificados que vencen en
  ≤ 30 / 7 días o vencidos sin renovar, capacitaciones y simulacros a 3 días
  (convocados con usuario), compromisos a 5 días y vencidos (semanal),
  resumen semanal de dotación (pendientes > 15 días y stock mínimo) y de
  formación pendiente; avisos de bienvenida al vincular y de cambio de
  estado. Tablero `/brigade` (integrantes, formación, próximas actividades a
  30 días, compromisos, dotación, cumpleaños con permiso de datos sensibles
  y certificados por vencer). Carga masiva de personas e integrantes desde
  Excel (`/brigade/import`: por documento, solo actualiza celdas con valor,
  enlaza usuario por correo, asigna códigos BRG/CEV/CME, vista previa por
  fila y transacción única). Consolidado de la brigada (Excel/PDF, por rol) y
  hoja de vida PDF/Excel; los datos sensibles solo con
  `people.read.sensitive`. Lote de permisos `2026-12-brigade-read` para los
  roles de consulta creados antes de las partes 2a/2b.
- 3a ✅ Novedades (reemplazo de la Bitácora; la Bitácora sigue en uso
  hasta la migración): registro con fecha y hora local, tipo, proceso, sede,
  prioridad, responsable, estado, acciones y observaciones (mismas reglas:
  descripción ≥ 10, «Solucionada» exige acciones, sin fechas futuras).
  Numeración `NOV-000123`. Firma manuscrita en pantalla (PNG en el
  almacenamiento) con ubicación del dispositivo (obligatoria si
  `SIGNATURE_REQUIRE_LOCATION=true`), IP y navegador; cada firma lleva un
  sello HMAC-SHA256 (`SIGNATURE_SECRET`, o derivado de `AUTH_SECRET`) sobre
  la huella del contenido, el trazo y los datos del firmante, y un código de
  verificación. Estados de la firma: Vigente, Requiere nueva firma (la
  novedad cambió), Alterada (el sello o el trazo no coinciden) y Migrada.
  Flujo: reporte (quien registra) → cierre (responsable, con la novedad
  solucionada) → aprobación (`incidents.manage`, con el cierre vigente);
  nadie firma por otro. Historial de cambios desde la auditoría, anular con
  motivo / restaurar, constancia PDF con las firmas, listado en Excel,
  indicadores (por mes, estado, prioridad, tipo y proceso) y catálogo de
  tipos. Avisos al responsable (asignada / crítica), al solucionar, al
  firmar el cierre y al aprobar. Permisos `incidents.read` /
  `incidents.create` / `incidents.manage` (lote `2026-12-incidents`);
  quien solo registra ve las novedades que registró o tiene a cargo.
- 3b ✅ Plan Navidad (vigilancia de globos, del 27 de noviembre al 11 de
  enero): avistamientos (`AV-`) y capturas (`CG-`) con sede, puesto,
  dirección, cantidad, estado, trayectoria, lugar de caída, conato de
  incendio, acción tomada, hasta 3 fotos (JPEG/PNG/WebP, ≤ 2,5 MB, la
  captura exige foto) y ubicación del dispositivo; se aceptan registros de
  hasta 3 días atrás. Cada captura crea una novedad solucionada («Captura de
  globo», prioridad alta si hubo fuego) y un conato avisa a los
  coordinadores. Entregas de turno (`ET-`) por puesto y turno (6–14, 14–22,
  22–6) con viento, lluvia, estado de red contraincendio, radio y linterna
  (una novedad exige descripción), dos firmas manuscritas (entrega y
  recibe, personas distintas), registros del turno incluidos y sello
  HMAC-SHA256 sobre todo el contenido (Vigente / Alterada / Migrada). Solo
  se entrega en la ventana del turno (30 min antes del cierre a 2 h
  después), una vez por puesto y turno; `christmas.manage` puede registrar
  entregas tardías de hasta 7 días. Cada entrega crea una novedad «Entrega
  de turno» y avisa si hay equipos con novedad. Tablero con turnos por
  entregar, indicadores, globos por día / hora / dirección / sede / turno y
  galería de capturas; listados con Excel/PDF, constancia PDF de la entrega
  e informe PDF con resumen ejecutivo (nivel de riesgo, alertas y
  recomendaciones, como el de la Bitácora). Anular un registro anula su
  novedad; anular una entrega libera sus registros. Permisos
  `christmas.read` / `christmas.register` / `christmas.manage` (lote
  `2026-12-christmas`). Migración `20261218090000_christmas_plan` (el
  proceso de una novedad pasa a ser opcional). Los campos `clientId` y
  `offline` quedan listos para el modo sin conexión (3c).
- 3c ✅ Modo sin conexión (PWA) para el Plan Navidad y las novedades, como
  en la Bitácora y ampliado a las novedades. Service worker propio
  (`public/sw.js`): las pantallas de campo (tablero y registro del Plan
  Navidad, entrega de turno y registro de novedad, según los permisos del
  usuario) se guardan en el teléfono con todos sus archivos y abren sin
  señal; otra pantalla sin señal muestra `/offline` con lo pendiente. Sin
  señal (o si el envío se corta), el formulario valida en el teléfono y
  guarda el registro en una cola (IndexedDB) con su `clientId`; la hora del
  formulario y la franja de entrega se calculan con el reloj del teléfono, y
  la entrega guarda la hora real de las firmas. La cola se envía sola en
  orden al volver la señal (y cada 30 s) a `POST /api/offline/sync`,
  idempotente por `clientId` (un reintento nunca duplica). Franja de estado:
  «Sin conexión», registros por enviar, los rechazados con su motivo
  (descartar o reintentar) y aviso si la sesión expiró (los registros se
  conservan). Solo se envían los registros de quien tiene la sesión abierta;
  al cerrar sesión se borran las pantallas guardadas, no la cola. Las
  novedades enviadas desde la cola quedan con la firma del reporte
  pendiente (aviso con enlace «Firmar»). Migración
  `20261219090000_offline_sync` (`incidents.clientId` / `offline`).

### Ajustes solicitados (diciembre 2026)

- Rol **Líder** (`LEADER`, solo consulta): dashboard gerencial, reportes y
  lectura de inventario, inspecciones, hallazgos y planes de todas las
  sedes. El dashboard y los reportes filtran ahora también por **zona** y
  tienen selector de **año y mes**; el botón «Ver las inspecciones
  realizadas» abre el historial con el mismo periodo, sede, zona y proceso
  (el historial también filtra por zona).
- **Dotación** limitada a camisa, pantalón y zapatos (migración
  `20261216090000_equipment_categories`: Camiseta → Camisa, Botas →
  Zapatos). La hoja de vida pide solo esas tres tallas; las demás tallas
  guardadas se conservan pero ya no se muestran.
