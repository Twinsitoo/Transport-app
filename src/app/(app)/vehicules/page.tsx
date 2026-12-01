import { CarFront } from "lucide-react";
import { ModulePlaceholder } from "@/components/glass";

export const metadata = { title: "Stock VO" };

export default function Page() {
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
