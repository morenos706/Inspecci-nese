import Link from "next/link";
import { cn } from "@/lib/utils";

const TABS = [
  { href: "/brigade/equipment", label: "Inventario" },
  { href: "/brigade/equipment/deliveries", label: "Entregas" },
  { href: "/brigade/equipment/sizes", label: "Tallas y pedido" },
  { href: "/brigade/equipment/movements", label: "Movimientos" },
];

export function EquipmentTabs({ active }: { active: string }) {
  return (
    <nav aria-label="Dotación" className="mb-4 flex gap-1 overflow-x-auto rounded-xl bg-surface-muted p-1 sm:inline-flex">
      {TABS.map((t) => (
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
