import { Workflow } from "lucide-react";
import { ModulePlaceholder } from "@/components/glass";

export const metadata = { title: "Centre d'automatisations" };

export default function Page() {
  return (
    <ModulePlaceholder
      title="Centre d'automatisations"
      description="Déclencheurs n8n, activation et journal des exécutions."
      icon={Workflow}
      accent="violet"
      step="Module Automatisations"
      features={["11 automatisations prêtes","Activation ON/OFF","Dernière exécution et statut","Journal détaillé"]}
    />
  );
}
