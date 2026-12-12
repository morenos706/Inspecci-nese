/**
 * Catálogo central de permisos y roles del sistema.
 *
 * Es código puro (sin dependencias de servidor) para que lo puedan usar:
 *  - el seed (crear permisos/roles en BD),
 *  - el servidor (autorización real),
 *  - la UI (mostrar/ocultar navegación; nunca como única barrera).
 *
 * Convención de alcance ("scope") en permisos de lectura:
 *   *.read.all      → todo
 *   *.read.process  → solo registros de los procesos del usuario
 *   *.read.own      → solo registros propios (p.ej. inspecciones que realizó)
 *   *.read.assigned → solo registros asignados al usuario (responsable)
 */

export const PERMISSIONS = {
  // Administración
  "users.read": { module: "Administración", description: "Consultar usuarios" },
  "users.manage": { module: "Administración", description: "Crear, editar y desactivar usuarios" },
  "roles.manage": { module: "Administración", description: "Gestionar roles y permisos" },
  "processes.manage": { module: "Administración", description: "Gestionar procesos" },
  "sites.manage": { module: "Administración", description: "Gestionar sedes y zonas" },
  "settings.manage": { module: "Administración", description: "Configurar parámetros del sistema" },
  "audit.read": { module: "Administración", description: "Consultar auditoría" },

  // Configuración de inspecciones
  "element_types.manage": {
    module: "Configuración",
    description: "Gestionar tipos de elementos, plantillas y preguntas",
  },

  // Inventario
  "elements.read.all": { module: "Inventario", description: "Consultar todos los elementos" },
  "elements.read.process": { module: "Inventario", description: "Consultar elementos de sus procesos" },
  "elements.manage": { module: "Inventario", description: "Crear y editar elementos" },

  // Inspecciones
  "inspections.read.all": { module: "Inspecciones", description: "Consultar todas las inspecciones" },
  "inspections.read.process": { module: "Inspecciones", description: "Consultar inspecciones de sus procesos" },
  "inspections.read.own": { module: "Inspecciones", description: "Consultar inspecciones propias" },
  "inspections.perform": { module: "Inspecciones", description: "Realizar inspecciones" },

  // Hallazgos
  "findings.read.all": { module: "Hallazgos", description: "Consultar todos los hallazgos" },
  "findings.read.process": { module: "Hallazgos", description: "Consultar hallazgos de sus procesos" },
  "findings.read.assigned": { module: "Hallazgos", description: "Consultar hallazgos asignados o creados" },
  "findings.create": { module: "Hallazgos", description: "Registrar hallazgos" },
  "findings.manage": { module: "Hallazgos", description: "Editar, priorizar y asignar hallazgos" },
  "findings.verify": { module: "Hallazgos", description: "Verificar hallazgos" },
  "findings.close": { module: "Hallazgos", description: "Cerrar hallazgos" },

  // Planes de acción
  "actions.read.all": { module: "Planes de acción", description: "Consultar todos los planes" },
  "actions.read.process": { module: "Planes de acción", description: "Consultar planes de sus procesos" },
  "actions.read.assigned": { module: "Planes de acción", description: "Consultar planes asignados" },
  "actions.manage": { module: "Planes de acción", description: "Crear y reasignar planes de acción" },
  "actions.update": { module: "Planes de acción", description: "Actualizar avance de planes asignados" },
  "actions.verify": { module: "Planes de acción", description: "Verificar planes de acción" },
  "actions.close": { module: "Planes de acción", description: "Cerrar planes de acción" },

  // Evidencias
  "evidences.upload": { module: "Evidencias", description: "Cargar fotografías y documentos" },

  // Brigada · personas (ficha única que comparten los módulos)
  "people.read": { module: "Brigada", description: "Consultar personas de la brigada" },
  "people.read.sensitive": {
    module: "Brigada",
    description: "Ver datos sensibles (documento, fecha de nacimiento, contacto personal)",
  },
  "people.manage": { module: "Brigada", description: "Crear y editar personas" },
  "brigade.read": { module: "Brigada", description: "Consultar brigadistas, coordinadores de evacuación y comité" },
  "brigade.manage": { module: "Brigada", description: "Vincular y editar integrantes de la brigada" },
  "training.read": { module: "Brigada", description: "Consultar capacitaciones y formación" },
  "training.manage": { module: "Brigada", description: "Programar capacitaciones, registrar asistencia y formación" },
  "drills.read": { module: "Brigada", description: "Consultar simulacros y actividades de emergencia" },
  "drills.manage": { module: "Brigada", description: "Programar simulacros, registrar participantes, resultados y evidencias" },
  "committee.read": { module: "Brigada", description: "Consultar reuniones, actas y compromisos del comité" },
  "committee.manage": { module: "Brigada", description: "Registrar reuniones y actas del comité y gestionar compromisos" },
  "equipment.read": { module: "Brigada", description: "Consultar inventario y entregas de dotación" },
  "equipment.manage": { module: "Brigada", description: "Gestionar inventario de dotación, movimientos y entregas" },
  "incidents.read": { module: "Novedades", description: "Consultar todas las novedades de la brigada y sus indicadores" },
  "incidents.create": { module: "Novedades", description: "Registrar novedades y editar las propias o asignadas" },
  "incidents.manage": {
    module: "Novedades",
    description: "Editar cualquier novedad, anular, aprobar con firma y administrar los tipos de novedad",
  },
  "christmas.read": { module: "Novedades", description: "Consultar el Plan Navidad: tablero, registros, entregas de turno e informe" },
  "christmas.register": { module: "Novedades", description: "Registrar avistamientos, capturas y entregas de turno del Plan Navidad" },
  "christmas.manage": {
    module: "Novedades",
    description: "Anular registros y entregas del Plan Navidad y registrar entregas de turno atrasadas",
  },

  // Indicadores
  "dashboard.view": { module: "Indicadores", description: "Consultar dashboard" },
  "reports.view": { module: "Indicadores", description: "Consultar reportes" },
  "reports.export": { module: "Indicadores", description: "Exportar reportes (PDF / Excel)" },
} as const satisfies Record<string, { module: string; description: string }>;

