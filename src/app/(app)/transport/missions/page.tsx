import { Route } from "lucide-react";
import { ModulePlaceholder } from "@/components/glass";

export const metadata = { title: "Missions" };

export default function Page() {
  return (
    <ModulePlaceholder
      title="Missions"
      description="Suivi des convoyages, du devis à la facturation."
      icon={Route}
      accent="transport"
      step="Module Transport"
      features={["Vue Kanban avec glisser-déposer","Vue calendrier et vue liste filtrable","Affectation chauffeur + porteur","Lien public de suivi client"]}
    />
  );
}
