import Link from "next/link";
import { CheckCircle2 } from "lucide-react";
import { Badge } from "@/components/ui/badge";
import { Card } from "@/components/ui/card";
import { DataList } from "@/components/ui/data-list";
import { EmptyState } from "@/components/ui/empty-state";
import { FilterBar } from "@/components/ui/filter-bar";
import { PageHeader } from "@/components/ui/page-header";
import { TrainingTabs } from "@/components/training/training-tabs";
import { BRIGADE_ROLE_INFO, TRAINING_STATUS_LABELS, TRAINING_STATUS_TONES, type TrainingStatus } from "@/lib/brigade";
import { requirePagePermission } from "@/server/auth/current-user";
import { listSiteOptions } from "@/server/services/sites.service";
import { getMandatoryCourses, pendingTraining } from "@/server/services/training.service";

export const metadata = { title: "Formación pendiente" };

export default async function PendingTrainingPage({ searchParams }: PageProps<"/brigade/training/pending">) {
  await requirePagePermission("training.read", "training.manage");
  const sp = await searchParams;
  const site = typeof sp.site === "string" ? sp.site.slice(0, 64) : undefined;
  const q = typeof sp.q === "string" ? sp.q.trim().slice(0, 100) : "";
  const [all, sites, mandatory] = await Promise.all([pendingTraining(site), listSiteOptions(), getMandatoryCourses()]);
  const norm = (v: string) => v.normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLowerCase();
  const rows = q ? all.filter((r) => norm(r.name).includes(norm(q))) : all;
  return (
    <>
      <PageHeader
        title="Formación"
        description={
          mandatory.length
            ? `Brigadistas y coordinadores activos sin todos los cursos obligatorios vigentes (${mandatory.join(", ")}).`
            : "Brigadistas y coordinadores activos sin formación vigente. Configura los cursos obligatorios para un control más preciso."
        }
      />
      <TrainingTabs active="/brigade/training/pending" />
      <Card>
        <FilterBar
          q={q || undefined}
          resetHref="/brigade/training/pending"
          placeholder="Buscar por nombre"
          selects={[{ name: "site", label: "Sede", value: site, options: sites.map((s) => ({ value: s.id, label: s.name })) }]}
        />
        <DataList
          caption="Formación pendiente"
          rows={rows}
          rowKey={(r) => r.personId}
          rowHref={(r) => `/brigade/people/${r.personId}`}
          empty={<EmptyState icon={CheckCircle2} title="Nadie tiene formación pendiente" description="Todos los integrantes activos están al día." />}
          columns={[
            {
              key: "name",
              header: "Persona",
              cell: (r) => (
                <span>
                  {r.name}
                  <span className="block text-xs font-normal text-subtle">{r.roles.map((x) => `${BRIGADE_ROLE_INFO[x.role].label} ${x.code}`).join(" · ")}</span>
                </span>
              ),
            },
            { key: "site", header: "Sede", hideOnMobile: true, cell: (r) => r.site ?? "—" },
            { key: "missing", header: "Le falta", cell: (r) => r.missing.join(", ") || "—" },
            {
              key: "status",
              header: "Estado",
              cell: (r) =>
                r.status ? (
                  <Badge tone={TRAINING_STATUS_TONES[r.status as TrainingStatus]}>{TRAINING_STATUS_LABELS[r.status as TrainingStatus]}</Badge>
                ) : (
                  <Badge tone="warning">Sin formación</Badge>
                ),
            },
          ]}
        />
        <p className="border-t border-border px-4 py-3 text-sm text-subtle">
          {rows.length} persona(s). Para convocarlas, abre una capacitación programada y usa{" "}
          <Link href="/brigade/training" className="text-primary hover:underline">
            «Convocar pendientes»
          </Link>
          .
        </p>
      </Card>
    </>
  );
}