export type PermissionCode = keyof typeof PERMISSIONS;

export const ALL_PERMISSIONS = Object.keys(PERMISSIONS) as PermissionCode[];

export function isPermissionCode(value: string): value is PermissionCode {
  return Object.prototype.hasOwnProperty.call(PERMISSIONS, value);
}

export const SYSTEM_ROLES = {
  ADMIN: {
    name: "Super administrador",
    description: "Acceso total al sistema: usuarios, roles, configuración y todos los módulos",
    permissions: ALL_PERMISSIONS,
  },
  INSPECTOR: {
    name: "Brigadista",
    description: "Realiza inspecciones por zonas y registra hallazgos",
    permissions: [
      "elements.read.all",
      "inspections.read.own",
      "inspections.perform",
      "findings.read.assigned",
      "findings.create",
      "evidences.upload",
      "incidents.read",
      "incidents.create",
      "christmas.read",
      "christmas.register",
    ],
  },
  PROCESS_OWNER: {
    name: "Responsable de proceso",
    description: "Gestiona elementos, hallazgos y planes de sus procesos",
    permissions: [
      "elements.read.process",
      "inspections.read.process",
      "findings.read.process",
      "findings.manage",
      "findings.verify",
      "actions.read.process",
      "actions.manage",
      "actions.update",
      "actions.verify",
      "evidences.upload",
      "dashboard.view",
      "reports.view",
      "reports.export",
      "people.read",
      "brigade.read",
      "training.read",
      "drills.read",
      "committee.read",
      "equipment.read",
      "incidents.read",
      "christmas.read",
    ],
  },
  ACTION_OWNER: {
    name: "Responsable de acción",
    description: "Ejecuta y reporta avance de planes de acción asignados",
    permissions: ["findings.read.assigned", "actions.read.assigned", "actions.update", "evidences.upload"],
  },
  VIEWER: {
    name: "Consulta / Gerencia",
    description: "Consulta indicadores, inspecciones, hallazgos y reportes",
    permissions: [
      "elements.read.all",
      "inspections.read.all",
      "findings.read.all",
      "actions.read.all",
      "dashboard.view",
      "reports.view",
      "reports.export",
      "people.read",
      "brigade.read",
      "training.read",
      "drills.read",
      "committee.read",
      "equipment.read",
      "incidents.read",
      "christmas.read",
    ],
  },
  LEADER: {
    name: "Líder",
    description: "Consulta el dashboard de inspecciones (realizadas, pendientes y vencidas) por sede, zona, proceso, mes y año, con sus reportes",
    permissions: [
      "dashboard.view",
      "reports.view",
      "reports.export",
      "elements.read.all",
      "inspections.read.all",
      "findings.read.all",
      "actions.read.all",
    ],
  },
  BRIGADE_COORDINATOR: {
    name: "Coordinador de brigada",
    description: "Gestiona integrantes, hojas de vida, formación, simulacros y dotación de la brigada",
    permissions: [
      "people.read",
      "people.read.sensitive",
      "people.manage",
      "brigade.read",
      "brigade.manage",
      "training.read",
      "training.manage",
      "drills.read",
      "drills.manage",
      "committee.read",
      "committee.manage",
      "equipment.read",
      "equipment.manage",
      "incidents.read",
      "incidents.create",
      "incidents.manage",
      "christmas.read",
      "christmas.register",
      "christmas.manage",
      "elements.read.all",
      "inspections.read.all",
      "dashboard.view",
      "reports.view",
      "reports.export",
    ],
  },
  EVAC_COORDINATOR: {
    name: "Coordinador de evacuación",
    description: "Consulta la brigada y gestiona su zona de evacuación",
    permissions: [
      "people.read",
      "brigade.read",
      "training.read",
      "drills.read",
      "drills.manage",
      "committee.read",
      "equipment.read",
      "incidents.read",
      "incidents.create",
      "christmas.read",
      "christmas.register",
    ],
  },
} as const satisfies Record<
  string,
  { name: string; description: string; permissions: readonly PermissionCode[] }
