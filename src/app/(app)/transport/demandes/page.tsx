import { Inbox } from "lucide-react";
import { ModulePlaceholder } from "@/components/glass";

export const metadata = { title: "Demandes de transport" };

export default function Page() {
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
