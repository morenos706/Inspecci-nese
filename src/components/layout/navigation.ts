import {
  BarChart3,
  Boxes,
  ClipboardCheck,
  ClipboardList,
  Contact,
  DoorOpen,
  ShieldPlus,
  UsersRound,
  FileText,
  FileUp,
  GraduationCap,
  Siren,
  NotebookPen,
  NotebookTabs,
  TreePine,
  Shirt,
  Gauge,
  ListTodo,
  QrCode,
  TriangleAlert,
  Building2,
  KeyRound,
  LayoutDashboard,
  ListChecks,
  Mail,
  Network,
  Users,
  type LucideIcon,
} from "lucide-react";
import type { PermissionCode } from "@/lib/permissions";

export interface NavItem {
  href: string;
  label: string;
  icon: LucideIcon;
  /** Visible si el usuario tiene al menos uno de estos permisos (vacío = todos). */
  anyOf?: PermissionCode[];
  /** Aparece en la barra inferior del móvil. */
  mobile?: boolean;
  /** Activo solo en la ruta exacta (no en sus subrutas). */
  exact?: boolean;
}

export interface NavSection {
  title?: string;
  items: NavItem[];
}

/**
 * Navegación principal. Ocultar un enlace es solo cosmético: cada página y
 * cada acción verifican permisos en el servidor.
 */
export const NAVIGATION: NavSection[] = [
  {
    items: [
      { href: "/dashboard", label: "Inicio", icon: LayoutDashboard, mobile: true },
      { href: "/indicators", label: "Indicadores", icon: BarChart3, anyOf: ["dashboard.view"], mobile: true },
      {
        href: "/reports",
        label: "Reportes",
        icon: FileText,
        anyOf: ["reports.view", "reports.export"],
      },
    ],
  },
  {
    title: "Inspecciones",
    items: [
      {
        href: "/inspections",
        label: "Inspecciones",
        icon: ClipboardCheck,
        anyOf: ["inspections.perform", "inspections.read.all", "inspections.read.process", "inspections.read.own"],
        mobile: true,
      },
      {
        href: "/scan",
        label: "Escanear",
        icon: QrCode,
        anyOf: ["inspections.perform"],
        mobile: true,
      },
      {
        href: "/review",
        label: "Revisión",
        icon: ClipboardList,
        anyOf: ["actions.manage"],
      },
      {
        href: "/findings",
        label: "Hallazgos",
        icon: TriangleAlert,
        anyOf: ["findings.read.all", "findings.read.process", "findings.read.assigned"],
        mobile: true,
      },
      {
        href: "/action-plans",
        label: "Planes",
        icon: ListTodo,
        anyOf: ["actions.read.all", "actions.read.process", "actions.read.assigned"],
        mobile: true,
      },
      {
        href: "/inventory",
        label: "Inventario",
        icon: Boxes,
        anyOf: ["elements.read.all", "elements.read.process"],
        mobile: true,
      },
    ],
  },
  {
    title: "Novedades",
    items: [
      { href: "/incidents", label: "Novedades", icon: NotebookTabs, anyOf: ["incidents.read", "incidents.create", "incidents.manage"] },
      { href: "/christmas", label: "Plan Navidad", icon: TreePine, anyOf: ["christmas.read", "christmas.register", "christmas.manage"] },
    ],
  },
  {
    title: "Brigada",
    items: [
      { href: "/brigade", label: "Tablero brigada", icon: Gauge, anyOf: ["brigade.read", "brigade.manage"], exact: true },
      { href: "/brigade/members/brigadistas", label: "Brigadistas", icon: ShieldPlus, anyOf: ["brigade.read", "brigade.manage"] },
      { href: "/brigade/members/coordinadores", label: "Coordinadores", icon: DoorOpen, anyOf: ["brigade.read", "brigade.manage"] },
      { href: "/brigade/members/comite", label: "Comité", icon: UsersRound, anyOf: ["brigade.read", "brigade.manage"] },
      { href: "/brigade/committee", label: "Actas y compromisos", icon: NotebookPen, anyOf: ["committee.read", "committee.manage"] },
      { href: "/brigade/training", label: "Formación", icon: GraduationCap, anyOf: ["training.read", "training.manage"] },
      { href: "/brigade/drills", label: "Simulacros", icon: Siren, anyOf: ["drills.read", "drills.manage"] },
      { href: "/brigade/equipment", label: "Dotación", icon: Shirt, anyOf: ["equipment.read", "equipment.manage"] },
      { href: "/brigade/people", label: "Personas", icon: Contact, anyOf: ["people.read", "people.manage"] },
    ],
  },
  {
    title: "Configuración",
    items: [
      { href: "/admin/element-types", label: "Tipos y preguntas", icon: ListChecks, anyOf: ["element_types.manage"] },
      { href: "/admin/import", label: "Carga masiva", icon: FileUp, anyOf: ["elements.manage"] },
    ],
  },
  {
    title: "Administración",
    items: [
      { href: "/admin/users", label: "Usuarios", icon: Users, anyOf: ["users.read", "users.manage"] },
      { href: "/admin/roles", label: "Roles y permisos", icon: KeyRound, anyOf: ["roles.manage"] },
      { href: "/admin/processes", label: "Procesos", icon: Network, anyOf: ["processes.manage"] },
      { href: "/admin/sites", label: "Sedes y zonas", icon: Building2, anyOf: ["sites.manage"] },
      { href: "/admin/emails", label: "Correos", icon: Mail, anyOf: ["settings.manage"] },
    ],
  },
];

export function visibleNavigation(permissions: readonly string[]): NavSection[] {
  const set = new Set(permissions);
  return NAVIGATION.map((section) => ({
    ...section,
    items: section.items.filter((item) => !item.anyOf || item.anyOf.some((p) => set.has(p))),
  })).filter((section) => section.items.length > 0);
}

export function isActivePath(pathname: string, href: string, exact = false) {
  return pathname === href || (!exact && pathname.startsWith(`${href}/`));
}