>;

export type SystemRoleCode = keyof typeof SYSTEM_ROLES;

/**
 * Permisos que se agregaron a roles del sistema después de su creación. El
 * seed aplica cada lote una sola vez (queda registrado), así los roles ya
 * existentes en producción reciben los permisos de los módulos nuevos sin
 * deshacer personalizaciones posteriores del administrador.
 */
export const ROLE_PERMISSION_GRANTS: { id: string; grants: Partial<Record<SystemRoleCode, readonly PermissionCode[]>> }[] = [
  {
    id: "2026-12-drills",
    grants: {
      PROCESS_OWNER: ["drills.read"],
      VIEWER: ["drills.read"],
      BRIGADE_COORDINATOR: ["drills.read", "drills.manage"],
      EVAC_COORDINATOR: ["drills.read", "drills.manage"],
    },
  },
  {
    id: "2026-12-committee",
    grants: {
      PROCESS_OWNER: ["committee.read"],
      VIEWER: ["committee.read"],
      BRIGADE_COORDINATOR: ["committee.read", "committee.manage"],
      EVAC_COORDINATOR: ["committee.read"],
    },
  },
  {
    id: "2026-12-equipment",
    grants: {
      PROCESS_OWNER: ["equipment.read"],
      VIEWER: ["equipment.read"],
      BRIGADE_COORDINATOR: ["equipment.read", "equipment.manage"],
      EVAC_COORDINATOR: ["equipment.read"],
    },
  },
  {
    // Personas, brigada y formación (partes 2a y 2b) se crearon antes de este
    // mecanismo: los roles de consulta que ya existían no los recibieron.
    id: "2026-12-brigade-read",
    grants: {
      PROCESS_OWNER: ["people.read", "brigade.read", "training.read"],
      VIEWER: ["people.read", "brigade.read", "training.read"],
      BRIGADE_COORDINATOR: [
        "people.read",
        "people.read.sensitive",
        "people.manage",
        "brigade.read",
        "brigade.manage",
        "training.read",
        "training.manage",
      ],
      EVAC_COORDINATOR: ["people.read", "brigade.read", "training.read"],
    },
  },
  {
    id: "2026-12-incidents",
    grants: {
      INSPECTOR: ["incidents.read", "incidents.create"],
      PROCESS_OWNER: ["incidents.read"],
      VIEWER: ["incidents.read"],
      BRIGADE_COORDINATOR: ["incidents.read", "incidents.create", "incidents.manage"],
      EVAC_COORDINATOR: ["incidents.read", "incidents.create"],
    },
  },
  {
    id: "2026-12-christmas",
    grants: {
      INSPECTOR: ["christmas.read", "christmas.register"],
      PROCESS_OWNER: ["christmas.read"],
      VIEWER: ["christmas.read"],
      BRIGADE_COORDINATOR: ["christmas.read", "christmas.register", "christmas.manage"],
      EVAC_COORDINATOR: ["christmas.read", "christmas.register"],
    },
  },
];

/** El rol ADMIN siempre conserva todos los permisos (evita bloquear el sistema). */
export const LOCKED_ROLE_CODE: SystemRoleCode = "ADMIN";

export type ReadScope = "all" | "process" | "own" | "assigned";

type ScopedResource = "elements" | "inspections" | "findings" | "actions";

/**
 * Devuelve el alcance de lectura más amplio que tiene el usuario sobre un
 * recurso, o null si no puede leerlo. Los servicios traducen el alcance a
 * filtros de consulta (WHERE), por lo que la restricción se aplica en BD.
 */
export function readScope(permissions: ReadonlySet<string>, resource: ScopedResource): ReadScope | null {
  const order: ReadScope[] = ["all", "process", "own", "assigned"];
  for (const scope of order) {
    if (permissions.has(`${resource}.read.${scope}`)) return scope;
  }
  return null;
}

export function groupPermissionsByModule() {
  const groups = new Map<string, { code: PermissionCode; description: string }[]>();
  for (const code of ALL_PERMISSIONS) {
    const { module, description } = PERMISSIONS[code];
    const list = groups.get(module) ?? [];
    list.push({ code, description });
    groups.set(module, list);
  }
  return Array.from(groups, ([module, permissions]) => ({ module, permissions }));
}
