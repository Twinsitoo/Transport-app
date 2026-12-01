import { IdCard } from "lucide-react";
import { ModulePlaceholder } from "@/components/glass";

export const metadata = { title: "Chauffeurs" };

export default function Page() {
  return (
    <ModulePlaceholder
      title="Chauffeurs"
      description="Permis, FIMO/FCO, visites médicales, cartes conducteur."
      icon={IdCard}
      accent="transport"
      step="Module Flotte & chauffeurs"
      features={["Fiches chauffeurs","Alertes d'expiration des documents","Missions affectées","Accès à l'app mobile"]}
    />
  );
}
