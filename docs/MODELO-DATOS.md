# Modelo de datos (base de datos relacional)

El sistema usa **PostgreSQL 16**, una base de datos **relacional**: 25 tablas
unidas por 52 **llaves foráneas** (FOREIGN KEY) con integridad referencial. La
definición está en `prisma/schema.prisma` y el SQL que crea las tablas en
`prisma/migrations/*/migration.sql`.

- Cada tabla tiene una llave primaria `id` (texto único tipo CUID).
- Las relaciones usan columnas `…Id` (p. ej. `elements.siteId → sites.id`).
- Reglas de borrado: `Restrict` (no deja borrar un registro con historial),
  `Cascade` (borra los dependientes, p. ej. sesiones de un usuario) o
  `SetNull` (deja el campo vacío, p. ej. el autor en la auditoría).
- Códigos y correos son únicos (`UNIQUE`); hay índices para las consultas
  frecuentes (por estado, fechas, sede, proceso).

## Diagrama entidad-relación (operación)

```mermaid
erDiagram
    SITES ||--o{ ZONES : "tiene"
    SITES ||--o{ ELEMENTS : "ubica"
    ZONES |o--o{ ELEMENTS : "agrupa"
    PROCESSES ||--o{ ELEMENTS : "es dueño de"
    ELEMENT_TYPES ||--o{ ELEMENTS : "clasifica"
    ELEMENT_TYPES ||--o{ INSPECTION_TEMPLATES : "tiene versiones"
    INSPECTION_TEMPLATES ||--o{ INSPECTION_QUESTIONS : "contiene"
    USERS |o--o{ ELEMENTS : "responsable de"

    ELEMENTS ||--o{ INSPECTIONS : "se inspecciona en"
    INSPECTION_TEMPLATES ||--o{ INSPECTIONS : "usada en"
    USERS ||--o{ INSPECTIONS : "realiza (brigadista)"
    INSPECTIONS ||--o{ INSPECTION_ANSWERS : "tiene"
    INSPECTION_QUESTIONS ||--o{ INSPECTION_ANSWERS : "responde"

    INSPECTIONS |o--o{ FINDINGS : "genera"
    INSPECTION_ANSWERS |o--o{ FINDINGS : "origina"
    ELEMENTS ||--o{ FINDINGS : "afecta a"
    FINDINGS ||--o{ ACTION_PLANS : "se corrige con"
    USERS ||--o{ ACTION_PLANS : "responsable de"
    ACTION_PLANS ||--o{ ACTION_PLAN_EVENTS : "historial"

    INSPECTION_ANSWERS |o--o{ EVIDENCES : "fotos"
    FINDINGS |o--o{ EVIDENCES : "fotos"
    ACTION_PLANS |o--o{ EVIDENCES : "soportes"

    SITES { text id PK "code UNIQUE, name, city" }
    ZONES { text id PK "siteId FK, code, name" }
    PROCESSES { text id PK "code UNIQUE, name" }
    ELEMENT_TYPES { text id PK "code UNIQUE, name, codePrefix, defaultFrequency" }
    INSPECTION_TEMPLATES { text id PK "elementTypeId FK, version, status" }
    INSPECTION_QUESTIONS { text id PK "templateId FK, text, responseType, complianceRule, tracksExpiry" }
    ELEMENTS { text id PK "code UNIQUE, elementTypeId FK, siteId FK, zoneId FK, processId FK, responsibleId FK, nextInspectionAt, expiresAt, qrToken" }
    INSPECTIONS { text id PK "number, elementId FK, inspectorId FK, result, compliancePct, reviewStatus" }
    INSPECTION_ANSWERS { text id PK "inspectionId FK, questionId FK, value, isCompliant" }
    FINDINGS { text id PK "number, inspectionId FK, elementId FK, priority, status, responsibleId FK, dueDate" }
    ACTION_PLANS { text id PK "number, findingId FK, responsibleId FK, action, dueDate, status" }
    ACTION_PLAN_EVENTS { text id PK "actionPlanId FK, userId FK, fromStatus, toStatus, comment" }
    EVIDENCES { text id PK "storageKey, mimeType, answerId FK, findingId FK, actionPlanId FK" }
    USERS { text id PK "email UNIQUE, name, active" }
```

## Diagrama entidad-relación (seguridad y sistema)

```mermaid
erDiagram
    USERS ||--o{ USER_ROLES : ""
    ROLES ||--o{ USER_ROLES : ""
    ROLES ||--o{ ROLE_PERMISSIONS : ""
    PERMISSIONS ||--o{ ROLE_PERMISSIONS : ""
    USERS ||--o{ USER_PROCESSES : "alcance"
    PROCESSES ||--o{ USER_PROCESSES : ""
    USERS ||--o{ SESSIONS : "inicia"
    USERS ||--o{ PASSWORD_RESET_TOKENS : "recupera clave"
    USERS ||--o{ NOTIFICATIONS : "recibe"
    NOTIFICATIONS ||--o{ NOTIFICATION_DELIVERIES : "canales (app, correo)"
    USERS |o--o{ AUDIT_LOGS : "registra cambios"
    USERS |o--o{ SYSTEM_SETTINGS : "actualiza"
```

## Tablas

| Tabla | Contenido |
|---|---|
| `users`, `roles`, `permissions`, `user_roles`, `role_permissions`, `user_processes` | Usuarios, roles (muchos a muchos), permisos y procesos de cada usuario |
| `sessions`, `password_reset_tokens` | Sesiones activas y enlaces de recuperación (guardados con hash) |
| `sites`, `zones`, `processes` | Sedes, zonas (áreas) y procesos |
| `element_types`, `inspection_templates`, `inspection_questions` | Tipos de equipo, versiones del cuestionario y preguntas con su regla de cumplimiento |
| `elements` | Inventario: código SEDE-TIPO-ID, ubicación, responsable, programación, vencimiento, token QR |
| `inspections`, `inspection_answers` | Inspecciones (resultado, % de cumplimiento, estado de revisión) y respuestas |
| `findings`, `action_plans`, `action_plan_events` | Hallazgos, planes de acción y su trazabilidad de estados |
| `evidences` | Fotos y PDF (el archivo está en el volumen `uploads` o en S3; aquí su registro) |
| `notifications`, `notification_deliveries` | Avisos de la campana y estado del envío por correo |
| `audit_logs` | Auditoría: quién, qué, cuándo, desde qué IP, valores antes/después |
| `system_settings` | Parámetros: nombre de la empresa, plantillas de correo |
| `_prisma_migrations` | Control de versiones de la base de datos (lo maneja el sistema) |

## Consultas de ejemplo (SQL)

```sql
-- Inventario por sede y tipo
SELECT s.name AS sede, t.name AS tipo, count(*) AS equipos
FROM elements e
JOIN sites s ON s.id = e."siteId"
JOIN element_types t ON t.id = e."elementTypeId"
WHERE e."deletedAt" IS NULL
GROUP BY s.name, t.name ORDER BY 1, 2;

-- Hallazgos abiertos con su plan y responsable
SELECT f.number AS hallazgo, e.code AS elemento, f.priority, p.number AS plan, u.name AS responsable, p."dueDate"
FROM findings f
JOIN elements e ON e.id = f."elementId"
LEFT JOIN action_plans p ON p."findingId" = f.id
LEFT JOIN users u ON u.id = p."responsibleId"
WHERE f.status <> 'CLOSED'
ORDER BY f.priority, p."dueDate";
```

Para abrir la consola SQL en el servidor:
`docker compose -f deploy/docker-compose.prod.yml exec postgres psql -U inspecciones -d inspecciones`
