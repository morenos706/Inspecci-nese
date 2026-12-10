import { redirect } from "next/navigation";
import { getCurrentUser } from "@/server/auth/current-user";

export default async function AuthLayout({ children }: LayoutProps<"/">) {
  // Un usuario con sesión no necesita ver login / recuperación.
  if (await getCurrentUser()) redirect("/");

  return (
    <div className="flex min-h-dvh flex-col items-center justify-center px-4 py-10">
      <div className="mb-6 flex flex-col items-center text-center">
        {/* eslint-disable-next-line @next/next/no-img-element -- SVG estático de marca */}
        <img src="/brand/prebel-logo-azul.svg" alt="Prebel" width={160} height={48} className="mb-4 h-12 w-auto" />
        <h1 className="text-xl font-semibold">Brigada y Emergencias</h1>
        <p className="text-sm text-subtle">Inspecciones, brigadistas y novedades</p>
      </div>
      <div className="w-full max-w-sm rounded-2xl border border-border bg-surface p-6 shadow-sm">{children}</div>
    </div>
  );
}
