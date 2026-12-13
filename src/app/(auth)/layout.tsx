import { redirect } from "next/navigation";
import { getCurrentUser } from "@/server/auth/current-user";

const BRAND_BAR = ["#5E8AB4", "#6FA287", "#8DC8E8", "#5C7F71", "#FF8674"];

export default async function AuthLayout({ children }: LayoutProps<"/">) {
  // Un usuario con sesión no necesita ver login / recuperación.
  if (await getCurrentUser()) redirect("/");

  return (
    <div className="grid min-h-dvh grid-cols-1 md:grid-cols-[1.1fr_1fr]">
      <aside className="relative flex min-h-56 flex-col justify-between gap-8 overflow-hidden bg-[linear-gradient(140deg,#2f4a5e_0%,#40637d_40%,#5c7f71_75%,#5e8ab4_100%)] px-6 pb-7 pt-[max(1.75rem,env(safe-area-inset-top))] text-white md:p-12">
        <div
          aria-hidden
          className="pointer-events-none absolute -bottom-44 -right-40 h-[520px] w-[520px] bg-[radial-gradient(circle,rgba(255,134,116,0.45),transparent_65%)]"
        />
        {/* eslint-disable-next-line @next/next/no-img-element -- imagen estática de marca */}
        <img src="/brand/prebel-logo-blanco.png" alt="Prebel" width={214} height={46} className="relative h-9 w-auto self-start md:h-[46px]" />
        <div className="relative">
          <p className="mb-3.5 font-display text-xs uppercase tracking-[0.18em] opacity-85">SST · Prebel</p>
          <h1 className="max-w-[520px] font-display text-2xl font-light leading-tight text-white md:text-[34px]">
            Sistema de <b className="font-bold">Gestión de</b>{" "}
            <span className="whitespace-nowrap">
              <b className="font-bold">Amenazas</b> - SST
            </span>
          </h1>
          <p className="mt-4 hidden max-w-[460px] text-sm leading-relaxed opacity-90 md:block">
            Inspecciones de equipos, novedades, brigadistas, coordinadores de evacuación, comité de emergencias, formación, simulacros y dotación en
            un solo lugar.
          </p>
        </div>
        <div className="relative hidden h-1 w-56 md:flex" aria-hidden>
          {BRAND_BAR.map((c) => (
            <span key={c} className="flex-1" style={{ background: c }} />
          ))}
        </div>
      </aside>
      <main className="flex items-center justify-center bg-surface-muted px-5 py-8">
        <div className="w-full max-w-[380px] rounded-xl border border-border bg-surface p-7 shadow-sm">{children}</div>
      </main>
    </div>
  );
}
