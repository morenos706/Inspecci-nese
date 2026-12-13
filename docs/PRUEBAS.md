# Guía de pruebas funcionales

Recorridos para comprobar cada módulo a mano en un entorno **local o de
pruebas** con datos de demostración (`SEED_DEMO=true` en `.env` antes de
`npm run db:seed`). Nunca cargues datos de demostración en producción.

## Usuarios de demostración

Contraseña de todos: `Cambiar123*` (configurable con `SEED_DEFAULT_PASSWORD`).

| Correo | Rol |
|---|---|
| admin@inspecciones.local | Super administrador |
| inspector@inspecciones.local | Brigadista |
| responsable@inspecciones.local | Responsable de proceso + Responsable de acción (Producción) |
| accion@inspecciones.local | Responsable de acción |
| gerencia@inspecciones.local | Consulta / Gerencia |
| lider@inspecciones.local | Líder |

El seed de demostración crea además procesos, sedes con zonas, tipos de
elemento con sus preguntas, elementos (incluido `EXT-023`), inspecciones,
hallazgos, planes de acción y 12 meses de historial para los indicadores.

## Acceso, usuarios y permisos

1. Ingresar como `admin@inspecciones.local`.
2. **Procesos** → Nuevo proceso (p. ej. `Logística`, código `log` → se guarda `LOG`).
   Intentar repetir el código: el sistema lo rechaza.
3. **Sedes y zonas** → Nueva sede → en la ficha, agregar zonas.
4. **Usuarios** → Nuevo usuario con rol Brigadista. Con contraseña temporal, el
   usuario verá un aviso para cambiarla; sin contraseña, recibe un correo de
   invitación (Mailpit).
5. **Roles y permisos** → editar "Consulta / Gerencia" y quitar un permiso.
6. Cerrar sesión e ingresar con el usuario nuevo: no ve el menú de
   administración y si abre `/admin/users` directamente es redirigido a
   *Sin permiso* (validación en servidor).
7. **Mi cuenta** → cambiar contraseña (cierra las demás sesiones).
8. "¿Olvidaste tu contraseña?" → revisar el correo en Mailpit y restablecerla.
9. Revisar la auditoría: `select action, "entityType", after from audit_logs order by id desc;`

## Tipos de elemento e inventario

1. Como administrador: **Tipos y preguntas** → Nuevo tipo (p. ej. `Lavaojos`,
   prefijo `LAV`). Se abre el editor de preguntas.
2. Agrega preguntas de distintos tipos: Sí/No; Sí/No con «¿Qué respuesta NO
   cumple?» = Sí (pregunta negativa); Selección con opciones y marcando las que
   no cumplen; Número con rango. Reordénalas con las flechas, edita y elimina.
3. **Inventario** → Nuevo elemento → elige `Lavaojos`: se sugiere `LAV-001` y
   la frecuencia del tipo. Al elegir la sede se filtran sus zonas. Con última
   inspección `01/09/2026` y frecuencia mensual la vista previa muestra
   `01/10/2026`.
4. En el inventario filtra por **Programación: Vencida**; en **Inicio** los
   contadores 🟢🟡🔴 llevan al listado filtrado.
5. Abre `EXT-023`: hallazgo abierto e historial. Al editarlo, el tipo está
   bloqueado porque ya tiene inspecciones.
6. Ingresa como `responsable@inspecciones.local` (Producción): solo ve
   elementos de su proceso y no puede crear elementos; como
   `inspector@inspecciones.local` no accede a Tipos y preguntas.

## Inspecciones en el celular

1. Ingresa desde el celular (o con la vista móvil del navegador) como
   `inspector@inspecciones.local` → **Ir a mis inspecciones**.
2. Elige **Zona 1 – Bodega principal** → **Inspeccionar** en `EXT-023`.
   Arriba está **Fotografía del elemento**: es obligatoria (al menos una foto
   del equipo) y sale en el informe PDF de la inspección.
3. Responde "¿Tiene acceso libre?" con **NO**: aparece el registro del hallazgo
   con prioridad, responsable y fecha límite sugeridos. Regístralo y agrégale
   una foto con **Tomar foto**.
4. Intenta **Finalizar** antes de terminar: el sistema indica las obligatorias
   pendientes. Responde el resto y finaliza: verás el resultado (%) y la
   próxima inspección del elemento.
