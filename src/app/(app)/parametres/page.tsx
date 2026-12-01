import { Settings } from "lucide-react";
import { ModulePlaceholder } from "@/components/glass";
import { requireRoute } from "@/lib/auth/session";

export const metadata = { title: "Paramètres" };

export default async function Page() {
  await requireRoute("/parametres");
  return (
    <ModulePlaceholder
      title="Paramètres"
      description="Entreprise, tarifs, webhooks et utilisateurs."
      icon={Settings}
      accent="none"
      step="Module Paramètres"
      features={["Infos entreprise et mentions légales","Grille tarifaire transport","URLs des webhooks n8n","Utilisateurs et rôles"]}
    />
  );
}
