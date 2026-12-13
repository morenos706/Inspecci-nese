"use client";

import { useEffect, useRef, useState, type FormEvent, type ReactNode } from "react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { LogOut, Menu, UserCircle2, X } from "lucide-react";
import { cn, initials } from "@/lib/utils";
import { logoutAction } from "@/server/actions/auth.actions";
import { isActivePath, visibleNavigation, type NavSection } from "@/components/layout/navigation";
import { NotificationBell } from "@/components/notifications/notification-bell";
import { clearOfflinePages, OfflineProvider, OfflineStatus, useOffline } from "@/components/offline/offline-provider";

const SCAN_HREF = "/scan";

interface ShellUser {
  id: string;
  name: string;
  email: string;
  roles: string[];
  permissions: string[];
}

/** Marca sobre fondo institucional (barra lateral y encabezado móvil). */
function Brand() {
  return (
    <Link href="/dashboard" className="flex items-center gap-2.5 font-semibold text-white">
      {/* eslint-disable-next-line @next/next/no-img-element -- imagen estática de marca */}
      <img src="/brand/prebel-simbolo-blanco.png" alt="" width={32} height={32} className="h-8 w-8 object-contain" />
      <span className="font-display leading-tight">
        Gestión de Amenazas
        <span className="block font-sans text-xs font-normal text-prebel-sky">SST · Prebel</span>
      </span>
    </Link>
  );
}

function NavLinks({
  sections,
  pathname,
  onNavigate,
  dark = false,
}: {
  sections: NavSection[];
  pathname: string;
  onNavigate?: () => void;
  /** Sobre el degradado institucional (barra lateral de escritorio). */
  dark?: boolean;
}) {
  return (
    <nav aria-label="Principal" className="space-y-6">
      {sections.map((section, i) => (
        <div key={section.title ?? i}>
          {section.title && (
            <p className={cn("mb-2 px-3 text-xs font-semibold uppercase tracking-wide", dark ? "text-prebel-sky" : "text-subtle")}>{section.title}</p>
          )}
          <ul className="space-y-1">
            {section.items.map((item) => {
              const active = isActivePath(pathname, item.href, item.exact);
              return (
                <li key={item.href}>
                  <Link
                    href={item.href}
                    onClick={onNavigate}
                    aria-current={active ? "page" : undefined}
                    className={cn(
                      "flex h-11 items-center gap-3 rounded-lg px-3 text-sm font-medium transition-colors",
                      dark
                        ? active
                          ? "bg-white text-primary shadow-sm"
                          : "text-white/85 hover:bg-white/10 hover:text-white"
                        : active
                          ? "bg-primary-soft text-primary"
                          : "text-muted hover:bg-surface-muted hover:text-foreground",
                    )}
                  >
                    <item.icon className="h-5 w-5 shrink-0" aria-hidden />
                    {item.label}
                  </Link>
                </li>
              );
            })}
          </ul>
        </div>
      ))}
    </nav>
  );
}

function UserBox({ user, dark = false }: { user: ShellUser; dark?: boolean }) {
  const offline = useOffline();
  // Las pantallas guardadas en el teléfono se borran al salir; la cola de registros se conserva.
  function beforeLogout(event: FormEvent<HTMLFormElement>) {
    const pending = offline?.items.length ?? 0;
    if (
      pending &&
      !window.confirm(
        `Hay ${pending} registro(s) guardados en el teléfono sin enviar. Se conservarán y se enviarán cuando vuelvas a iniciar sesión. ¿Cerrar sesión?`,
      )
    ) {
      event.preventDefault();
      return;
    }
    clearOfflinePages();
  }
  return (
    <div className={cn("border-t p-3", dark ? "border-white/15" : "border-border")}>
      <Link href="/profile" className={cn("flex items-center gap-3 rounded-lg p-2", dark ? "hover:bg-white/10" : "hover:bg-surface-muted")}>
        <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full bg-prebel-coral text-sm font-semibold text-brand-navy">
          {initials(user.name)}
        </span>
        <span className="min-w-0 text-sm">
          <span className={cn("block truncate font-medium", dark ? "text-white" : "text-foreground")}>{user.name}</span>
          <span className={cn("block truncate text-xs", dark ? "text-white/70" : "text-subtle")}>{user.roles.join(", ")}</span>
        </span>
      </Link>
      <form action={logoutAction} onSubmit={beforeLogout}>
        <button
          type="submit"
          className={cn(
            "mt-1 flex h-11 w-full items-center gap-3 rounded-lg px-3 text-sm font-medium",
            dark ? "text-white/85 hover:bg-white/10 hover:text-white" : "text-muted hover:bg-surface-muted hover:text-foreground",
          )}
        >
          <LogOut className="h-5 w-5" aria-hidden />
          Cerrar sesión
        </button>
      </form>
    </div>
  );
}

