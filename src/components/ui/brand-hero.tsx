import type { ReactNode } from "react";

/** Portada con el degradado institucional de Prebel (inicio de cada módulo principal). */
export function BrandHero({
  eyebrow,
  title,
  description,
  actions,
}: {
  eyebrow?: string;
  title: ReactNode;
  description?: ReactNode;
  actions?: ReactNode;
}) {
  return (
    <header className="bg-brand-gradient relative mb-6 overflow-hidden rounded-2xl text-white shadow-md">
      {/* eslint-disable-next-line @next/next/no-img-element -- imagen estática de marca */}
      <img
        src="/brand/prebel-simbolo-blanco.png"
        alt=""
        aria-hidden
        width={220}
        height={220}
        className="pointer-events-none absolute -right-10 -top-10 h-44 w-44 object-contain opacity-10 sm:h-56 sm:w-56"
      />
      <div className="relative flex flex-wrap items-end justify-between gap-4 px-5 py-6 sm:px-8 sm:py-8">
        <div className="min-w-0">
          {eyebrow && <p className="mb-2 font-display text-xs uppercase tracking-[0.18em] text-prebel-sky">{eyebrow}</p>}
          <h1 className="font-display text-2xl font-light leading-tight text-white sm:text-3xl">{title}</h1>
          {description && <p className="mt-2 max-w-xl text-sm text-white/85">{description}</p>}
        </div>
        {actions && <div className="flex flex-wrap gap-2">{actions}</div>}
      </div>
      <div className="brand-bar h-1.5" aria-hidden />
    </header>
  );
}
