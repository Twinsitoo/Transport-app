import { IdCard } from "lucide-react";
import { ModulePlaceholder } from "@/components/glass";
import { requireRoute } from "@/lib/auth/session";

export const metadata = { title: "Chauffeurs" };

export default async function Page() {
  await requireRoute("/chauffeurs");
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
