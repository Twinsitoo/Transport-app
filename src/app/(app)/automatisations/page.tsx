import { Workflow } from "lucide-react";
import { ModulePlaceholder } from "@/components/glass";
import { requireRoute } from "@/lib/auth/session";

export const metadata = { title: "Centre d'automatisations" };

export default async function Page() {
  await requireRoute("/automatisations");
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
