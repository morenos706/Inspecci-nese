import Link from "next/link";
import { cn } from "@/lib/utils";

export function IncidentTabs({ active, canManage }: { active: string; canManage: boolean }) {
  const tabs = [
    { href: "/incidents", label: "Novedades" },
    { href: "/incidents/indicators", label: "Indicadores" },
    ...(canManage ? [{ href: "/incidents/categories", label: "Tipos de novedad" }] : []),
  ];
  return (
    <nav aria-label="Novedades" className="mb-4 flex gap-1 overflow-x-auto rounded-xl bg-surface-muted p-1 sm:inline-flex">
      {tabs.map((t) => (
        <Link
          key={t.href}
          href={t.href}
          aria-current={active === t.href ? "page" : undefined}
          className={cn(
            "whitespace-nowrap rounded-lg px-3 py-2 text-sm font-medium",
            active === t.href ? "bg-surface text-foreground shadow-sm" : "text-subtle hover:text-foreground",
          )}
        >
          {t.label}
        </Link>
      ))}
    </nav>
  );
}
