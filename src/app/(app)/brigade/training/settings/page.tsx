import { Card, CardBody, CardHeader } from "@/components/ui/card";
import { PageHeader } from "@/components/ui/page-header";
import { MandatoryCoursesForm } from "@/components/training/mandatory-courses-form";
import { TrainingTabs } from "@/components/training/training-tabs";
import { requirePagePermission } from "@/server/auth/current-user";
import { getMandatoryCourses } from "@/server/services/training.service";

export const metadata = { title: "Cursos obligatorios" };

export default async function MandatoryCoursesPage() {
  const user = await requirePagePermission("training.read", "training.manage");
  const courses = await getMandatoryCourses();
  return (
    <>
      <PageHeader title="Formación" description="Cursos que todo brigadista y coordinador de evacuación debe tener vigentes." />
      <TrainingTabs active="/brigade/training/settings" />
      <Card className="max-w-2xl">
        <CardHeader
          title="Cursos obligatorios"
          description="Con esta lista se calcula el estado de capacitación (Pendiente, En curso, Completa, Vencida) y quiénes tienen formación pendiente."
        />
        <CardBody>
          <MandatoryCoursesForm courses={courses} editable={user.permissions.has("training.manage")} />
        </CardBody>
      </Card>
    </>
  );
}
