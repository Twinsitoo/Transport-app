import { Factory } from "lucide-react";
import { ModulePlaceholder } from "@/components/glass";

export const metadata = { title: "Fournisseurs" };

export default function Page() {
  return (
    <ModulePlaceholder
      title="Fournisseurs"
      description="Garages, carrossiers, centres de CT, enchères."
      icon={Factory}
      accent="violet"
      step="Module CRM"
      features={["Annuaire des fournisseurs","Frais rattachés aux véhicules","Catégories et contacts","Historique des achats"]}
    />
  );
}
