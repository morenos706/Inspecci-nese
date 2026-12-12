# Funcionalidades del módulo Inspecciones

Detalle de lo construido por fases en el módulo de inspecciones. Los módulos
Novedades, Plan Navidad y Brigada se describen en [`INTEGRACION.md`](INTEGRACION.md).

## Fase 1 — Fundación

Autenticación (login, logout, sesiones revocables,
recuperación de contraseña, bloqueo por intentos, rate limiting), usuarios,
roles y permisos configurables, procesos, sedes y zonas, layout responsive
(sidebar en escritorio, barra inferior en móvil), manifest PWA, auditoría,
esquema de base de datos completo, seed de demostración y Docker.

## Fase 2 — Configuración

Tipos de elemento configurables, editor de
preguntas dinámicas (9 tipos de respuesta, reglas de cumplimiento, orden,
activación, prioridad sugerida del hallazgo), inventario de elementos con
filtros por tipo/proceso/sede/estado/programación, alcance por proceso,
código sugerido, sede → área dependiente, cálculo centralizado de la próxima
inspección (🟢 al día · 🟡 próxima a vencer · 🔴 vencida) y ficha del elemento
con hallazgos abiertos e historial.

## Fase 3 — Inspecciones

Elementos agrupados por **zonas** dentro de cada
sede; cualquier brigadista inspecciona cualquier zona. "Mis inspecciones" por
zona (vencidas / próximas), formulario dinámico para celular con botones grandes
y autoguardado, hallazgo en línea al responder "No cumple" (con plan de acción
inicial), fotos desde cámara o galería (comprimidas y validadas), finalización
con cálculo de cumplimiento y reprogramación automática, anulación e historial
filtrable.

## Vencimientos

Una pregunta de fecha puede ser la *fecha de vencimiento*
del elemento (p.ej. recarga del extintor). Si la fecha ya pasó, la respuesta
no cumple y se propone un hallazgo **crítico**; además el elemento queda
marcado como **Vencido** y el Inicio muestra una **alerta crítica** aunque
nadie lo inspeccione. Aviso de "por vencer" 30 días antes.

## Fase 4 — Hallazgos y planes de acción

Bandejas de hallazgos y planes
("Asignados a mí" / "Todos") con filtros y vencidos, flujo Pendiente → En
proceso → Solucionado → Verificado → Cerrado con permisos en el servidor,
evidencias (foto o PDF) obligatorias para solucionar, quien soluciona no puede
verificar, rechazo con motivo, reasignación, planes adicionales, historial y
cierre automático del hallazgo. **Vencimientos → hallazgo crítico + plan de
acción automático** asignado al responsable del elemento; al solucionarlo se
registra la nueva fecha de vencimiento.

## Fase 5 — Dashboard gerencial

Cumplimiento del programa de inspecciones,
cumplimiento promedio, hallazgos abiertos y críticos, planes vencidos,
vencimientos expirados, tendencia mensual (inspecciones, cumplimiento,
hallazgos registrados vs. cerrados), hallazgos por prioridad, planes por estado
y cumplimiento por proceso y por sede, con filtros por periodo, proceso, sede,
tipo, responsable y estado. El seed incluye 12 meses de historial.

## Fase 7 — Notificaciones

Campana 🔔 con contador (escritorio y móvil,
también en el ícono de la app instalada), bandeja `/notifications`, correo con
reintentos y preferencia por usuario. Avisos: plan asignado, devuelto,
solucionado (a verificadores), verificado/cerrado, hallazgo crítico (a gestores
del proceso), plan por vencer (3 días), plan vencido (semanal, al responsable y
gestores), elemento por vencer (30 y 7 días) y resumen diario de inspecciones
vencidas por zona.

## Flujo de revisión, usuarios y correos

- **Revisión de inspecciones**: al finalizar, una inspección 100 % conforme se
  **archiva**; si tiene hallazgos pasa **En revisión** (las respuestas que no
  cumplen sin hallazgo descrito se registran solas). El brigadista solo
  describe el hallazgo; quien gestiona el proceso (menú **Revisión**) asigna
  la acción de mejora, el responsable y la fecha límite, o lo cierra como «no
  procede». Al terminar, la inspección queda **Revisada** y se notifica.
- **Usuarios**: eliminar (baja lógica si tiene historial; bloqueado si tiene
  planes abiertos) y **carga masiva** en la hoja *Usuarios* con correo de
  bienvenida para definir la contraseña.
- **Código del elemento SEDE-TIPO-ID, bloqueado**: al crear se escribe el **ID**
  (número del equipo; vacío = siguiente libre del tipo). El ID es único por
  tipo en **todas** las sedes: si ya existe, el formulario y el servidor lo
  rechazan indicando dónde está. El código no se edita (el servidor ignora
  cualquier código enviado). Si el
  elemento cambia de sede, zona o tipo se recodifica (PRO-EXT-023 →
  COM-EXT-023) conservando siempre su número (si ya existe, COM-EXT-023-2); el
  QR sigue funcionando. En la carga masiva, «Código» vacío =
  automático.
- **Correos** (*Administración → Correos*): diseño (empresa, colores, logo,
  pie) y plantillas HTML de notificaciones, bienvenida y restablecimiento, con
  variables, vista previa y envío de prueba.

## Carga masiva, reportes y QR (Fases 6 y 8)

- **Carga masiva** (*Configuración → Carga masiva*): plantilla Excel con listas
  desplegables y hojas **Sedes, Procesos, Tipos, Preguntas, Zonas y
  Elementos** (todas opcionales), vista previa con errores por fila y
  aplicación en una sola transacción (crea o actualiza por código). La hoja
  *Preguntas* define el cuestionario completo de cada tipo: Sí/No, Sí/No/No
  aplica, Número con mínimo/máximo, Fecha (incluida la de vencimiento),
  Selección con opciones que no cumplen, Texto y Foto.
- **Reportes** (*Reportes*): inspecciones, hallazgos, planes de acción,
  inventario y cumplimiento en PDF o Excel, con los mismos filtros del
  dashboard. Cada inspección tiene su **Informe PDF** (respuestas, hallazgos,
  fotos y firma) y cada elemento su historial en PDF/Excel.
- **QR**: etiquetas PDF (2×4 por hoja A4) por elemento, zona o todo el
  inventario; **Escanear** abre la cámara dentro de la app y muestra la ficha
  del elemento con el botón *Realizar inspección*. *Regenerar QR* invalida la
  etiqueta anterior.
