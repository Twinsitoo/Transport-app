import { Truck } from "lucide-react";
import { ModulePlaceholder } from "@/components/glass";
import { requireRoute } from "@/lib/auth/session";

export const metadata = { title: "Flotte" };

export default async function Page() {
  await requireRoute("/flotte");
  return (
    <ModulePlaceholder
      title="Flotte"
      description="Porteurs et camions : échéances et entretien."
      icon={Truck}
      accent="transport"
      step="Module Flotte & chauffeurs"
      features={["CT, assurance, entretien, chronotachygraphe","Alertes J-30 et J-7","Documents rattachés","Disponibilité des porteurs"]}
    />
  );
}
