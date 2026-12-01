import { CalendarDays } from "lucide-react";
import { ModulePlaceholder } from "@/components/glass";

export const metadata = { title: "Planning" };

export default function Page() {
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
