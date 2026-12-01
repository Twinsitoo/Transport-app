import { CalendarDays } from "lucide-react";
import { ModulePlaceholder } from "@/components/glass";
import { requireRoute } from "@/lib/auth/session";

export const metadata = { title: "Planning" };

export default async function Page() {
  await requireRoute("/planning");
  return (
    <ModulePlaceholder
      title="Planning"
      description="Disponibilités des chauffeurs et des porteurs."
      icon={CalendarDays}
      accent="transport"
      step="Module Flotte & chauffeurs"
      features={["Planning hebdomadaire des chauffeurs","Absences et congés","Contrôle des disponibilités","Charge des porteurs"]}
    />
  );
}
