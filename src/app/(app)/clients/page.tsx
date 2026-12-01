import { Users } from "lucide-react";
import { ModulePlaceholder } from "@/components/glass";
import { requireRoute } from "@/lib/auth/session";

export const metadata = { title: "Clients" };

export default async function Page() {
  await requireRoute("/clients");
  return (
    <ModulePlaceholder
      title="Clients"
      description="Concessions, loueurs, garages et particuliers."
      icon={Users}
      accent="violet"
      step="Module CRM"
      features={["Clients B2B et B2C","Historique missions, achats, ventes","Factures par client","Recherche et filtres"]}
    />
  );
}