export function AppShell({ user, children }: { user: ShellUser; children: ReactNode }) {
  const pathname = usePathname();
  const [open, setOpen] = useState(false);
  const sections = visibleNavigation(user.permissions);
  // Barra inferior: máximo 4 accesos (+ Mi cuenta); el resto queda en el menú.
  // «Escanear» va en el centro como botón destacado (acción principal en campo).
  const mobileItems = sections
    .flatMap((s) => s.items)
    .filter((i) => i.mobile)
    .slice(0, 4);
  const scanIndex = mobileItems.findIndex((i) => i.href === SCAN_HREF);
  if (scanIndex >= 0 && mobileItems.length >= 4) mobileItems.splice(2, 0, ...mobileItems.splice(scanIndex, 1));

  // Bloquea el scroll del fondo mientras el menú móvil está abierto.
  useEffect(() => {
    document.body.style.overflow = open ? "hidden" : "";
    return () => {
      document.body.style.overflow = "";
    };
  }, [open]);

  // Mantiene visible la opción activa cuando el menú lateral es más alto que la pantalla.
  const navRef = useRef<HTMLDivElement>(null);
  useEffect(() => {
    navRef.current?.querySelector('[aria-current="page"]')?.scrollIntoView({ block: "nearest" });
  }, [pathname]);

  return (
    <OfflineProvider userId={user.id} permissions={user.permissions}>
      <div className="min-h-dvh lg:flex">
        <a href="#main" className="sr-only focus:not-sr-only focus:absolute focus:z-50 focus:m-2 focus:rounded focus:bg-surface focus:p-2">
          Saltar al contenido
        </a>

        {/* Sidebar escritorio */}
        <aside className="bg-brand-gradient hidden w-64 shrink-0 flex-col text-white lg:sticky lg:top-0 lg:flex lg:h-dvh">
          <div className="brand-bar h-1 shrink-0" aria-hidden />
          <div className="flex items-center justify-between gap-2 p-4">
            <Brand />
            <NotificationBell variant="desktop" />
          </div>
          <div ref={navRef} className="flex-1 overflow-y-auto px-3 py-2 [scrollbar-color:rgb(255_255_255/0.3)_transparent]">
            <NavLinks sections={sections} pathname={pathname} dark />
          </div>
          <UserBox user={user} dark />
        </aside>

        {/* Barra superior móvil */}
        <header className="bg-brand-gradient pt-safe sticky top-0 z-30 text-white shadow-md lg:hidden">
          <div className="flex h-14 items-center justify-between px-4">
            <Brand />
            <div className="flex items-center">
              <NotificationBell variant="mobile" />
              <button
                type="button"
                onClick={() => setOpen(true)}
                className="flex h-11 w-11 items-center justify-center rounded-lg text-white/90 hover:bg-white/10"
                aria-label="Abrir menú"
                aria-expanded={open}
                aria-controls="mobile-menu"
              >
                <Menu className="h-6 w-6" aria-hidden />
              </button>
            </div>
          </div>
          <div className="brand-bar h-1" aria-hidden />
        </header>

        {/* Drawer móvil */}
        {open && (
          <div className="fixed inset-0 z-40 lg:hidden" role="dialog" aria-modal="true" aria-label="Menú" id="mobile-menu">
            <div className="absolute inset-0 bg-slate-900/50" onClick={() => setOpen(false)} aria-hidden />
            <div className="absolute inset-y-0 right-0 flex w-80 max-w-[85%] flex-col bg-surface shadow-xl">
              <div className="bg-brand-gradient pt-safe text-white">
                <div className="flex h-14 items-center justify-between px-4">
                  <span className="font-display font-semibold">Menú</span>
                  <button
                    type="button"
                    onClick={() => setOpen(false)}
                    className="flex h-11 w-11 items-center justify-center rounded-lg text-white/90 hover:bg-white/10"
                    aria-label="Cerrar menú"
                  >
                    <X className="h-6 w-6" aria-hidden />
                  </button>
                </div>
                <div className="brand-bar h-1" aria-hidden />
              </div>
              <div className="flex-1 overflow-y-auto p-3">
                <NavLinks sections={sections} pathname={pathname} onNavigate={() => setOpen(false)} />
              </div>
              <UserBox user={user} />
            </div>
          </div>
        )}

        <main id="main" className="min-w-0 flex-1 px-4 pb-24 pt-4 sm:px-6 lg:px-8 lg:pb-8 lg:pt-8">
          <div className="mx-auto max-w-6xl">
            <OfflineStatus />
            {children}
          </div>
        </main>

        {/* Navegación inferior móvil: accesos de uso frecuente en campo */}
        <nav
          aria-label="Accesos rápidos"
          className="pb-safe fixed inset-x-0 bottom-0 z-30 border-t border-border bg-surface/95 shadow-[0_-4px_16px_rgb(47_74_94/0.08)] backdrop-blur lg:hidden"
        >
          <ul className="flex">
            {[...mobileItems, { href: "/profile", label: "Mi cuenta", icon: UserCircle2 }].map((item) => {
              const active = isActivePath(pathname, item.href, "exact" in item ? item.exact : undefined);
              if (item.href === SCAN_HREF) {
                return (
                  <li key={item.href} className="flex flex-1 justify-center">
                    <Link
                      href={item.href}
                      aria-current={active ? "page" : undefined}
                      className="-mt-5 flex flex-col items-center gap-1 text-xs font-semibold text-prebel-coral-ink"
                    >
                      <span className="flex h-14 w-14 items-center justify-center rounded-full bg-prebel-coral text-brand-navy shadow-lg ring-4 ring-surface">
                        <item.icon className="h-7 w-7" aria-hidden />
                      </span>
                      {item.label}
                    </Link>
                  </li>
                );
              }
              return (
                <li key={item.href} className="flex-1">
                  <Link
                    href={item.href}
                    aria-current={active ? "page" : undefined}
                    className={cn(
                      "flex h-16 flex-col items-center justify-center gap-1 text-xs font-medium",
                      active ? "text-primary" : "text-subtle",
                    )}
                  >
                    <span className={cn("flex h-8 w-14 items-center justify-center rounded-full transition-colors", active && "bg-primary-soft")}>
                      <item.icon className="h-6 w-6" aria-hidden />
                    </span>
                    {item.label}
                  </Link>
                </li>
              );
            })}
          </ul>
        </nav>
      </div>
    </OfflineProvider>
  );
}
