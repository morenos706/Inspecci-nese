import { PageHeader } from "@/components/ui/page-header";
import { HandoverForm } from "@/components/christmas/handover-form";
import { XMAS_LATE_HANDOVER_DAYS, XMAS_SHIFTS } from "@/lib/christmas";
import { addDaysISO } from "@/lib/utils";
import { requirePagePermission } from "@/server/auth/current-user";
import { canManageXmas, xmasFormOptions } from "@/server/services/christmas.service";

export const metadata = { title: "Entrega de turno" };

const str = (v: unknown) => (typeof v === "string" && v.length <= 150 ? v : undefined);

export default async function NewHandoverPage({ searchParams }: PageProps<"/christmas/handovers/new">) {
  const user = await requirePagePermission("christmas.register", "christmas.manage");
  const sp = await searchParams;
  const options = await xmasFormOptions();
  const today = options.now.slice(0, 10);
  const shift = XMAS_SHIFTS.find((s) => s === sp.shift);
  const shiftDate = str(sp.shiftDate)?.match(/^\d{4}-\d{2}-\d{2}$/) ? str(sp.shiftDate) : undefined;
  return (
    <>
      <PageHeader
        title="Entrega de turno"
        description="Plan Navidad · firma de quien entrega y quien recibe el puesto."
        back={{ href: "/christmas", label: "Tablero" }}
      />
      <HandoverForm
        sites={options.sites}
        posts={options.posts}
        names={options.names}
        window={options.window}
        nextOpening={options.nextOpening}
        canLate={canManageXmas(user)}
        today={today}
        minLateDate={addDaysISO(today, -XMAS_LATE_HANDOVER_DAYS)}
        preset={{ siteId: str(sp.site), post: str(sp.post), shiftDate, shift }}
      />
    </>
  );
}
