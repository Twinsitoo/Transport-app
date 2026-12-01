import { CarFront } from "lucide-react";
import { ModulePlaceholder } from "@/components/glass";
import { requireRoute } from "@/lib/auth/session";

export const metadata = { title: "Stock VO" };

export default async function Page() {
  await requireRoute("/vehicules");
  return (
    <ModulePlaceholder
      title="Stock VO"
      description="Achat, préparation et revente des véhicules d'occasion."
      icon={CarFront}
      accent="vo"
      step="Module VO"
      features={["Fiche véhicule complète + galerie photos","Cycle Repéré → Livré","Calcul de marge en temps réel","Annonce générée par IA"]}
    />
  );
}
