import { Factory } from "lucide-react";
import { ModulePlaceholder } from "@/components/glass";
import { requireRoute } from "@/lib/auth/session";

export const metadata = { title: "Fournisseurs" };

export default async function Page() {
  await requireRoute("/fournisseurs");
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
