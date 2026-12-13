import Link from "next/link";
import type { LucideIcon } from "lucide-react";
import { cn } from "@/lib/utils";

// Cada tono: fondo del ícono + franja superior con la paleta Prebel.
const tones = {
  primary: { chip: "bg-prebel-blue-soft text-prebel-blue-ink", accent: "bg-prebel-blue" },
  success: { chip: "bg-prebel-green-soft text-prebel-green-ink", accent: "bg-prebel-green" },
  warning: { chip: "bg-warning-soft text-warning", accent: "bg-[#e0a43a]" },
  danger: { chip: "bg-prebel-coral-soft text-prebel-coral-ink", accent: "bg-prebel-coral" },
  neutral: { chip: "bg-prebel-forest-soft text-prebel-forest-ink", accent: "bg-prebel-forest" },
  sky: { chip: "bg-prebel-sky-soft text-prebel-sky-ink", accent: "bg-prebel-sky" },
} as const;

export function StatCard({
  label,
  value,
  icon: Icon,
  tone = "primary",
  href,
  hint,
}: {
  label: string;
  value: number | string;
  icon: LucideIcon;
  tone?: keyof typeof tones;
  href?: string;
  hint?: string;
}) {
  const body = (
    <div className="relative flex items-center gap-4 overflow-hidden rounded-xl border border-border bg-surface p-4 pt-5 shadow-sm transition hover:-translate-y-0.5 hover:shadow-md">
      <span className={cn("absolute inset-x-0 top-0 h-1", tones[tone].accent)} aria-hidden />
      <span className={cn("flex h-11 w-11 shrink-0 items-center justify-center rounded-xl", tones[tone].chip)}>
        <Icon className="h-5 w-5" aria-hidden />
      </span>
      <div className="min-w-0">
        <p className="text-2xl font-semibold leading-tight tabular-nums">{value}</p>
        <p className="text-sm leading-snug text-subtle">{label}</p>
        {hint && <p className="text-xs leading-snug text-subtle">{hint}</p>}
      </div>
    </div>
  );
  return href ? (
    <Link href={href} className="block rounded-xl">
      {body}
    </Link>
  ) : (
    body
  );
}
