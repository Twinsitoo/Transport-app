import { Inbox } from "lucide-react";
import { ModulePlaceholder } from "@/components/glass";
import { requireRoute } from "@/lib/auth/session";

export const metadata = { title: "Demandes de transport" };

export default async function Page() {
  await requireRoute("/transport/demandes");
  return (
    <ModulePlaceholder
      title="Demandes de transport"
      description="Devis entrants : formulaire public et saisie interne."
      icon={Inbox}
      accent="transport"
      step="Module Transport"
      features={["Formulaire public de devis partageable","Saisie interne d'une demande","Calcul automatique via OpenRouteService","Conversion d'une demande en mission"]}
    />
  );
}
