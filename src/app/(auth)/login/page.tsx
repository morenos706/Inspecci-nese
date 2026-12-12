import type { Metadata } from "next";
import { headers } from "next/headers";
import { Lock, ShieldCheck } from "lucide-react";
import { LoginForm } from "@/components/forms/login-form";
import { safeRedirectPath } from "@/lib/safe-redirect";

export const metadata: Metadata = { title: "Iniciar sesión" };

export default async function LoginPage({ searchParams }: PageProps<"/login">) {
  const { next } = await searchParams;
  const proto = (await headers()).get("x-forwarded-proto")?.split(",")[0]?.trim();
  const secure = proto === "https";
  return (
    <>
      <h2 className="text-lg font-bold text-[#243a4b]">Iniciar sesión</h2>
      <p className="mb-5 mt-1 text-sm text-subtle">Ingrese con su correo institucional.</p>
      <LoginForm next={safeRedirectPath(typeof next === "string" ? next : undefined, "/")} />
      <p className="mt-5 flex items-center gap-1.5 text-xs text-subtle">
        {secure ? (
          <>
            <Lock className="h-3.5 w-3.5 text-success" aria-hidden /> Conexión cifrada (HTTPS)
          </>
        ) : (
          <>
            <ShieldCheck className="h-3.5 w-3.5" aria-hidden /> Acceso restringido a personal autorizado
          </>
        )}
      </p>
      <p className="mt-3 text-xs leading-relaxed text-subtle">
        Los datos personales se tratan conforme a la Ley 1581 de 2012 y la política de tratamiento de datos de la organización.
      </p>
    </>
  );
}