5. Vencimientos: como administrador, el Inicio muestra la alerta crítica por
   `EXT-005` (recarga vencida). Al inspeccionarlo, ingresa una fecha de
   vencimiento pasada: se propone hallazgo crítico con límite de 1 día. Tras la
   recarga, actualiza la fecha en el inventario y la alerta desaparece.
6. Como `gerencia@inspecciones.local` revisa **Inspecciones → Historial**; como
   `responsable@inspecciones.local` (Producción) verás la inspección y las
   fotos de su proceso.

Fotos en local: se guardan en la carpeta `.storage/` (`STORAGE_DRIVER=local`).
En un servidor van al volumen `uploads` o a Amazon S3 / Cloudflare R2.

## Hallazgos y planes de acción

1. Arranca la app: en ~15 s el programador interno crea el **hallazgo crítico
   automático** de `EXT-005` (recarga vencida) y su plan, asignado a Juan.
2. Ingresa como `accion@inspecciones.local` (celular): **Planes** → plan de
   `EXT-005` → *Iniciar gestión* → adjunta foto y/o PDF → *Marcar como
   solucionado* con comentario y la **nueva fecha de vencimiento**.
3. Como `admin@inspecciones.local`: la alerta crítica del Inicio desapareció.
   Abre el plan → *Verificar* → *Cerrar*: el hallazgo queda cerrado.
4. Como `responsable@inspecciones.local`: soluciona el plan de `EXT-023`; verás
   que no puedes verificarlo tú mismo. El administrador puede *Devolver* con
   motivo y el plan vuelve a "En proceso".
5. Cron externo (opcional): `curl -X POST -H "Authorization: Bearer $CRON_SECRET" http://localhost:3000/api/cron/run`.

## Indicadores

1. Ingresa como `gerencia@inspecciones.local` → **Indicadores**.
2. Pasa el cursor (o toca en el celular) sobre las columnas y las líneas para
   ver los valores; abre **Ver tabla** en cualquier gráfico.
3. Usa los atajos de periodo y los filtros (p. ej. Proceso = Producción): todo
   el tablero se recalcula con el mismo corte.
4. Ingresa como `responsable@inspecciones.local`: solo verás su proceso.

## Notificaciones

1. Ejecuta las tareas programadas (o espera: corren cada hora):
   `curl -X POST -H "Authorization: Bearer $CRON_SECRET" http://localhost:3000/api/cron/run`.
2. Ingresa como `responsable@inspecciones.local`: la campana 🔔 muestra las no
   leídas (planes vencidos, alertas). Al abrir una, queda leída y te lleva al plan.
3. Los correos llegan a Mailpit (http://localhost:8025). En **Mi cuenta** puedes
   desactivarlos; la campana sigue funcionando.
4. Como `accion@inspecciones.local` marca un plan como solucionado: los
   verificadores del proceso reciben el aviso; al verificarlo, el responsable también.

## Carga masiva, reportes y QR

1. Como `admin@inspecciones.local` → **Carga masiva** → *Descargar plantilla*.
   Llena las hojas *Zonas* y *Elementos* (las filas de ejemplo se ignoran),
   súbela, revisa la vista previa y pulsa *Aplicar*.
2. **Reportes** → elige periodo y filtros → *PDF* o *Excel*.
3. **Inventario** → *Etiquetas QR*, imprime y pega cada etiqueta en su elemento.
4. En el celular, como brigadista → **Escanear** → apunta al QR: se abre la
   ficha del elemento y puedes iniciar la inspección. Sin cámara, escribe el
   código del elemento.

## Novedades, Plan Navidad y modo sin conexión

1. Como `inspector@inspecciones.local` → **Novedades → Nueva**: registra una
   novedad y fírmala en pantalla. Descarga la constancia PDF desde su ficha.
2. **Plan Navidad**: registra un avistamiento y una captura con foto; en la
   franja de entrega de turno, firma la entrega.
3. Modo sin conexión: abre la app con señal (guarda las pantallas de campo),
   activa el modo avión y registra una novedad o un avistamiento. La franja
   superior muestra los registros guardados en el teléfono; al volver la señal
   se envían solos. Las novedades enviadas así quedan pendientes de firma
   (botón **Firmar**).

## Pruebas automáticas

```bash
npm run lint && npm run typecheck && npm test && npm run build
```

Las pruebas unitarias están en `tests/unit/` (Vitest).
